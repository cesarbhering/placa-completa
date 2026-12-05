<script setup lang="ts">
// Lote provavel da Sodre na passagem do jornal (Primeiro Lance), 04/12/2026.
// Vem de detalhes.lote_provavel (leiloes-api) ja filtrado pela lista fechada
// de shared/leilao-lgpd.ts e montado por shared/lote-provavel.ts. As fotos sao
// do lote provavel e aparecem rotuladas assim, nunca como fotos do jornal.
import type { LoteProvavelTela } from '~/shared/lote-provavel'

defineProps<{ lp: LoteProvavelTela }>()
</script>

<template>
  <section class="lp" :aria-label="lp.titulo">
    <p class="lp-tit">
      <span class="lp-chip">Provável</span>
      {{ lp.titulo }}
    </p>
    <dl class="lp-linhas">
      <div v-for="l in lp.linhas" :key="l.rotulo" class="lp-linha">
        <dt>{{ l.rotulo }}</dt>
        <dd>{{ l.valor }}</dd>
      </div>
    </dl>
    <LoteCarrossel v-if="lp.midias.length" :midias="lp.midias" />
    <p v-if="lp.criterio" class="lp-nota">{{ lp.criterio }}</p>
    <a v-if="lp.pagina" :href="lp.pagina" target="_blank" rel="noopener noreferrer nofollow" class="lp-link">Ver o lote no site da Sodré</a>
  </section>
</template>

<style scoped>
.lp { margin-top: 12px; padding: 12px 14px; border: 1px solid #e8e8e8; border-radius: 12px; background: #fafafa; }
.lp-tit { margin: 0 0 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 15px; font-weight: 700; color: #1a1a1a; }
.lp-chip { display: inline-flex; align-items: center; font-size: 12px; font-weight: 700; line-height: 1; padding: 5px 9px; border-radius: 999px; background: #fdecea; color: #b3261e; }
.lp-linhas { margin: 0 0 10px; display: grid; gap: 6px; }
.lp-linha { display: grid; grid-template-columns: 120px 1fr; gap: 10px; align-items: baseline; font-size: 14px; }
.lp-linha dt { margin: 0; color: #636363; }
.lp-linha dd { margin: 0; font-weight: 600; color: #1a1a1a; overflow-wrap: anywhere; }
.lp-nota { margin: 10px 0 0; font-size: 13px; color: #636363; }
.lp-link { display: inline-block; margin-top: 8px; font-size: 14px; font-weight: 600; }
@media print { .lp-chip { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .lp-link { display: none; } }
</style>
