<script setup>
import { ref, computed, onMounted } from 'vue'
import { api } from '../api.js'

const props = defineProps({ utilizador: Object })
const emit = defineEmits(['voltar', 'contagem', 'turmas'])

const utilizadores = ref([])
const turmas = ref([])
const novaTurma = ref('')
const erro = ref('')

const pedidos = computed(() => utilizadores.value.filter(u => u.estadoConta === 'pendente'))
const contas = computed(() => utilizadores.value.filter(u => u.estadoConta !== 'pendente'))

const alunosDaTurma = (t) => utilizadores.value.filter(u => u.papel === 'aluno' && u.estadoConta === 'ativa' && u.turmaId === t.id).length

async function carregar() {
  try {
    turmas.value = await api.turmas()
    utilizadores.value = await api.listarUtilizadores()
    emit('contagem', pedidos.value.length)
  } catch (e) {
    erro.value = e.message
  }
}

async function decidir(u, acao) {
  erro.value = ''
  try {
    await api.decidirConta(u.id, acao)
  } catch (e) {
    erro.value = e.message
  }
  await carregar()
}

async function adicionarTurma() {
  erro.value = ''
  try {
    await api.criarTurma(novaTurma.value)
    novaTurma.value = ''
    await carregar()
    emit('turmas')
  } catch (e) {
    erro.value = e.message
  }
}

async function removerTurma(t) {
  if (!confirm(`Eliminar a turma ${t.nome}? Os alunos ficam sem turma e as atividades deixam de estar associadas a ela.`)) return
  erro.value = ''
  try {
    await api.eliminarTurma(t.id)
    await carregar()
    emit('turmas')
  } catch (e) {
    erro.value = e.message
  }
}

async function alterarTurma(u, valor) {
  erro.value = ''
  try {
    await api.mudarTurma(u.id, valor === '' ? null : Number(valor))
  } catch (e) {
    erro.value = e.message
  }
  await carregar()
}

async function alterarPapel(u, papel) {
  erro.value = ''
  try {
    const atualizado = await api.mudarPapel(u.id, papel)
    u.papel = atualizado.papel
  } catch (e) {
    erro.value = e.message
    await carregar()
  }
}

onMounted(carregar)
</script>

<template>
  <div class="card border-0 shadow-sm rounded-4 bg-white p-3">
    <div class="card-body">
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h4 class="fw-bold m-0 text-dark">
          <i class="bi bi-people-fill me-2" style="color: #1a73e8;"></i>Gestão de utilizadores
        </h4>
        <button @click="$emit('voltar')" class="btn btn-sm btn-outline-secondary rounded-pill px-3">
          <i class="bi bi-arrow-left me-1"></i> Voltar
        </button>
      </div>

      <div v-if="erro" class="alert alert-danger py-2 small rounded-3">{{ erro }}</div>

      <!-- Turmas -->
      <h6 class="fw-bold text-secondary text-uppercase small mb-2">Turmas</h6>
      <div class="d-flex flex-wrap gap-2 mb-2">
        <span v-for="t in turmas" :key="t.id" class="badge text-bg-light border rounded-pill px-3 py-2 d-inline-flex align-items-center gap-2">
          {{ t.nome }}
          <span class="text-muted fw-normal">{{ alunosDaTurma(t) }} aluno(s)</span>
          <button type="button" class="btn-close" style="font-size: 0.6rem;" :aria-label="'Eliminar ' + t.nome" @click="removerTurma(t)"></button>
        </span>
        <span v-if="turmas.length === 0" class="text-muted small">Ainda não há turmas.</span>
      </div>
      <form class="d-flex gap-2 mb-4" style="max-width: 360px;" @submit.prevent="adicionarTurma">
        <input v-model="novaTurma" type="text" class="form-control form-control-sm" placeholder="Nova turma, ex: 12.º 2A">
        <button class="btn btn-sm btn-primary rounded-pill px-3 text-nowrap" type="submit"><i class="bi bi-plus-lg me-1"></i>Adicionar</button>
      </form>

      <!-- Pedidos de conta por aprovar -->
      <h6 class="fw-bold text-secondary text-uppercase small mb-2">
        Pedidos de conta
        <span v-if="pedidos.length" class="badge bg-warning text-dark ms-1">{{ pedidos.length }}</span>
      </h6>
      <p v-if="pedidos.length === 0" class="text-muted small mb-4">Não há pedidos por aprovar.</p>
      <div v-else class="table-responsive mb-4">
        <table class="table align-middle">
          <thead>
            <tr><th>Nome</th><th>Email</th><th>Tipo pedido</th><th>Turma</th><th style="width: 220px;"></th></tr>
          </thead>
          <tbody>
            <tr v-for="u in pedidos" :key="u.id">
              <td class="fw-semibold">{{ u.nome }}</td>
              <td class="text-muted">{{ u.email }}</td>
              <td><span class="badge text-bg-info text-capitalize">{{ u.papelPedido }}</span></td>
              <td>{{ u.turma ?? '—' }}</td>
              <td class="text-end text-nowrap">
                <button @click="decidir(u, 'aprovar')" class="btn btn-sm btn-success rounded-pill px-3 me-2">
                  <i class="bi bi-check2 me-1"></i>Aprovar
                </button>
                <button @click="decidir(u, 'rejeitar')" class="btn btn-sm btn-outline-danger rounded-pill px-3">
                  <i class="bi bi-x-lg me-1"></i>Rejeitar
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Todas as contas -->
      <h6 class="fw-bold text-secondary text-uppercase small mb-2">Contas</h6>
      <div class="table-responsive">
        <table class="table align-middle">
          <thead>
            <tr><th>Nome</th><th>Email</th><th>Estado</th><th style="width: 170px;">Turma</th><th style="width: 170px;">Papel</th></tr>
          </thead>
          <tbody>
            <tr v-for="u in contas" :key="u.id">
              <td class="fw-semibold">{{ u.nome }}</td>
              <td class="text-muted">{{ u.email }}</td>
              <td>
                <span v-if="u.estadoConta === 'ativa'" class="badge text-bg-success">Ativa</span>
                <template v-else>
                  <span class="badge text-bg-secondary me-2">Rejeitada</span>
                  <button @click="decidir(u, 'aprovar')" class="btn btn-sm btn-link p-0 text-decoration-none">Aprovar</button>
                </template>
              </td>
              <td>
                <select
                  v-if="u.papel === 'aluno' && u.estadoConta === 'ativa'"
                  :value="u.turmaId ?? ''"
                  @change="alterarTurma(u, $event.target.value)"
                  class="form-select form-select-sm"
                >
                  <option value="">Sem turma</option>
                  <option v-for="t in turmas" :key="t.id" :value="t.id">{{ t.nome }}</option>
                </select>
                <span v-else class="text-muted">—</span>
              </td>
              <td>
                <select
                  :value="u.papel"
                  :disabled="u.id === utilizador.id || u.estadoConta !== 'ativa'"
                  @change="alterarPapel(u, $event.target.value)"
                  class="form-select form-select-sm"
                >
                  <option value="aluno">Aluno</option>
                  <option value="professor">Professor</option>
                  <option value="admin">Admin</option>
                </select>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="small text-muted mb-0">Quem se regista pede o tipo (aluno ou professor) e, no caso dos alunos, a turma. Só entra depois de aprovado por ti.</p>
    </div>
  </div>
</template>
