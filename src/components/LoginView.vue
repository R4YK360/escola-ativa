<script setup>
import { ref, onMounted } from 'vue'
import { api, guardarToken } from '../api.js'

const emit = defineEmits(['login-sucesso'])

const modoRegisto = ref(false)
const nome = ref('')
const email = ref('')
const password = ref('')
const papelPedido = ref('aluno')
const turmaId = ref('')
const turmas = ref([])
const erro = ref('')
const sucesso = ref('')

onMounted(async () => {
  try { turmas.value = await api.turmas() } catch { /* o servidor pode estar desligado */ }
})

async function submeter() {
  erro.value = ''
  sucesso.value = ''

  if (!email.value.trim() || !password.value.trim() || (modoRegisto.value && !nome.value.trim())) {
    erro.value = 'Preenche todos os campos obrigatórios.'
    return
  }

  if (modoRegisto.value && papelPedido.value === 'aluno' && !turmaId.value) {
    erro.value = 'Escolhe a tua turma.'
    return
  }

  try {
    if (modoRegisto.value) {
      // A conta fica pendente: o admin tem de a aprovar antes de se poder entrar
      const r = await api.registar(nome.value, email.value, password.value, papelPedido.value, turmaId.value)
      sucesso.value = r.mensagem
      modoRegisto.value = false
      password.value = ''
      return
    }
    const resp = await api.login(email.value, password.value)
    guardarToken(resp.token)
    emit('login-sucesso', resp.utilizador)
  } catch (e) {
    erro.value = e.message
  }
}
</script>

<template>
  <div class="row justify-content-center align-items-center min-vh-100 py-4">
    <div class="col-md-5 col-lg-4">
      <div class="card border-0 shadow-sm rounded-4 bg-white p-3">
        <div class="card-body p-4">
          <div class="text-center mb-4">
            <!-- Logo com tamanho fixo e quadrado para nunca esticar -->
            <div class="d-inline-flex align-items-center justify-content-center rounded-circle mb-3 shadow-sm mx-auto" style="width: 64px; height: 64px; background-color: #f1f3f5; color: #1a73e8;">
              <img src="/logo.png" alt="EscolaAtiva" style="height: 36px;">
            </div>
            <h2 class="fw-bold text-dark m-0" style="letter-spacing: -0.5px;">EscolaAtiva</h2>
            <p class="text-muted small mt-1">
              {{ modoRegisto ? 'Cria a tua conta para gerir atividades' : 'Inicia sessão na tua conta' }}
            </p>
          </div>

          <div v-if="erro" class="alert alert-danger py-2 small rounded-3 mb-3">
            <i class="bi bi-exclamation-circle me-1"></i> {{ erro }}
          </div>

          <div v-if="sucesso" class="alert alert-success py-2 small rounded-3 mb-3">
            <i class="bi bi-check-circle me-1"></i> {{ sucesso }}
          </div>

          <form @submit.prevent="submeter">
            <div v-if="modoRegisto" class="mb-3">
              <label class="form-label small fw-bold text-secondary">NOME COMPLETO</label>
              <input v-model="nome" type="text" class="form-control border-secondary-subtle py-2 rounded-3 text-dark" placeholder="Ex: Alina Ji">
            </div>

            <div class="mb-3">
              <label class="form-label small fw-bold text-secondary">EMAIL ESCOLAR</label>
              <input v-model="email" type="email" class="form-control border-secondary-subtle py-2 rounded-3 text-dark" placeholder="nome@escola.pt">
            </div>

            <div class="mb-3">
              <label class="form-label small fw-bold text-secondary">PALAVRA-PASSE</label>
              <input v-model="password" type="password" class="form-control border-secondary-subtle py-2 rounded-3 text-dark" placeholder="••••••••">
            </div>

            <div v-if="modoRegisto" class="mb-4">
              <label class="form-label small fw-bold text-secondary">TIPO DE UTILIZADOR</label>
              <select v-model="papelPedido" class="form-select border-secondary-subtle py-2 rounded-3 text-dark">
                <option value="aluno">Aluno</option>
                <option value="professor">Professor</option>
              </select>
              <div class="form-text">O administrador tem de aprovar o teu pedido antes de poderes entrar.</div>
            </div>
            <div v-if="modoRegisto && papelPedido === 'aluno'" class="mb-4">
              <label class="form-label small fw-bold text-secondary">TURMA</label>
              <select v-model="turmaId" class="form-select border-secondary-subtle py-2 rounded-3 text-dark">
                <option value="" disabled>Escolhe a tua turma</option>
                <option v-for="t in turmas" :key="t.id" :value="t.id">{{ t.nome }}</option>
              </select>
            </div>
            <div v-if="!modoRegisto" class="mb-2"></div>

            <button type="submit" class="btn w-100 py-2 fw-bold text-white rounded-pill shadow-sm mb-3" style="background-color: #1a73e8;">
              <i class="bi" :class="modoRegisto ? 'bi-person-plus-fill' : 'bi-box-arrow-in-right'"></i> 
              {{ modoRegisto ? 'Criar Conta' : 'Entrar' }}
            </button>
          </form>

          <div class="text-center">
            <button @click="modoRegisto = !modoRegisto; erro = ''; sucesso = ''" class="btn btn-link btn-sm text-decoration-none fw-semibold" style="color: #1a73e8;">
              {{ modoRegisto ? 'Já tens conta? Inicia sessão' : 'Não tens conta? Regista-te aqui' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>