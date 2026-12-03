// Comunicação com o servidor. O token de sessão fica no localStorage;
// os dados (atividades, utilizadores) ficam na base de dados.
const CHAVE_TOKEN = 'escola_ativa_token'

export const obterToken = () => localStorage.getItem(CHAVE_TOKEN)
export const guardarToken = (t) => localStorage.setItem(CHAVE_TOKEN, t)
export const limparToken = () => localStorage.removeItem(CHAVE_TOKEN)

async function pedido(metodo, url, corpo) {
  let resposta
  try {
    resposta = await fetch('/api' + url, {
      method: metodo,
      headers: {
        'Content-Type': 'application/json',
        ...(obterToken() ? { Authorization: 'Bearer ' + obterToken() } : {})
      },
      body: corpo ? JSON.stringify(corpo) : undefined
    })
  } catch {
    throw new Error('Não foi possível contactar o servidor. Está a correr (npm run server)?')
  }
  if (resposta.status === 204) return null
  const dados = await resposta.json().catch(() => ({}))
  if (!resposta.ok) {
    const erro = new Error(dados.erro || 'Erro inesperado.')
    erro.status = resposta.status
    throw erro
  }
  return dados
}

export const api = {
  login: (email, password) => pedido('POST', '/auth/login', { email, password }),
  registar: (nome, email, password, papel, turmaId) => pedido('POST', '/auth/registar', { nome, email, password, papel, turmaId }),
  perfil: () => pedido('GET', '/perfil'),
  atualizarPerfil: (d) => pedido('PUT', '/perfil', d),
  listarAtividades: () => pedido('GET', '/atividades'),
  criarAtividade: (a) => pedido('POST', '/atividades', a),
  editarAtividade: (a) => pedido('PUT', `/atividades/${a.id}`, a),
  mudarEstado: (id) => pedido('PATCH', `/atividades/${id}/estado`),
  pedirEliminacao: (id) => pedido('POST', `/atividades/${id}/pedir-eliminacao`),
  cancelarPedido: (id) => pedido('DELETE', `/atividades/${id}/pedido`),
  eliminarAtividade: (id) => pedido('DELETE', `/atividades/${id}`),
  listarUtilizadores: () => pedido('GET', '/utilizadores'),
  decidirConta: (id, acao) => pedido('PATCH', `/utilizadores/${id}/conta`, { acao }),
  turmas: () => pedido('GET', '/turmas'),
  criarTurma: (nome) => pedido('POST', '/turmas', { nome }),
  eliminarTurma: (id) => pedido('DELETE', `/turmas/${id}`),
  mudarTurma: (id, turmaId) => pedido('PATCH', `/utilizadores/${id}/turma`, { turmaId }),
  inscrever: (id) => pedido('POST', `/atividades/${id}/inscricao`),
  cancelarInscricao: (id) => pedido('DELETE', `/atividades/${id}/inscricao`),
  mudarPapel: (id, papel) => pedido('PATCH', `/utilizadores/${id}/papel`, { papel })
}
