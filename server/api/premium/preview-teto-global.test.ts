import { describe, it, expect, vi, beforeEach } from 'vitest'

// Site-wide cap on out-of-cache previews (28/nov/2026): a bot with thousands of
// IPs, one preview per IP, slipped under the per-IP cap and drained the paid
// plate sources. At the cap the preview answers without data and skips them.
let previasNas24h: number | null = 0
let erroContagem: any = null
let desdeConsultado = ''
let emCache: any = null
const inserts: { tabela: string; linha: any }[] = []
const consultarPlacaWdapi = vi.fn(async () => ({ MARCA: 'VW', MODELO: 'GOL', anoModelo: '2015', cor: 'Prata' }))
const registrarChamadaPreviewWdapi = vi.fn()
const sb = {
  from: (tabela: string) => ({
    select: () => ({
      gte: async (_coluna: string, desde: string) => {
        desdeConsultado = desde
        return { count: tabela === 'wdapi_preview_calls' ? previasNas24h : 0, error: erroContagem }
      },
    }),
    insert: (linha: any) => { inserts.push({ tabela, linha }); return Promise.resolve({ error: null }) },
  }),
}

vi.mock('../../utils/rate-limit-whitelist', () => ({ getHourlyLimit: async () => 5 }))
vi.mock('../../utils/placa-lookup', () => ({ lerPlacaCacheFresca: async () => emCache }))
vi.mock('../../utils/blocklist', () => ({ barrarPlacaBloqueada: () => {} }))
let handler: any
let body: any
vi.stubGlobal('defineEventHandler', (fn: any) => { handler = fn; return fn })
vi.stubGlobal('readBody', async () => body)
vi.stubGlobal('createError', (o: any) => Object.assign(new Error(o.message), o))
vi.stubGlobal('assertPremiumGate', () => {})
vi.stubGlobal('useRuntimeConfig', () => ({ public: { homolog: false } }))
vi.stubGlobal('getClientIp', () => '1.2.3.4')
vi.stubGlobal('getRequestHeader', () => 'Mozilla/5.0')
vi.stubGlobal('useSupabaseServer', () => sb)
vi.stubGlobal('estaBloqueado', () => false)
vi.stubGlobal('checarLimiteIpWdapi', async () => ({ ok: true }))
vi.stubGlobal('registrarChamadaPreviewWdapi', registrarChamadaPreviewWdapi)
vi.stubGlobal('consultarPlacaWdapi', consultarPlacaWdapi)

await import('./preview.post')

describe('preview: site-wide cap on out-of-cache lookups', () => {
  beforeEach(() => {
    previasNas24h = 0; erroContagem = null; emCache = null; inserts.length = 0
    consultarPlacaWdapi.mockClear(); registrarChamadaPreviewWdapi.mockClear()
    body = { placa: 'ABC1D23' }
  })

  it('below the cap it calls the paid source and counts the call', async () => {
    previasNas24h = 29
    const r = await handler({})
    expect(r).toMatchObject({ placa: 'ABC1D23', encontrado: true, modelo: 'GOL' })
    expect(consultarPlacaWdapi).toHaveBeenCalledTimes(1)
    expect(registrarChamadaPreviewWdapi).toHaveBeenCalledTimes(1)
  })

  it('at the cap it answers without data, skips the paid source and logs the block', async () => {
    previasNas24h = 30
    const r = await handler({})
    expect(r).toEqual({ placa: 'ABC1D23', encontrado: false })
    expect(consultarPlacaWdapi).not.toHaveBeenCalled()
    expect(registrarChamadaPreviewWdapi).not.toHaveBeenCalled()
    expect(inserts).toContainEqual({ tabela: 'blocked_requests', linha: expect.objectContaining({ reason: 'teto_global_previa', placa: 'ABC1D23' }) })
  })

  it('a cached plate still gets its preview at the cap', async () => {
    previasNas24h = 5000
    emCache = { MARCA: 'FIAT', MODELO: 'UNO', anoModelo: '2012' }
    const r = await handler({})
    expect(r).toMatchObject({ encontrado: true, modelo: 'UNO' })
    expect(consultarPlacaWdapi).not.toHaveBeenCalled()
  })

  it('fails open when the count cannot be read', async () => {
    previasNas24h = null
    erroContagem = { message: 'db down' }
    const r = await handler({})
    expect(r).toMatchObject({ encontrado: true })
    expect(consultarPlacaWdapi).toHaveBeenCalledTimes(1)
  })

  it('counts the last 24 hours', async () => {
    await handler({})
    const horas = (Date.now() - new Date(desdeConsultado).getTime()) / 3_600_000
    expect(horas).toBeGreaterThan(23.9)
    expect(horas).toBeLessThan(24.1)
  })
})
