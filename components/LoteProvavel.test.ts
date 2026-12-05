import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import LoteProvavel from './LoteProvavel.vue'
import { loteProvavelParaTela } from '../shared/lote-provavel'

const lp = loteProvavelParaTela({
  casa: 'Sodre Santoro', leilao: '29135', lote: '0200', data_leilao: '2025-03-22', situacao: 'vendido', km: 84210,
  pagina: 'https://www.sodresantoro.com.br/leilao/29135/lote/123456', criterio: 'Chassi igual ao do jornal.',
  fotos: [{ ordem: 1, foto_ref: 'ref1.abcdefABCDEF0123456789' }],
}, 'TokenTeste123')!

describe('LoteProvavel.vue', () => {
  it('shows the title, the lines, the criterion, the lot link and the lot photo carousel', () => {
    const w = mount(LoteProvavel, { props: { lp }, global: { stubs: { LoteCarrossel: { props: ['midias'], template: '<div class="carrossel">{{ midias.length }}</div>' } } } })
    const t = w.text()
    expect(t).toContain('Provável')
    expect(t).toContain('Lote provável na Sodré Santoro')
    expect(t).toContain('Data do pregão')
    expect(t).toContain('22/03/2025')
    expect(t).toContain('84.210 km')
    expect(t).toContain('Chassi igual ao do jornal.')
    expect(w.find('a').attributes('href')).toBe('https://www.sodresantoro.com.br/leilao/29135/lote/123456')
    expect(w.find('.carrossel').text()).toBe('1')
  })
})
