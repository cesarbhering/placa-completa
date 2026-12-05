import { describe, it, expect } from 'vitest'
import { loteProvavelParaTela } from './lote-provavel'

// Probable Sodre lot on a newspaper auction passage (leiloes-api, detalhes.lote_provavel, 2026-12-04).
// Synthetic data.
const REF = (n: number) => `ref${n}.abcdefABCDEF0123456789`
const LP = {
  nivel: 'provavel', casa: 'Sodre Santoro', leilao: '29135', lote: '0200', data_leilao: '2025-03-22',
  patio: 'guarulhos i/sp', monta: 'média monta', km: 84210, situacao: 'vendido',
  marca: 'FIAT', modelo: 'STRADA', ano_fab: '2019', ano_mod: '2020',
  pagina: 'https://www.sodresantoro.com.br/leilao/29135/lote/123456',
  criterio: 'Chassi igual ao do jornal e um unico lote com o final da placa.',
  fotos: [{ ordem: 2, foto_ref: REF(2) }, { ordem: 1, vista: 'frente', foto_ref: REF(1) }],
  fotos_pendente: false,
}

describe('loteProvavelParaTela', () => {
  it('builds the block with auction, lot, sale date, status, vehicle, km, yard and damage level', () => {
    const t = loteProvavelParaTela(LP, 'TokenTeste123')!
    expect(t.titulo).toBe('Lote provável na Sodré Santoro')
    expect(t.linhas).toEqual([
      { rotulo: 'Leilão', valor: '29135' },
      { rotulo: 'Lote', valor: '0200' },
      { rotulo: 'Data do pregão', valor: '22/03/2025' },
      { rotulo: 'Situação', valor: 'Vendido' },
      { rotulo: 'Veículo no lote', valor: 'FIAT STRADA 2019/2020' },
      { rotulo: 'Km no leilão', valor: '84.210 km' },
      { rotulo: 'Pátio', valor: 'Guarulhos I/SP' },
      { rotulo: 'Monta', valor: 'Média monta' },
    ])
    expect(t.pagina).toBe('https://www.sodresantoro.com.br/leilao/29135/lote/123456')
    expect(t.criterio).toBe('Chassi igual ao do jornal e um unico lote com o final da placa.')
  })

  it('lot photos become the carousel through our photo route, in order', () => {
    const t = loteProvavelParaTela(LP, 'TokenTeste123')!
    expect(t.midias.map((m) => m.src)).toEqual([
      `/api/premium/foto?token=TokenTeste123&ref=${encodeURIComponent(REF(1))}`,
      `/api/premium/foto?token=TokenTeste123&ref=${encodeURIComponent(REF(2))}`,
    ])
  })

  it('zero km, a date without a valid year and an unknown status are left out', () => {
    const t = loteProvavelParaTela({ ...LP, km: 0, data_leilao: '0001-01-01', situacao: 'xyz', monta: '', patio: null }, 'T12345678')!
    const rotulos = t.linhas.map((l) => l.rotulo)
    expect(rotulos).not.toContain('Km no leilão')
    expect(rotulos).not.toContain('Data do pregão')
    expect(rotulos).not.toContain('Situação')
    expect(rotulos).not.toContain('Monta')
  })

  it('Sodre statuses are shown in Portuguese', () => {
    const s = (v: string) => loteProvavelParaTela({ ...LP, situacao: v }, 'T12345678')!.linhas.find((l) => l.rotulo === 'Situação')?.valor
    expect(s('não vendido')).toBe('Não vendido')
    expect(s('condicional')).toBe('Venda condicional')
    expect(s('andamento')).toBe('Em andamento')
  })

  it('link only for a Sodre lot page; no data at all gives nothing', () => {
    expect(loteProvavelParaTela({ ...LP, pagina: 'https://outro.site/lote/1' }, 'T12345678')!.pagina).toBeNull()
    expect(loteProvavelParaTela({ ...LP, pagina: 'https://www.sodresantoro.com.br/leilao/29135/lote/123456/fotos' }, 'T12345678')!.pagina).toBeNull()
    expect(loteProvavelParaTela({}, 'T12345678')).toBeNull()
    expect(loteProvavelParaTela(null, 'T12345678')).toBeNull()
  })

  it('old Sodre lot route (/lote/N, now a 404 page) gets no link', () => {
    expect(loteProvavelParaTela({ ...LP, pagina: 'https://www.sodresantoro.com.br/lote/123456' }, 'T12345678')!.pagina).toBeNull()
  })
})
