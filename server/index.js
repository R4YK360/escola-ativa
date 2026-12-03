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
    CREATE TABLE IF NOT EXISTS turmas (
      id   INT AUTO_INCREMENT PRIMARY KEY,
      nome VARCHAR(60) NOT NULL UNIQUE
    ) ENGINE=InnoDB`)
  await db.query(`
    CREATE TABLE IF NOT EXISTS utilizadores (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      nome          VARCHAR(120) NOT NULL,
      email         VARCHAR(190) NOT NULL UNIQUE,
      password_hash VARCHAR(100) NOT NULL,
      papel         ENUM('aluno','professor','admin') NOT NULL DEFAULT 'aluno',
      avatar        MEDIUMTEXT NOT NULL,
      papel_pedido  ENUM('aluno','professor') NULL,
      estado_conta  ENUM('pendente','ativa','rejeitada') NOT NULL DEFAULT 'ativa',
      turma_id      INT NULL,
      FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE SET NULL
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
  // Uma atividade pode ser destinada a uma ou mais turmas
  await db.query(`
    CREATE TABLE IF NOT EXISTS atividade_turmas (
      atividade_id INT NOT NULL,
      turma_id     INT NOT NULL,
      PRIMARY KEY (atividade_id, turma_id),
      FOREIGN KEY (atividade_id) REFERENCES atividades(id) ON DELETE CASCADE,
      FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`)
  // Inscrições dos alunos (com data e hora)
  await db.query(`
    CREATE TABLE IF NOT EXISTS inscricoes (
      atividade_id  INT NOT NULL,
      utilizador_id INT NOT NULL,
      inscrito_em   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (atividade_id, utilizador_id),
      FOREIGN KEY (atividade_id) REFERENCES atividades(id) ON DELETE CASCADE,
      FOREIGN KEY (utilizador_id) REFERENCES utilizadores(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`)

  // 3b) migração: se a BD já existia (versões anteriores), acrescenta as colunas novas
  await garantirColuna('utilizadores', 'papel_pedido', "ENUM('aluno','professor') NULL")
  await garantirColuna('utilizadores', 'estado_conta', "ENUM('pendente','ativa','rejeitada') NOT NULL DEFAULT 'ativa'")
  await garantirColuna('atividades', 'criada_em', 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP')
  const novaEditor = await garantirColuna('atividades', 'editada_por', 'INT NULL')
  await garantirColuna('atividades', 'editada_em', 'DATETIME NULL')
  if (novaEditor) await db.query('ALTER TABLE atividades ADD FOREIGN KEY (editada_por) REFERENCES utilizadores(id) ON DELETE SET NULL')
  const novaTurma = await garantirColuna('utilizadores', 'turma_id', 'INT NULL')
  if (novaTurma) await db.query('ALTER TABLE utilizadores ADD FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE SET NULL')

  // 4) dados iniciais (só na primeira execução)
  const [[{ nt }]] = await db.query('SELECT COUNT(*) AS nt FROM turmas')
  if (nt === 0) await db.query("INSERT INTO turmas (nome) VALUES ('12.º 1A'), ('12.º 1B'), ('12.º 1C')")
  const turma1C = (await um("SELECT id FROM turmas WHERE nome = '12.º 1C'"))?.id ?? null
  await db.query("UPDATE utilizadores SET turma_id = ? WHERE email = 'aluno@escola.pt' AND turma_id IS NULL", [turma1C])

  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM utilizadores')
  if (n === 0) {
    await criarUtilizador('Administrador', 'admin@escola.pt', 'admin123', 'admin')
    const prof = await criarUtilizador('Professora Sandrina', 'professor@escola.pt', 'prof123', 'professor')
    await criarUtilizador('Aluno Exemplo', 'aluno@escola.pt', 'aluno123', 'aluno', 'ativa', null, turma1C)
    const [r] = await db.query('INSERT INTO atividades (titulo, descricao, data, estado, autor_id) VALUES (?,?,?,?,?)',
      ['Workshop de Vue.js', 'Introdução básica aos componentes', '2026-11-25', 'pendente', prof])
    if (turma1C) await db.query('INSERT INTO atividade_turmas (atividade_id, turma_id) VALUES (?,?)', [r.insertId, turma1C])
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

async function criarUtilizador(nome, email, password, papel, estadoConta = 'ativa', papelPedido = null, turmaId = null) {
  const [r] = await db.query(
    'INSERT INTO utilizadores (nome, email, password_hash, papel, avatar, estado_conta, papel_pedido, turma_id) VALUES (?,?,?,?,?,?,?,?)',
    [nome, email.toLowerCase(), bcrypt.hashSync(password, 10), papel, '', estadoConta, papelPedido, turmaId])
  return r.insertId
}

// ---------- Auxiliares ----------
const um = async (sql, params = []) => (await db.query(sql, params))[0][0] ?? null

const SQL_UTILIZADOR = `SELECT u.*, t.nome AS turma_nome
  FROM utilizadores u LEFT JOIN turmas t ON t.id = u.turma_id`
const obterUtilizador = (id) => um(SQL_UTILIZADOR + ' WHERE u.id = ?', [id])

const publico = (u) => ({
  id: u.id, nome: u.nome, email: u.email, papel: u.papel, avatar: u.avatar,
  estadoConta: u.estado_conta, papelPedido: u.papel_pedido,
  turmaId: u.turma_id, turma: u.turma_nome ?? null
})

// Admin gere tudo; o professor só gere as atividades que criou
const podeGerir = (u, a) => u.papel === 'admin' || (u.papel === 'professor' && a.autorId === u.id)

const SQL_ATIVIDADES = `
  SELECT a.id, a.titulo, a.descricao, a.data, a.estado, a.autor_id AS autorId,
         au.nome AS autor, a.criada_em AS criadaEm,
         ed.nome AS editadaPor, a.editada_em AS editadaEm,
         a.eliminacao_pedida_por AS pedidoPorId, pe.nome AS pedidoPor
  FROM atividades a
  JOIN utilizadores au ON au.id = a.autor_id
  LEFT JOIN utilizadores ed ON ed.id = a.editada_por
  LEFT JOIN utilizadores pe ON pe.id = a.eliminacao_pedida_por`

// Devolve as atividades que o utilizador pode ver, já com turmas e inscrições.
// - aluno: só as atividades da sua turma (ou sem turmas definidas, de versões antigas)
// - professor e admin: todas
async function listarAtividades(u, idUnico = null) {
  const onde = []
  const params = []
  if (idUnico != null) { onde.push('a.id = ?'); params.push(idUnico) }
  if (u.papel === 'aluno') {
    onde.push(`(NOT EXISTS (SELECT 1 FROM atividade_turmas x WHERE x.atividade_id = a.id)
      OR EXISTS (SELECT 1 FROM atividade_turmas x WHERE x.atividade_id = a.id AND x.turma_id = ?))`)
    params.push(u.turma_id)
  }
  const [linhas] = await db.query(
    SQL_ATIVIDADES + (onde.length ? ' WHERE ' + onde.join(' AND ') : '') + ' ORDER BY a.data, a.id', params)
  if (!linhas.length) return []

  const ids = linhas.map(l => l.id)
  const [turmas] = await db.query(
    `SELECT at.atividade_id AS aid, t.id, t.nome FROM atividade_turmas at
     JOIN turmas t ON t.id = at.turma_id WHERE at.atividade_id IN (?) ORDER BY t.nome`, [ids])
  const [inscr] = await db.query(
    `SELECT i.atividade_id AS aid, i.utilizador_id AS uid, i.inscrito_em AS inscritoEm,
            us.nome, us.email, t.nome AS turma
     FROM inscricoes i JOIN utilizadores us ON us.id = i.utilizador_id
     LEFT JOIN turmas t ON t.id = us.turma_id
     WHERE i.atividade_id IN (?) ORDER BY i.inscrito_em`, [ids])

  return linhas.map(l => {
    const lista = inscr.filter(i => i.aid === l.id)
    const a = {
      ...l,
      pedidoEliminacao: l.pedidoPorId != null,
      turmas: turmas.filter(t => t.aid === l.id).map(t => ({ id: t.id, nome: t.nome })),
      totalInscritos: lista.length,
      inscrito: lista.some(i => i.uid === u.id),
      podeEditar: podeGerir(u, l)
    }
    // A lista de quem se inscreveu só é visível a quem gere a atividade
    if (a.podeEditar) {
      a.inscritos = lista.map(i => ({ id: i.uid, nome: i.nome, email: i.email, turma: i.turma, inscritoEm: i.inscritoEm }))
    }
    return a
  })
}
const obterAtividade = async (id, u) => (await listarAtividades(u, id))[0] ?? null

async function validarAtividade(b) {
  const titulo = String(b.titulo ?? '').trim()
  const descricao = String(b.descricao ?? '').trim()
  const data = String(b.data ?? '').trim()
  const estado = b.estado ?? 'pendente'
  const turmas = [...new Set((Array.isArray(b.turmas) ? b.turmas : []).map(Number).filter(Number.isInteger))]
  if (!titulo || !descricao || !data) return { erro: 'Por favor, preenche todos os campos obrigatórios.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: 'Data inválida.' }
  if (!ESTADOS.includes(estado)) return { erro: 'Estado inválido.' }
  if (turmas.length === 0) return { erro: 'Escolhe pelo menos uma turma.' }
  const [existentes] = await db.query('SELECT id FROM turmas WHERE id IN (?)', [turmas])
  if (existentes.length !== turmas.length) return { erro: 'Turma inválida.' }
  return { titulo, descricao, data, estado, turmas }
}

async function guardarTurmasDaAtividade(id, turmas) {
  await db.query('DELETE FROM atividade_turmas WHERE atividade_id = ?', [id])
  await db.query('INSERT INTO atividade_turmas (atividade_id, turma_id) VALUES ?', [turmas.map(t => [id, t])])
  // Quem está inscrito e já não pertence a nenhuma das turmas perde a inscrição
  await db.query(
    `DELETE FROM inscricoes WHERE atividade_id = ? AND utilizador_id NOT IN
       (SELECT id FROM utilizadores WHERE turma_id IN (?))`, [id, turmas])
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
  const u = id ? await obterUtilizador(id) : null
  if (!u || u.estado_conta !== 'ativa') return res.status(401).json({ erro: 'Sessão inválida. Inicia sessão novamente.' })
  req.utilizador = u
  next()
})
const so = (...papeis) => (req, res, next) =>
  papeis.includes(req.utilizador.papel) ? next() : res.status(403).json({ erro: 'Não tens permissão para esta ação.' })

// ---------- Rotas: contas ----------
// Lista pública de turmas (necessária no formulário de registo)
app.get('/api/turmas', rota(async (req, res) => {
  const [linhas] = await db.query('SELECT id, nome FROM turmas ORDER BY nome')
  res.json(linhas)
}))

app.post('/api/auth/registar', rota(async (req, res) => {
  const { nome, email, password, papel } = req.body
  if (!String(nome ?? '').trim() || !String(email ?? '').trim() || !String(password ?? '').trim())
    return res.status(400).json({ erro: 'Preenche todos os campos obrigatórios.' })
  if (!['aluno', 'professor'].includes(papel))
    return res.status(400).json({ erro: 'Escolhe o tipo de utilizador (aluno ou professor).' })
  let turmaId = null
  if (papel === 'aluno') {
    turmaId = Number(req.body.turmaId)
    if (!turmaId || !(await um('SELECT 1 FROM turmas WHERE id = ?', [turmaId])))
      return res.status(400).json({ erro: 'Escolhe a tua turma.' })
  }
  if (await um('SELECT 1 FROM utilizadores WHERE email = ?', [email.trim().toLowerCase()]))
    return res.status(409).json({ erro: 'Este email já está registado.' })
  // A conta fica PENDENTE e sem permissões: o admin tem de a aprovar.
  // O papel pedido só é aplicado quando o admin aprova.
  await criarUtilizador(nome.trim(), email.trim(), password, 'aluno', 'pendente', papel, turmaId)
  res.status(201).json({ mensagem: 'Conta criada. Aguarda a aprovação do administrador para poderes entrar.' })
}))

app.post('/api/auth/login', rota(async (req, res) => {
  const { email, password } = req.body
  const u = await um(SQL_UTILIZADOR + ' WHERE u.email = ?', [String(email ?? '').trim().toLowerCase()])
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
  res.json(publico(await obterUtilizador(req.utilizador.id)))
}))

// ---------- Rotas: atividades ----------
// Aluno vê as da sua turma; professor e admin veem todas
app.get('/api/atividades', autenticar, rota(async (req, res) => {
  res.json(await listarAtividades(req.utilizador))
}))

// Professor e admin criam atividades (para uma ou mais turmas)
app.post('/api/atividades', autenticar, so('professor', 'admin'), rota(async (req, res) => {
  const v = await validarAtividade(req.body)
  if (v.erro) return res.status(400).json({ erro: v.erro })
  const [r] = await db.query('INSERT INTO atividades (titulo, descricao, data, estado, autor_id) VALUES (?,?,?,?,?)',
    [v.titulo, v.descricao, v.data, v.estado, req.utilizador.id])
  await guardarTurmasDaAtividade(r.insertId, v.turmas)
  res.status(201).json(await obterAtividade(r.insertId, req.utilizador))
}))

// Obtém a atividade e confirma que o utilizador a pode gerir (admin ou autor)
async function atividadeGerivel(req, res) {
  const a = await obterAtividade(req.params.id, req.utilizador)
  if (!a) { res.status(404).json({ erro: 'Atividade não encontrada.' }); return null }
  if (!a.podeEditar) { res.status(403).json({ erro: 'Só podes alterar as atividades que criaste.' }); return null }
  return a
}

app.put('/api/atividades/:id', autenticar, so('professor', 'admin'), rota(async (req, res) => {
  const a = await atividadeGerivel(req, res); if (!a) return
  const v = await validarAtividade(req.body)
  if (v.erro) return res.status(400).json({ erro: v.erro })
  await db.query('UPDATE atividades SET titulo=?, descricao=?, data=?, estado=?, editada_por=?, editada_em=NOW() WHERE id=?',
    [v.titulo, v.descricao, v.data, v.estado, req.utilizador.id, a.id])
  await guardarTurmasDaAtividade(a.id, v.turmas)
  res.json(await obterAtividade(a.id, req.utilizador))
}))

app.patch('/api/atividades/:id/estado', autenticar, so('professor', 'admin'), rota(async (req, res) => {
  const a = await atividadeGerivel(req, res); if (!a) return
  await db.query('UPDATE atividades SET estado=?, editada_por=?, editada_em=NOW() WHERE id=?',
    [a.estado === 'pendente' ? 'concluida' : 'pendente', req.utilizador.id, a.id])
  res.json(await obterAtividade(a.id, req.utilizador))
}))

// Professor PEDE a eliminação da sua atividade (continua na BD até o admin confirmar)
app.post('/api/atividades/:id/pedir-eliminacao', autenticar, so('professor', 'admin'), rota(async (req, res) => {
  const a = await atividadeGerivel(req, res); if (!a) return
  await db.query('UPDATE atividades SET eliminacao_pedida_por=? WHERE id=?', [req.utilizador.id, a.id])
  res.json(await obterAtividade(a.id, req.utilizador))
}))

// Cancelar o pedido (admin rejeita; o autor também pode desistir)
app.delete('/api/atividades/:id/pedido', autenticar, so('professor', 'admin'), rota(async (req, res) => {
  const a = await atividadeGerivel(req, res); if (!a) return
  await db.query('UPDATE atividades SET eliminacao_pedida_por=NULL WHERE id=?', [a.id])
  res.json(await obterAtividade(a.id, req.utilizador))
}))

// Só o ADMIN elimina de facto (= confirma a eliminação); apaga também as inscrições
app.delete('/api/atividades/:id', autenticar, so('admin'), rota(async (req, res) => {
  const [r] = await db.query('DELETE FROM atividades WHERE id=?', [req.params.id])
  if (!r.affectedRows) return res.status(404).json({ erro: 'Atividade não encontrada.' })
  res.status(204).end()
}))

// ---------- Rotas: inscrições (alunos) ----------
app.post('/api/atividades/:id/inscricao', autenticar, so('aluno'), rota(async (req, res) => {
  const a = await obterAtividade(req.params.id, req.utilizador)   // só vê as da sua turma
  if (!a) return res.status(404).json({ erro: 'Atividade não encontrada.' })
  if (a.estado === 'concluida') return res.status(400).json({ erro: 'Esta atividade já foi concluída.' })
  if (a.inscrito) return res.status(409).json({ erro: 'Já estás inscrito nesta atividade.' })
  await db.query('INSERT INTO inscricoes (atividade_id, utilizador_id) VALUES (?,?)', [a.id, req.utilizador.id])
  res.status(201).json(await obterAtividade(a.id, req.utilizador))
}))

app.delete('/api/atividades/:id/inscricao', autenticar, so('aluno'), rota(async (req, res) => {
  const a = await obterAtividade(req.params.id, req.utilizador)
  if (!a) return res.status(404).json({ erro: 'Atividade não encontrada.' })
  await db.query('DELETE FROM inscricoes WHERE atividade_id=? AND utilizador_id=?', [a.id, req.utilizador.id])
  res.json(await obterAtividade(a.id, req.utilizador))
}))

// ---------- Rotas: gestão de utilizadores e turmas (admin) ----------
app.get('/api/utilizadores', autenticar, so('admin'), rota(async (req, res) => {
  const [linhas] = await db.query(SQL_UTILIZADOR + ' ORDER BY u.nome')
  res.json(linhas.map(publico))
}))

app.patch('/api/utilizadores/:id/papel', autenticar, so('admin'), rota(async (req, res) => {
  const { papel } = req.body
  if (!PAPEIS.includes(papel)) return res.status(400).json({ erro: 'Papel inválido.' })
  if (Number(req.params.id) === req.utilizador.id) return res.status(400).json({ erro: 'Não podes alterar o teu próprio papel.' })
  const [r] = await db.query("UPDATE utilizadores SET papel=? WHERE id=? AND estado_conta='ativa'", [papel, req.params.id])
  if (!r.affectedRows) return res.status(404).json({ erro: 'Utilizador não encontrado.' })
  res.json(publico(await obterUtilizador(req.params.id)))
}))

// Admin aprova ou rejeita um pedido de conta
app.patch('/api/utilizadores/:id/conta', autenticar, so('admin'), rota(async (req, res) => {
  const { acao } = req.body
  if (!['aprovar', 'rejeitar'].includes(acao)) return res.status(400).json({ erro: 'Ação inválida.' })
  if (Number(req.params.id) === req.utilizador.id) return res.status(400).json({ erro: 'Não podes alterar a tua própria conta.' })
  const u = await obterUtilizador(req.params.id)
  if (!u) return res.status(404).json({ erro: 'Utilizador não encontrado.' })
  if (acao === 'aprovar') {
    // aplica o tipo de utilizador que a pessoa pediu no registo
    await db.query("UPDATE utilizadores SET estado_conta='ativa', papel=COALESCE(papel_pedido, papel), papel_pedido=NULL WHERE id=?", [u.id])
  } else {
    await db.query("UPDATE utilizadores SET estado_conta='rejeitada' WHERE id=?", [u.id])
  }
  res.json(publico(await obterUtilizador(u.id)))
}))

// Admin muda a turma de um aluno
app.patch('/api/utilizadores/:id/turma', autenticar, so('admin'), rota(async (req, res) => {
  const turmaId = req.body.turmaId == null ? null : Number(req.body.turmaId)
  if (turmaId !== null && !(await um('SELECT 1 FROM turmas WHERE id = ?', [turmaId])))
    return res.status(400).json({ erro: 'Turma inválida.' })
  const [r] = await db.query('UPDATE utilizadores SET turma_id=? WHERE id=?', [turmaId, req.params.id])
  if (!r.affectedRows) return res.status(404).json({ erro: 'Utilizador não encontrado.' })
  // Perde as inscrições em atividades que já não são da sua turma
  await db.query(
    `DELETE FROM inscricoes WHERE utilizador_id = ?
       AND EXISTS (SELECT 1 FROM atividade_turmas x WHERE x.atividade_id = inscricoes.atividade_id)
       AND NOT EXISTS (SELECT 1 FROM atividade_turmas x WHERE x.atividade_id = inscricoes.atividade_id AND x.turma_id = ?)`,
    [req.params.id, turmaId])
  res.json(publico(await obterUtilizador(req.params.id)))
}))

app.post('/api/turmas', autenticar, so('admin'), rota(async (req, res) => {
  const nome = String(req.body.nome ?? '').trim()
  if (!nome) return res.status(400).json({ erro: 'Escreve o nome da turma.' })
  if (await um('SELECT 1 FROM turmas WHERE nome = ?', [nome])) return res.status(409).json({ erro: 'Essa turma já existe.' })
  const [r] = await db.query('INSERT INTO turmas (nome) VALUES (?)', [nome])
  res.status(201).json({ id: r.insertId, nome })
}))

app.delete('/api/turmas/:id', autenticar, so('admin'), rota(async (req, res) => {
  const [r] = await db.query('DELETE FROM turmas WHERE id = ?', [req.params.id])
  if (!r.affectedRows) return res.status(404).json({ erro: 'Turma não encontrada.' })
  res.status(204).end()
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
