<script setup>
import { ref } from 'vue'

defineProps({
  atividade: {
    type: Object,
    required: true
  },
  papel: {
    type: String,
    default: 'aluno'
  }
})

defineEmits(['eliminar', 'mudar-estado', 'editar', 'pedir-eliminacao', 'cancelar-pedido', 'inscrever', 'cancelar-inscricao'])

const verInscritos = ref(false)

// "2026-11-28 12:24:30" -> "28/11/2026"
const dataCurta = (t) => t ? t.slice(0, 10).split('-').reverse().join('/') : ''
// "2026-11-28 12:24:30" -> "28/11/2026 12:24"
const dataHora = (t) => t ? `${dataCurta(t)} ${t.slice(11, 16)}` : ''
</script>

<template>
  <div class="card border-0 shadow-sm mb-3 rounded-4 bg-white p-2">
    <div class="card-body d-flex justify-content-between align-items-center flex-wrap gap-2">
      <div>
        <h5 class="mb-1 fw-bold" style="color: #0f1115;">{{ atividade.titulo }}</h5>
        <p class="mb-2 text-muted small">{{ atividade.descricao }}</p>
        <div class="d-flex align-items-center gap-3 flex-wrap">
          <span class="small text-secondary">
            <i class="bi bi-calendar-event me-1"></i>{{ atividade.data }}
          </span>
          <span
            :class="atividade.estado === 'concluida' ? 'badge bg-success bg-opacity-10 text-success px-3 py-1 rounded-pill' : 'badge px-3 py-1 rounded-pill'"
            :style="atividade.estado === 'pendente' ? 'background-color: #8ab4f8; color: #0f1115;' : ''"
          >
            {{ atividade.estado.toUpperCase() }}
          </span>
          <!-- Turmas a que a atividade se destina -->
          <span class="d-inline-flex flex-wrap gap-1">
            <span v-for="t in atividade.turmas" :key="t.id" class="badge text-bg-light border rounded-pill px-2 py-1">
              <i class="bi bi-people me-1"></i>{{ t.nome }}
            </span>
            <span v-if="atividade.turmas.length === 0" class="badge text-bg-light border rounded-pill px-2 py-1">Todas as turmas</span>
          </span>
          <!-- Só professores e admin veem que há um pedido pendente -->
          <span v-if="papel !== 'aluno' && atividade.pedidoEliminacao" class="badge bg-warning text-dark px-3 py-1 rounded-pill">
            <i class="bi bi-hourglass-split me-1"></i>Eliminação pedida por {{ atividade.pedidoPor }}
          </span>
        </div>
        <!-- Controlo: quem criou e quem alterou por último -->
        <div class="small text-secondary mt-2">
          <i class="bi bi-person me-1"></i>Criada por <strong>{{ atividade.autor }}</strong> em {{ dataCurta(atividade.criadaEm) }}
          <span v-if="atividade.editadaPor">
            · <i class="bi bi-pencil-square me-1"></i>Alterada por <strong>{{ atividade.editadaPor }}</strong> em {{ dataCurta(atividade.editadaEm) }}
          </span>
        </div>
        <!-- Inscrições: professor/admin veem a contagem; o autor (e o admin) abrem a lista -->
        <div v-if="papel !== 'aluno'" class="small mt-1">
          <button
            v-if="atividade.podeEditar"
            type="button"
            class="btn btn-link btn-sm p-0 text-decoration-none"
            @click="verInscritos = !verInscritos"
          >
            <i class="bi bi-person-check me-1"></i>{{ atividade.totalInscritos }} inscrito(s)
            <i :class="verInscritos ? 'bi bi-chevron-up' : 'bi bi-chevron-down'" class="ms-1"></i>
          </button>
          <span v-else class="text-secondary">
            <i class="bi bi-person-check me-1"></i>{{ atividade.totalInscritos }} inscrito(s)
          </span>
        </div>
      </div>

      <!-- Aluno: inscrever / cancelar inscrição -->
      <div v-if="papel === 'aluno'" class="d-flex align-items-center gap-2">
        <template v-if="atividade.inscrito">
          <span class="badge bg-success bg-opacity-10 text-success px-3 py-2 rounded-pill">
            <i class="bi bi-check-circle me-1"></i>Inscrito
          </span>
          <button
            v-if="atividade.estado === 'pendente'"
            @click="$emit('cancelar-inscricao', atividade.id)"
            class="btn btn-sm btn-outline-secondary rounded-pill px-3"
          >
            Cancelar inscrição
          </button>
        </template>
        <button
          v-else-if="atividade.estado === 'pendente'"
          @click="$emit('inscrever', atividade.id)"
          class="btn btn-sm text-white fw-semibold rounded-pill px-3"
          style="background-color: #1a73e8;"
        >
          <i class="bi bi-box-arrow-in-right me-1"></i>Inscrever-me
        </button>
        <span v-else class="small text-muted">Inscrições encerradas</span>
      </div>

      <!-- Professor (só nas suas atividades) e admin: gerir -->
      <div v-else-if="atividade.podeEditar" class="d-flex gap-2">
        <button
          @click="$emit('mudar-estado', atividade.id)"
          class="btn btn-sm btn-light border rounded-circle d-flex align-items-center justify-content-center"
          style="width: 36px; height: 36px;"
          title="Alternar estado"
        >
          <i class="bi bi-arrow-repeat text-dark"></i>
        </button>
        <button
          @click="$emit('editar', atividade)"
          class="btn btn-sm btn-light border rounded-circle d-flex align-items-center justify-content-center"
          style="width: 36px; height: 36px;"
          title="Editar atividade"
        >
          <i class="bi bi-pencil text-primary"></i>
        </button>

        <!-- Sem pedido: professor pede a eliminação; admin elimina logo -->
        <template v-if="!atividade.pedidoEliminacao">
          <button
            v-if="papel === 'professor'"
            @click="$emit('pedir-eliminacao', atividade.id)"
            class="btn btn-sm btn-light border rounded-circle d-flex align-items-center justify-content-center"
            style="width: 36px; height: 36px;"
            title="Pedir eliminação ao administrador"
          >
            <i class="bi bi-trash3 text-danger"></i>
          </button>
          <button
            v-else
            @click="$emit('eliminar', atividade.id)"
            class="btn btn-sm btn-light border rounded-circle d-flex align-items-center justify-content-center"
            style="width: 36px; height: 36px;"
            title="Eliminar atividade"
          >
            <i class="bi bi-trash3 text-danger"></i>
          </button>
        </template>

        <!-- Com pedido: admin confirma ou rejeita; professor pode cancelar -->
        <template v-else>
          <button
            v-if="papel === 'admin'"
            @click="$emit('eliminar', atividade.id)"
            class="btn btn-sm btn-danger rounded-pill px-3"
            title="Confirmar eliminação"
          >
            <i class="bi bi-check2 me-1"></i>Confirmar
          </button>
          <button
            @click="$emit('cancelar-pedido', atividade.id)"
            class="btn btn-sm btn-outline-secondary rounded-pill px-3"
            :title="papel === 'admin' ? 'Rejeitar pedido' : 'Cancelar pedido'"
          >
            <i class="bi bi-x-lg me-1"></i>{{ papel === 'admin' ? 'Rejeitar' : 'Cancelar' }}
          </button>
        </template>
      </div>

      <!-- Lista de quem se inscreveu e quando -->
      <div v-if="verInscritos && atividade.podeEditar" class="w-100 mt-1">
        <p v-if="atividade.inscritos.length === 0" class="small text-muted mb-0">Ainda não há inscrições.</p>
        <div v-else class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead>
              <tr><th>Aluno</th><th>Turma</th><th>Email</th><th>Inscrito em</th></tr>
            </thead>
            <tbody>
              <tr v-for="i in atividade.inscritos" :key="i.id">
                <td class="fw-semibold">{{ i.nome }}</td>
                <td>{{ i.turma ?? '—' }}</td>
                <td class="text-muted">{{ i.email }}</td>
                <td>{{ dataHora(i.inscritoEm) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>
