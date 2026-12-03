import { describe, it, expect } from 'vitest'
import { atualizacoesParaExibir } from './atualizacoes-relatorio'

describe('atualizacoesParaExibir: correcoes feitas depois da entrega', () => {
  it('mostra a data no horario de Brasilia e o texto', () => {
    expect(atualizacoesParaExibir([{ em: '2026-12-03T20:30:00Z', texto: 'Corrigimos a versão FIPE.' }]))
      .toEqual([{ data: '03/12/2026', texto: 'Corrigimos a versão FIPE.' }])
  })

  it('perto da meia-noite vale o dia de Brasilia, nao o UTC', () => {
    expect(atualizacoesParaExibir([{ em: '2026-12-04T02:00:00Z', texto: 'x' }])[0].data).toBe('03/12/2026')
  })

  it('mais recente primeiro, no maximo 3', () => {
    const lista = [
      { em: '2026-12-01T12:00:00Z', texto: 'um' },
      { em: '2026-12-04T12:00:00Z', texto: 'quatro' },
      { em: '2026-12-02T12:00:00Z', texto: 'dois' },
      { em: '2026-12-03T12:00:00Z', texto: 'tres' },
    ]
    expect(atualizacoesParaExibir(lista).map((a) => a.texto)).toEqual(['quatro', 'tres', 'dois'])
  })

  it('ignora o que nao tem data ISO ou texto', () => {
    const lista = [
      { em: '2023 (estimado)', texto: 'data solta nao vale' },
      { em: '2026-12-03T20:30:00Z', texto: '   ' },
      { em: '2026-12-03T20:30:00Z' },
      { texto: 'sem data' },
      null,
      'texto solto',
      { em: '2026-12-03T20:30:00Z', texto: '  certo  ' },
    ]
    expect(atualizacoesParaExibir(lista)).toEqual([{ data: '03/12/2026', texto: 'certo' }])
  })

  it('sem lista: nada', () => {
    expect(atualizacoesParaExibir(undefined)).toEqual([])
    expect(atualizacoesParaExibir(null)).toEqual([])
    expect(atualizacoesParaExibir({ em: '2026-12-03T20:30:00Z', texto: 'x' })).toEqual([])
  })

  it('texto longo e cortado em 400 caracteres', () => {
    expect(atualizacoesParaExibir([{ em: '2026-12-03T20:30:00Z', texto: 'a'.repeat(500) }])[0].texto).toHaveLength(400)
  })
})
