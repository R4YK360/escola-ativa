<script setup>
import { ref, computed } from 'vue'

// Calendário mensal com todas as atividades. Mostra as que lhe forem passadas
// (por isso respeita a pesquisa e os filtros). O conteúdo do dia selecionado
// é desenhado pelo componente pai através do slot "dia".
const props = defineProps({
  atividades: { type: Array, required: true }
})

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

const pad = (n) => String(n).padStart(2, '0')
const chave = (a, m, d) => `${a}-${pad(m + 1)}-${pad(d)}`   // m: 0 a 11

const hoje = new Date()
const chaveHoje = chave(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())

const ano = ref(hoje.getFullYear())
const mes = ref(hoje.getMonth())
const diaSelecionado = ref(chaveHoje)

// atividades agrupadas por data (AAAA-MM-DD)
const porDia = computed(() => {
  const mapa = {}
  for (const a of props.atividades) (mapa[a.data] ??= []).push(a)
  return mapa
})

// células do mês: dias vazios no início (a semana começa à segunda)
const celulas = computed(() => {
  const inicio = (new Date(ano.value, mes.value, 1).getDay() + 6) % 7
  const total = new Date(ano.value, mes.value + 1, 0).getDate()
  const lista = []
  for (let i = 0; i < inicio; i++) lista.push(null)
  for (let d = 1; d <= total; d++) {
    const c = chave(ano.value, mes.value, d)
    lista.push({ dia: d, chave: c, atividades: porDia.value[c] ?? [] })
  }
  while (lista.length % 7 !== 0) lista.push(null)
  return lista
})

const totalNoMes = computed(() =>
  celulas.value.reduce((soma, c) => soma + (c ? c.atividades.length : 0), 0))

function mudarMes(delta) {
  const d = new Date(ano.value, mes.value + delta, 1)
  ano.value = d.getFullYear()
  mes.value = d.getMonth()
}

function irParaHoje() {
  ano.value = hoje.getFullYear()
  mes.value = hoje.getMonth()
  diaSelecionado.value = chaveHoje
}

const listaDoDia = computed(() => porDia.value[diaSelecionado.value] ?? [])
const dataLegivel = computed(() => diaSelecionado.value.split('-').reverse().join('/'))
</script>

<template>
  <div>
    <div class="card border-0 shadow-sm rounded-4 bg-white p-3 mb-3">
      <div class="card-body">
        <!-- Cabeçalho: navegação entre meses -->
        <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
          <h4 class="fw-bold m-0 text-dark">
            <i class="bi bi-calendar3 me-2" style="color: #1a73e8;"></i>{{ MESES[mes] }} {{ ano }}
            <span class="badge bg-secondary-subtle text-secondary fw-semibold ms-2 fs-6">{{ totalNoMes }} atividade(s)</span>
          </h4>
          <div class="btn-group">
            <button @click="mudarMes(-1)" class="btn btn-sm btn-light border" title="Mês anterior"><i class="bi bi-chevron-left"></i></button>
            <button @click="irParaHoje" class="btn btn-sm btn-light border px-3">Hoje</button>
            <button @click="mudarMes(1)" class="btn btn-sm btn-light border" title="Mês seguinte"><i class="bi bi-chevron-right"></i></button>
          </div>
        </div>

        <!-- Grelha -->
        <div class="cal-grid">
          <div v-for="d in DIAS" :key="d" class="cal-cab text-secondary small fw-bold text-center">{{ d }}</div>

          <template v-for="(c, i) in celulas" :key="i">
            <div v-if="!c" class="cal-vazia"></div>
            <button
              v-else
              type="button"
              class="cal-dia"
              :class="{ selecionado: c.chave === diaSelecionado }"
              @click="diaSelecionado = c.chave"
            >
              <span class="cal-num" :class="{ hoje: c.chave === chaveHoje }">{{ c.dia }}</span>
              <span
                v-for="a in c.atividades.slice(0, 2)"
                :key="a.id"
                class="chip"
                :class="a.estado"
                :title="a.titulo"
              ><span class="chip-txt">{{ a.titulo }}</span></span>
              <span v-if="c.atividades.length > 2" class="mais">+{{ c.atividades.length - 2 }} mais</span>
            </button>
          </template>
        </div>

        <div class="d-flex gap-3 mt-3 small text-secondary">
          <span><span class="chip pendente d-inline-block me-1" style="width: 12px; height: 12px; padding: 0;"></span>Pendente</span>
          <span><span class="chip concluida d-inline-block me-1" style="width: 12px; height: 12px; padding: 0;"></span>Concluída</span>
        </div>
      </div>
    </div>

    <!-- Atividades do dia selecionado -->
    <div class="card border-0 shadow-sm rounded-4 bg-white p-3">
      <div class="card-body">
        <h5 class="fw-bold text-dark mb-3">Atividades de {{ dataLegivel }}</h5>
        <p v-if="listaDoDia.length === 0" class="text-muted mb-0">Sem atividades neste dia.</p>
        <slot v-else name="dia" :lista="listaDoDia"></slot>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}
.cal-cab { padding: 4px 0; }
.cal-vazia { min-height: 92px; }
.cal-dia {
  min-height: 92px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 3px;
  padding: 6px;
  text-align: left;
  background: transparent;
  color: inherit;
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-radius: 10px;
  overflow: hidden;
  cursor: pointer;
}
.cal-dia:hover { background: rgba(26, 115, 232, 0.07); }
.cal-dia.selecionado { background: rgba(26, 115, 232, 0.16); border-color: #1a73e8; }
.cal-num { font-size: 0.8rem; font-weight: 600; width: 24px; height: 24px; line-height: 24px; text-align: center; border-radius: 50%; }
.cal-num.hoje { background: #1a73e8; color: #fff; }
.chip {
  display: block;
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 1.3;
  padding: 1px 6px;
  border-radius: 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chip.pendente { background: #8ab4f8; color: #0f1115; }
.chip.concluida { background: #198754; color: #fff; }
.chip-txt { display: block; overflow: hidden; text-overflow: ellipsis; }
.mais { font-size: 0.68rem; color: #6b7280; }

/* Telemóvel: pontos em vez de texto */
@media (max-width: 576px) {
  .cal-dia { min-height: 56px; padding: 4px; }
  .cal-vazia { min-height: 56px; }
  .chip { width: 8px; height: 8px; padding: 0; border-radius: 50%; display: inline-block; }
  .chip-txt, .mais { display: none; }
}
</style>
