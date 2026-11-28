// Servidor da EscolaAtiva: API REST + base de dados MySQL (XAMPP)
import express from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import mysql from 'mysql2/promise'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const PORT = process.env.PORT || 3000
const SEGREDO = process.env.JWT_SECRET || 'muda-este-segredo-em-producao'
const PAPEIS = ['aluno', 'professor', 'admin']
const ESTADOS = ['pendente', 'concluida']

// Ligação ao MySQL. Valores por omissão do XAMPP: utilizador root, sem palavra-passe.
const CFG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || ''
}
const NOME_BD = process.env.DB_NAME || 'escola_ativa'

// ---------- Base de dados ----------
let db
async function iniciarBD() {
  // 1) cria a base de dados se ainda não existir
  const ligacao = await mysql.createConnection(CFG)
  await ligacao.query(`CREATE DATABASE IF NOT EXISTS \`${NOME_BD}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
  await ligacao.end()

  // 2) liga-se a ela
  db = mysql.createPool({ ...CFG, database: NOME_BD, dateStrings: true, connectionLimit: 5 })

  // 3) cria as tabelas
  await db.query(`
    CREATE TABLE IF NOT EXISTS utilizadores (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      nome          VARCHAR(120) NOT NULL,
      email         VARCHAR(190) NOT NULL UNIQUE,
      password_hash VARCHAR(100) NOT NULL,
      papel         ENUM('aluno','professor','admin') NOT NULL DEFAULT 'aluno',
      avatar        MEDIUMTEXT NOT NULL,
      papel_pedido  ENUM('aluno','professor') NULL,
      estado_conta  ENUM('pendente','ativa','rejeitada') NOT NULL DEFAULT 'ativa'
    ) ENGINE=InnoDB`)
  await db.query(`
    CREATE TABLE IF NOT EXISTS atividades (
      id                    INT AUTO_INCREMENT PRIMARY KEY,
      titulo                VARCHAR(200) NOT NULL,
      descricao             TEXT NOT NULL,
      data                  DATE NOT NULL,
      estado                ENUM('pendente','concluida') NOT NULL DEFAULT 'pendente',
      autor_id              INT NOT NULL,
      eliminacao_pedida_por INT NULL,
      criada_em             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      editada_por           INT NULL,
      editada_em            DATETIME NULL,
      FOREIGN KEY (autor_id) REFERENCES utilizadores(id),
      FOREIGN KEY (eliminacao_pedida_por) REFERENCES utilizadores(id) ON DELETE SET NULL,
      FOREIGN KEY (editada_por) REFERENCES utilizadores(id) ON DELETE SET NULL
    ) ENGINE=InnoDB`)

  // 3b) migração: se a BD já existia (versão anterior), acrescenta as colunas novas
  await garantirColuna('utilizadores', 'papel_pedido', "ENUM('aluno','professor') NULL")
  await garantirColuna('utilizadores', 'estado_conta', "ENUM('pendente','ativa','rejeitada') NOT NULL DEFAULT 'ativa'")
  await garantirColuna('atividades', 'criada_em', 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP')
  const nova = await garantirColuna('atividades', 'editada_por', 'INT NULL')
  await garantirColuna('atividades', 'editada_em', 'DATETIME NULL')
  if (nova) await db.query('ALTER TABLE atividades ADD FOREIGN KEY (editada_por) REFERENCES utilizadores(id) ON DELETE SET NULL')

  // 4) dados iniciais (só na primeira execução)
  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM utilizadores')
  if (n === 0) {
    await criarUtilizador('Administrador', 'admin@escola.pt', 'admin123', 'admin')
    const prof = await criarUtilizador('Professora Sandrina', 'professor@escola.pt', 'prof123', 'professor')
    await criarUtilizador('Aluno Exemplo', 'aluno@escola.pt', 'aluno123', 'aluno')
    await db.query('INSERT INTO atividades (titulo, descricao, data, estado, autor_id) VALUES (?,?,?,?,?)',
      ['Workshop de Vue.js', 'Introdução básica aos componentes', '2026-11-25', 'pendente', prof])
    console.log('Base de dados criada com 3 contas de exemplo (ver README).')
  }
}

// Acrescenta uma coluna se ainda não existir. Devolve true se a criou.
async function garantirColuna(tabela, coluna, definicao) {
  const [r] = await db.query(
    'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [NOME_BD, tabela, coluna])
  if (r.length) return false
  await db.query(`ALTER TABLE \`${tabela}\` ADD COLUMN \`${coluna}\` ${definicao}`)
  return true
}

async function criarUtilizador(nome, email, password, papel, estadoConta = 'ativa', papelPedido = null) {
  const [r] = await db.query(
    'INSERT INTO utilizadores (nome, email, password_hash, papel, avatar, estado_conta, papel_pedido) VALUES (?,?,?,?,?,?,?)',
    [nome, email.toLowerCase(), bcrypt.hashSync(password, 10), papel, '', estadoConta, papelPedido])
  return r.insertId
}

// ---------- Auxiliares ----------
const publico = (u) => ({
  id: u.id, nome: u.nome, email: u.email, papel: u.papel, avatar: u.avatar,
  estadoConta: u.estado_conta, papelPedido: u.papel_pedido
})
const um = async (sql, params = []) => (await db.query(sql, params))[0][0] ?? null

const SQL_ATIVIDADES = `
  SELECT a.id, a.titulo, a.descricao, a.data, a.estado,
         au.nome AS autor, a.criada_em AS criadaEm,
         ed.nome AS editadaPor, a.editada_em AS editadaEm,
         a.eliminacao_pedida_por AS pedidoPorId, pe.nome AS pedidoPor
  FROM atividades a
  JOIN utilizadores au ON au.id = a.autor_id
  LEFT JOIN utilizadores ed ON ed.id = a.editada_por
  LEFT JOIN utilizadores pe ON pe.id = a.eliminacao_pedida_por`
const formatar = (a) => ({ ...a, pedidoEliminacao: a.pedidoPorId != null })
const obterAtividade = async (id) => {
  const a = await um(SQL_ATIVIDADES + ' WHERE a.id = ?', [id])
  return a ? formatar(a) : null
}

function validarAtividade(b) {
  const titulo = String(b.titulo ?? '').trim()
  const descricao = String(b.descricao ?? '').trim()
  const data = String(b.data ?? '').trim()
  const estado = b.estado ?? 'pendente'
  if (!titulo || !descricao || !data) return { erro: 'Por favor, preenche todos os campos obrigatórios.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: 'Data inválida.' }
  if (!ESTADOS.includes(estado)) return { erro: 'Estado inválido.' }
  return { titulo, descricao, data, estado }
}

// ---------- Autenticação e permissões ----------
const app = express()
app.use(express.json({ limit: '1mb' }))

// Permite escrever rotas async sem repetir try/catch
const rota = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

const gerarToken = (u) => jwt.sign({ id: u.id }, SEGREDO, { expiresIn: '8h' })

const autenticar = rota(async (req, res, next) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  let id
  try { ({ id } = jwt.verify(token, SEGREDO)) } catch { id = null }
  // O papel é lido da BD em cada pedido: se o admin o alterar, aplica-se logo.
  const u = id ? await um('SELECT * FROM utilizadores WHERE id = ?', [id]) : null
  if (!u || u.estado_conta !== 'ativa') return res.status(401).json({ erro: 'Sessão inválida. Inicia sessão novamente.' })
  req.utilizador = u
  next()
})
const so = (...papeis) => (req, res, next) =>
  papeis.includes(req.utilizador.papel) ? next() : res.status(403).json({ erro: 'Não tens permissão para esta ação.' })

// ---------- Rotas: contas ----------
app.post('/api/auth/registar', rota(async (req, res) => {
  const { nome, email, password, papel } = req.body
  if (!String(nome ?? '').trim() || !String(email ?? '').trim() || !String(password ?? '').trim())
    return res.status(400).json({ erro: 'Preenche todos os campos obrigatórios.' })
  if (!['aluno', 'professor'].includes(papel))
    return res.status(400).json({ erro: 'Escolhe o tipo de utilizador (aluno ou professor).' })
  if (await um('SELECT 1 FROM utilizadores WHERE email = ?', [email.trim().toLowerCase()]))
    return res.status(409).json({ erro: 'Este email já está registado.' })
  // A conta fica PENDENTE e sem permissões: o admin tem de a aprovar.
  // O papel pedido só é aplicado quando o admin aprova.
  await criarUtilizador(nome.trim(), email.trim(), password, 'aluno', 'pendente', papel)
  res.status(201).json({ mensagem: 'Conta criada. Aguarda a aprovação do administrador para poderes entrar.' })
}))

app.post('/api/auth/login', rota(async (req, res) => {
  const { email, password } = req.body
  const u = await um('SELECT * FROM utilizadores WHERE email = ?', [String(email ?? '').trim().toLowerCase()])
  if (!u || !bcrypt.compareSync(String(password ?? ''), u.password_hash))
    return res.status(401).json({ erro: 'Email ou palavra-passe incorretos.' })
  if (u.estado_conta === 'pendente')
    return res.status(403).json({ erro: 'A tua conta ainda aguarda a aprovação do administrador.' })
  if (u.estado_conta === 'rejeitada')
    return res.status(403).json({ erro: 'O pedido de conta foi rejeitado pelo administrador.' })
  res.json({ token: gerarToken(u), utilizador: publico(u) })
}))

app.get('/api/perfil', autenticar, (req, res) => res.json(publico(req.utilizador)))

app.put('/api/perfil', autenticar, rota(async (req, res) => {
  const { nome, email, password, avatar } = req.body
  if (!String(nome ?? '').trim() || !String(email ?? '').trim())
    return res.status(400).json({ erro: 'Nome e email são obrigatórios.' })
  const outro = await um('SELECT id FROM utilizadores WHERE email = ? AND id <> ?', [email.trim().toLowerCase(), req.utilizador.id])
  if (outro) return res.status(409).json({ erro: 'Este email já está registado.' })
  const hash = String(password ?? '').trim() ? bcrypt.hashSync(password, 10) : req.utilizador.password_hash
  await db.query('UPDATE utilizadores SET nome=?, email=?, password_hash=?, avatar=? WHERE id=?',
    [nome.trim(), email.trim().toLowerCase(), hash, avatar ?? '', req.utilizador.id])
  res.json(publico(await um('SELECT * FROM utilizadores WHERE id = ?', [req.utilizador.id])))
}))

// ---------- Rotas: atividades ----------
// Todos (aluno, professor, admin) podem ver
app.get('/api/atividades', autenticar, rota(async (req, res) => {
  const [linhas] = await db.query(SQL_ATIVIDADES + ' ORDER BY a.data, a.id')
  res.json(linhas.map(formatar))
}))

// Professor e admin criam / editam / mudam estado
app.post('/api/atividades', autenticar, so('professor', 'admin'), rota(async (req, res) => {
  const v = validarAtividade(req.body)
  if (v.erro) return res.status(400).json({ erro: v.erro })
  const [r] = await db.query('INSERT INTO atividades (titulo, descricao, data, estado, autor_id) VALUES (?,?,?,?,?)',
    [v.titulo, v.descricao, v.data, v.estado, req.utilizador.id])
  res.status(201).json(await obterAtividade(r.insertId))
}))

app.put('/api/atividades/:id', autenticar, so('professor', 'admin'), rota(async (req, res) => {
  if (!(await obterAtividade(req.params.id))) return res.status(404).json({ erro: 'Atividade não encontrada.' })
  const v = validarAtividade(req.body)
  if (v.erro) return res.status(400).json({ erro: v.erro })
  await db.query('UPDATE atividades SET titulo=?, descricao=?, data=?, estado=?, editada_por=?, editada_em=NOW() WHERE id=?',
    [v.titulo, v.descricao, v.data, v.estado, req.utilizador.id, req.params.id])
  res.json(await obterAtividade(req.params.id))
}))

app.patch('/api/atividades/:id/estado', autenticar, so('professor', 'admin'), rota(async (req, res) => {
  const a = await obterAtividade(req.params.id)
  if (!a) return res.status(404).json({ erro: 'Atividade não encontrada.' })
  await db.query('UPDATE atividades SET estado=?, editada_por=?, editada_em=NOW() WHERE id=?',
    [a.estado === 'pendente' ? 'concluida' : 'pendente', req.utilizador.id, a.id])
  res.json(await obterAtividade(a.id))
}))

// Professor PEDE a eliminação (a atividade continua na BD)
app.post('/api/atividades/:id/pedir-eliminacao', autenticar, so('professor', 'admin'), rota(async (req, res) => {
  if (!(await obterAtividade(req.params.id))) return res.status(404).json({ erro: 'Atividade não encontrada.' })
  await db.query('UPDATE atividades SET eliminacao_pedida_por=? WHERE id=?', [req.utilizador.id, req.params.id])
  res.json(await obterAtividade(req.params.id))
}))

// Cancelar o pedido (admin rejeita; o professor também pode desistir)
app.delete('/api/atividades/:id/pedido', autenticar, so('professor', 'admin'), rota(async (req, res) => {
  if (!(await obterAtividade(req.params.id))) return res.status(404).json({ erro: 'Atividade não encontrada.' })
  await db.query('UPDATE atividades SET eliminacao_pedida_por=NULL WHERE id=?', [req.params.id])
  res.json(await obterAtividade(req.params.id))
}))

// Só o ADMIN elimina de facto (= confirma a eliminação)
app.delete('/api/atividades/:id', autenticar, so('admin'), rota(async (req, res) => {
  const [r] = await db.query('DELETE FROM atividades WHERE id=?', [req.params.id])
  if (!r.affectedRows) return res.status(404).json({ erro: 'Atividade não encontrada.' })
  res.status(204).end()
}))

// ---------- Rotas: gestão de utilizadores (admin) ----------
app.get('/api/utilizadores', autenticar, so('admin'), rota(async (req, res) => {
  const [linhas] = await db.query('SELECT * FROM utilizadores ORDER BY nome')
  res.json(linhas.map(publico))
}))

app.patch('/api/utilizadores/:id/papel', autenticar, so('admin'), rota(async (req, res) => {
  const { papel } = req.body
  if (!PAPEIS.includes(papel)) return res.status(400).json({ erro: 'Papel inválido.' })
  if (Number(req.params.id) === req.utilizador.id) return res.status(400).json({ erro: 'Não podes alterar o teu próprio papel.' })
  const [r] = await db.query("UPDATE utilizadores SET papel=? WHERE id=? AND estado_conta='ativa'", [papel, req.params.id])
  if (!r.affectedRows) return res.status(404).json({ erro: 'Utilizador não encontrado.' })
  res.json(publico(await um('SELECT * FROM utilizadores WHERE id = ?', [req.params.id])))
}))

// Admin aprova ou rejeita um pedido de conta
app.patch('/api/utilizadores/:id/conta', autenticar, so('admin'), rota(async (req, res) => {
  const { acao } = req.body
  if (!['aprovar', 'rejeitar'].includes(acao)) return res.status(400).json({ erro: 'Ação inválida.' })
  if (Number(req.params.id) === req.utilizador.id) return res.status(400).json({ erro: 'Não podes alterar a tua própria conta.' })
  const u = await um('SELECT * FROM utilizadores WHERE id = ?', [req.params.id])
  if (!u) return res.status(404).json({ erro: 'Utilizador não encontrado.' })
  if (acao === 'aprovar') {
    // aplica o tipo de utilizador que a pessoa pediu no registo
    await db.query("UPDATE utilizadores SET estado_conta='ativa', papel=COALESCE(papel_pedido, papel), papel_pedido=NULL WHERE id=?", [u.id])
  } else {
    await db.query("UPDATE utilizadores SET estado_conta='rejeitada' WHERE id=?", [u.id])
  }
  res.json(publico(await um('SELECT * FROM utilizadores WHERE id = ?', [u.id])))
}))

// ---------- Aplicação compilada (npm run build) servida na mesma porta ----------
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
app.use(express.static(DIST))
app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(DIST, 'index.html')))

// Erros inesperados (ex.: MySQL desligado) devolvem JSON em vez de rebentar
app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ erro: 'Erro no servidor ou na base de dados.' })
})

try {
  await iniciarBD()
} catch (e) {
  console.error('\nNão foi possível ligar ao MySQL em ' + CFG.host + ':' + CFG.port + ' (' + e.code + ').')
  console.error('Abre o XAMPP e carrega em "Start" no MySQL. Depois volta a correr: npm run server\n')
  process.exit(1)
}
app.listen(PORT, '127.0.0.1', () => console.log(`API da EscolaAtiva em http://127.0.0.1:${PORT}  (base de dados: ${NOME_BD})`))
