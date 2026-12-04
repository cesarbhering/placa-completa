import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { textoDataLeilao } from './leilao-exibicao'

// 03/12/2026: the page parsed dates with the lenient Date parser, so a
// year-only text like "2023 (estimado)" became "01/01/2023", a made-up date.
describe('auction date text on the card', () => {
  it('formats ISO dates as dd/mm/aaaa', () => {
    expect(textoDataLeilao({ data_leilao: '2026-10-02' })).toBe('02/10/2026')
    expect(textoDataLeilao({ data_leilao: '2026-10-02T23:30:00-03:00' })).toBe('02/10/2026')
  })

  it('never turns a year-only text into January 1st', () => {
    expect(textoDataLeilao({ data_leilao: '2023' })).toBe('2023')
    expect(textoDataLeilao({ data_leilao: '2023 (estimado)' })).toBe('2023 (estimado)')
  })

  it('shows an estimated year only when the passage flags it', () => {
    expect(textoDataLeilao({ data_leilao: null, ano_leilao: '2023', ano_leilao_estimado: true })).toBe('2023 (estimado)')
    expect(textoDataLeilao({ data_leilao: null, ano_leilao: '2023' })).toBeNull()
    expect(textoDataLeilao({ ano_leilao: 'abc', ano_leilao_estimado: true })).toBeNull()
    expect(textoDataLeilao({})).toBeNull()
  })

  it('the report card and the timeline use it', () => {
    const pagina = readFileSync('pages/premium/[token].vue', 'utf8')
    expect(pagina).toContain('data: textoDataLeilao(p),')
    expect(pagina).not.toContain('function formatarDataLeilao')
    expect(pagina).toContain("p.ano_leilao_estimado === true && !p.data_leilao ? 'ano estimado' : null")
  })
})

describe('impossible auction date (year 0001, an empty date from a partner system)', () => {
  it('no date text on the card instead of 01/01/0001', () => {
    expect(textoDataLeilao({ data_leilao: '0001-01-01' } as any)).toBeNull()
  })
  it('falls back to the estimated year when there is one', () => {
    expect(textoDataLeilao({ data_leilao: '0001-01-01', ano_leilao: '2019', ano_leilao_estimado: true } as any)).toBe('2019 (estimado)')
  })
})
