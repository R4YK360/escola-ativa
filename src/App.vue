<script setup>
import { ref, computed, onMounted } from 'vue'
import AtividadeForm from './components/AtividadeForm.vue'
import AtividadeCard from './components/AtividadeCard.vue'
import FiltrosBar from './components/FiltrosBar.vue'
import LoginView from './components/LoginView.vue'
import NavbarUser from './components/NavbarUser.vue'
import PerfilView from './components/PerfilView.vue'
import AdminView from './components/AdminView.vue'
import CalendarioView from './components/CalendarioView.vue'
import { api, obterToken, limparToken } from './api.js'

const utilizadorAtual = ref(null)
const paginaAtual = ref('dashboard')
const mostrarModal = ref(false)
const modoEscuro = ref(false)
const erroGlobal = ref('')
const vista = ref('lista')            // 'lista' ou 'calendario'
const contasPorAprovar = ref(0)    // pedidos de conta (só admin)
const turmas = ref([])
const turmaFiltro = ref('todas')

const atividades = ref([])
const textoPesquisa = ref('')
const estadoFiltro = ref('todas')
const atividadeEmEdicao = ref(null)

// Permissões (o servidor volta a verificar tudo; isto só esconde botões)
const papel = computed(() => utilizadorAtual.value?.papel ?? 'aluno')
const podeGerir = computed(() => papel.value === 'professor' || papel.value === 'admin')

onMounted(async () => {
  // Preferência de tema (Claro / Escuro) continua no localStorage
  if (localStorage.getItem('escola_ativa_dark_mode') === 'true') {
    modoEscuro.value = true
    document.body.classList.add('dark-mode')
    document.documentElement.setAttribute('data-bs-theme', 'dark')
  }

  // Se há token guardado, recupera a sessão a partir do servidor
  if (obterToken()) {
    try {
      utilizadorAtual.value = await api.perfil()
      await carregarTurmas()
      await carregarAtividades()
      await atualizarContasPorAprovar()
    } catch {
      limparToken()
    }
  }
})

// Executa uma ação à API e mostra o erro (ex.: sem permissão) se falhar
async function executar(acao) {
  erroGlobal.value = ''
  try {
    await acao()
  } catch (e) {
    if (e.status === 401) return terminarSessao()
    erroGlobal.value = e.message
    await carregarAtividades().catch(() => {})
  }
}

async function atualizarContasPorAprovar() {
  if (papel.value !== 'admin') { contasPorAprovar.value = 0; return }
  try {
    const lista = await api.listarUtilizadores()
    contasPorAprovar.value = lista.filter(u => u.estadoConta === 'pendente').length
  } catch { /* não é crítico */ }
}

async function carregarTurmas() {
  try { turmas.value = await api.turmas() } catch { /* não é crítico */ }
}

async function carregarAtividades() {
  atividades.value = await api.listarAtividades()
}

function substituir(atualizada) {
  const i = atividades.value.findIndex(a => a.id === atualizada.id)
  if (i !== -1) atividades.value[i] = atualizada
}

function alternarTema() {
  modoEscuro.value = !modoEscuro.value
  localStorage.setItem('escola_ativa_dark_mode', modoEscuro.value)
  if (modoEscuro.value) {
    document.body.classList.add('dark-mode')
    document.documentElement.setAttribute('data-bs-theme', 'dark')
  } else {
    document.body.classList.remove('dark-mode')
    document.documentElement.setAttribute('data-bs-theme', 'light')
  }
}

async function iniciarSessao(user) {
  utilizadorAtual.value = user
  paginaAtual.value = 'dashboard'
  await carregarTurmas()
  await executar(carregarAtividades)
  await atualizarContasPorAprovar()
}

function terminarSessao() {
  limparToken()
  utilizadorAtual.value = null
  atividades.value = []
  contasPorAprovar.value = 0
}

function atualizarPerfil(dados) {
  return executar(async () => {
    utilizadorAtual.value = await api.atualizarPerfil(dados)
  })
}

function abrirModalCriacao() {
  atividadeEmEdicao.value = null
  mostrarModal.value = true
}

function iniciarEdicao(atividade) {
  atividadeEmEdicao.value = { ...atividade }
  mostrarModal.value = true
}

function fecharModal() {
  mostrarModal.value = false
  atividadeEmEdicao.value = null
}

function adicionarAtividade(nova) {
  executar(async () => {
    atividades.value.push(await api.criarAtividade(nova))
    fecharModal()
  })
}

function atualizarAtividade(atividade) {
  executar(async () => {
    substituir(await api.editarAtividade(atividade))
    fecharModal()
  })
}

// Admin: elimina de facto (confirma a eliminação)
function eliminarAtividade(id) {
  executar(async () => {
    await api.eliminarAtividade(id)
    atividades.value = atividades.value.filter(a => a.id !== id)
  })
}

const pedirEliminacao = (id) => executar(async () => substituir(await api.pedirEliminacao(id)))
const cancelarPedido = (id) => executar(async () => substituir(await api.cancelarPedido(id)))
const inscrever = (id) => executar(async () => substituir(await api.inscrever(id)))
const cancelarInscricao = (id) => executar(async () => substituir(await api.cancelarInscricao(id)))
const mudarEstado = (id) => executar(async () => substituir(await api.mudarEstado(id)))

const atividadesFiltradas = computed(() => {
  return atividades.value.filter(ativ => {
    const correspondePesquisa = ativ.titulo.toLowerCase().includes(textoPesquisa.value.toLowerCase())
    const f = estadoFiltro.value
    const correspondeEstado = f === 'todas' ||
      (f === 'eliminacao' ? ativ.pedidoEliminacao
        : f === 'inscritas' ? ativ.inscrito
        : f === 'minhas' ? ativ.autorId === utilizadorAtual.value?.id
        : ativ.estado === f)
    const correspondeTurma = turmaFiltro.value === 'todas' ||
      ativ.turmas.some(t => String(t.id) === turmaFiltro.value)
    return correspondePesquisa && correspondeEstado && correspondeTurma
  })
})

const totalPendentes = computed(() => atividades.value.filter(a => a.estado === 'pendente').length)
const totalConcluidas = computed(() => atividades.value.filter(a => a.estado === 'concluida').length)
const totalPedidos = computed(() => atividades.value.filter(a => a.pedidoEliminacao).length)
</script>

<template>
  <div class="container my-4">
    <LoginView v-if="!utilizadorAtual" @login-sucesso="iniciarSessao" />

    <div v-else>
      <NavbarUser 
        :utilizador="utilizadorAtual"
        :totalAtividades="atividades.length"
        :pendentes="totalPendentes"
        :concluidas="totalConcluidas"
        :paginaAtual="paginaAtual"
        :modoEscuro="modoEscuro"
        :contasPorAprovar="contasPorAprovar"
        @logout="terminarSessao"
        @mudar-pagina="(pag) => paginaAtual = pag"
        @alternar-tema="alternarTema"
      />

      <PerfilView 
        v-if="paginaAtual === 'perfil'" 
        :utilizador="utilizadorAtual"
        @atualizar-perfil="atualizarPerfil"
        @voltar="paginaAtual = 'dashboard'"
      />

      <AdminView
        v-else-if="paginaAtual === 'admin'"
        :utilizador="utilizadorAtual"
        @voltar="paginaAtual = 'dashboard'"
        @contagem="(n) => contasPorAprovar = n"
        @turmas="carregarTurmas"
      />

      <main v-else>
        <div v-if="erroGlobal" class="alert alert-danger rounded-4 d-flex justify-content-between align-items-center">
          <span><i class="bi bi-exclamation-circle me-1"></i>{{ erroGlobal }}</span>
          <button class="btn-close" aria-label="Fechar" @click="erroGlobal = ''"></button>
        </div>

        <div v-if="papel === 'admin' && totalPedidos > 0" class="alert alert-warning rounded-4">
          <i class="bi bi-hourglass-split me-1"></i>
          Tens {{ totalPedidos }} pedido(s) de eliminação por confirmar.
        </div>

        <div v-if="papel === 'admin' && contasPorAprovar > 0" class="alert alert-info rounded-4 d-flex justify-content-between align-items-center flex-wrap gap-2">
          <span><i class="bi bi-person-plus me-1"></i>Tens {{ contasPorAprovar }} pedido(s) de conta por aprovar.</span>
          <button class="btn btn-sm btn-primary rounded-pill px-3" @click="paginaAtual = 'admin'">Ver pedidos</button>
        </div>

        <div v-if="papel === 'aluno' && !utilizadorAtual.turmaId" class="alert alert-warning rounded-4">
          <i class="bi bi-info-circle me-1"></i>
          Ainda não tens turma atribuída, por isso só vês atividades abertas a todas as turmas. Fala com o administrador.
        </div>

        <FiltrosBar 
          v-model:pesquisa="textoPesquisa" 
          v-model:estadoFiltro="estadoFiltro"
          v-model:turmaFiltro="turmaFiltro"
          :turmas="turmas"
          :papel="papel"
          :podeCriar="podeGerir"
          :mostrarPedidos="podeGerir"
          @abrir-modal="abrirModalCriacao"
        />

        <!-- Alternar entre lista e calendário -->
        <div class="btn-group mb-3" role="group" aria-label="Vista">
          <button type="button" class="btn btn-sm rounded-start-pill px-3" :class="vista === 'lista' ? 'btn-primary' : 'btn-light border'" @click="vista = 'lista'">
            <i class="bi bi-list-ul me-1"></i>Lista
          </button>
          <button type="button" class="btn btn-sm rounded-end-pill px-3" :class="vista === 'calendario' ? 'btn-primary' : 'btn-light border'" @click="vista = 'calendario'">
            <i class="bi bi-calendar3 me-1"></i>Calendário
          </button>
        </div>

        <CalendarioView v-if="vista === 'calendario'" :atividades="atividadesFiltradas">
          <template #dia="{ lista }">
            <AtividadeCard
              v-for="ativ in lista"
              :key="ativ.id"
              :atividade="ativ"
              :papel="papel"
              @eliminar="eliminarAtividade"
              @pedir-eliminacao="pedirEliminacao"
              @cancelar-pedido="cancelarPedido"
              @mudar-estado="mudarEstado"
              @editar="iniciarEdicao"
              @inscrever="inscrever"
              @cancelar-inscricao="cancelarInscricao"
            />
          </template>
        </CalendarioView>

        <div v-else class="card border-0 shadow-sm rounded-4 bg-white p-3">
          <div class="card-body">
            <h4 class="card-title mb-4 fw-bold text-dark">
              Atividades Escolares
            </h4>
            
            <p v-if="atividadesFiltradas.length === 0" class="text-muted text-center py-4">
              Nenhuma atividade encontrada com os critérios atuais.
            </p>
            
            <div v-else>
              <AtividadeCard 
                v-for="ativ in atividadesFiltradas" 
                :key="ativ.id" 
                :atividade="ativ"
                :papel="papel"
                @eliminar="eliminarAtividade"
                @pedir-eliminacao="pedirEliminacao"
                @cancelar-pedido="cancelarPedido"
                @mudar-estado="mudarEstado"
                @editar="iniciarEdicao"
              @inscrever="inscrever"
              @cancelar-inscricao="cancelarInscricao"
              />
            </div>
          </div>
        </div>

        <AtividadeForm 
          v-if="mostrarModal"
          :atividadeEmEdicao="atividadeEmEdicao"
          :turmas="turmas"
          @adicionar-atividade="adicionarAtividade"
          @atualizar-atividade="atualizarAtividade"
          @fechar-modal="fecharModal"
        />
      </main>
    </div>
  </div>
</template>