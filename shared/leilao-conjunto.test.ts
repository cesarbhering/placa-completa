import { describe, it, expect } from 'vitest'
import { confirmadoPeloConjunto, NOTA_CONJUNTO, EXPLICA_CONJUNTO, NOTA_NIVEL } from './leilao-exibicao'

// Owner, 03/12/2026: a passage whose plate start and end, chassis
// end, brand, model and years all match is "confirmado", but the house never
// published the full plate or chassis. The card must not say they matched.
describe('confirmed passage without a full identifier', () => {
  const conjunto = {
    nivel: 'confirmado',
    evidencias: ['final do chassi (12345) igual', 'inicio e fim da placa iguais', 'marca igual', 'modelo compativel', 'ano de fabricacao igual', 'ano modelo igual'],
  }

  it('is confirmed by the match set when no full plate, chassis or Renavam matched', () => {
    expect(confirmadoPeloConjunto(conjunto)).toBe(true)
    expect(confirmadoPeloConjunto({ nivel: 'confirmado', evidencias: ['final do chassi com 8 caracteres (A1234567) igual'] })).toBe(true)
  })

  it('a full identifier keeps the regular confirmed wording', () => {
    expect(confirmadoPeloConjunto({ nivel: 'confirmado', evidencias: ['chassi completo igual'] })).toBe(false)
    expect(confirmadoPeloConjunto({ nivel: 'confirmado', evidencias: ['placa completa igual', 'marca igual'] })).toBe(false)
    expect(confirmadoPeloConjunto({ nivel: 'confirmado', evidencias: ['Renavam igual'] })).toBe(false)
  })

  it('only applies to confirmed passages, and not to the engine-number link', () => {
    expect(confirmadoPeloConjunto({ ...conjunto, nivel: 'provavel' })).toBe(false)
    expect(confirmadoPeloConjunto({ nivel: 'confirmado', evidencias: ['numero do motor igual', 'marca compativel'] })).toBe(false)
    expect(confirmadoPeloConjunto(null)).toBe(false)
  })

  it('its note and explanation never claim that the full plate or chassis matched', () => {
    expect(NOTA_CONJUNTO).not.toBe(NOTA_NIVEL.confirmado)
    expect(`${NOTA_CONJUNTO} ${EXPLICA_CONJUNTO}`).not.toMatch(/placa ou chassi iguais|completos deste ve[ií]culo constam/i)
    expect(EXPLICA_CONJUNTO).toMatch(/não traz a placa nem o chassi completos/)
  })

  it('the auction card and the page use the match-set note and explanation', async () => {
    const { readFileSync } = await import('node:fs')
    const ficha = readFileSync('components/LeilaoFicha.vue', 'utf8')
    expect(ficha).toContain('p.value.confirmadoConjunto ? NOTA_CONJUNTO')
    const pagina = readFileSync('pages/premium/[token].vue', 'utf8')
    expect(pagina).toContain('confirmadoConjunto: confirmadoPeloConjunto(p),')
    expect(pagina).toContain('explicaNivel: confirmadoPeloConjunto(p) ? EXPLICA_CONJUNTO')
  })
})
