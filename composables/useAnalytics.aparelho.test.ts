import { describe, it, expect, beforeEach, vi } from 'vitest'
import { marcarPedidoDoAparelho, pedidoDoAparelho, compraContaNoRelatorio, _limparConversoesReportadas } from './useAnalytics'

// Cesar, 02/12/2026: the purchase goes out only from the buyer's device. The
// report page used to send it again from any browser that opened the report in
// the first 6 hours (team checking sales, the buyer's other devices), so GA4
// counted ~2.5 purchases per sale.
function comStorage(quebrado = false) {
  const store = new Map<string, string>()
  const fake = quebrado
    ? { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    : { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) } }
  vi.stubGlobal('localStorage', fake)
  vi.stubGlobal('sessionStorage', fake)
}

describe('order made on this device', () => {
  beforeEach(() => { vi.unstubAllGlobals(); _limparConversoesReportadas() })

  it('an order this browser never created or saw unpaid is not from this device', () => {
    comStorage()
    expect(pedidoDoAparelho('tok_other_device')).toBe(false)
  })

  it('marking an order makes only that order count as from this device', () => {
    comStorage()
    marcarPedidoDoAparelho('tok_a')
    expect(pedidoDoAparelho('tok_a')).toBe(true)
    expect(pedidoDoAparelho('tok_b')).toBe(false)
  })

  it('the mark survives a page reload', () => {
    comStorage()
    marcarPedidoDoAparelho('tok_reload')
    _limparConversoesReportadas() // new page load: memory is gone, storage stays
    expect(pedidoDoAparelho('tok_reload')).toBe(true)
  })

  it('with storage blocked (private mode) the mark still holds in this page session', () => {
    comStorage(true)
    marcarPedidoDoAparelho('tok_private')
    expect(pedidoDoAparelho('tok_private')).toBe(true)
  })

  it('an empty token is never from this device', () => {
    comStorage()
    marcarPedidoDoAparelho('')
    expect(pedidoDoAparelho('')).toBe(false)
    expect(pedidoDoAparelho(undefined)).toBe(false)
  })
})

describe('report page counts the purchase', () => {
  it.each([
    ['entregue', true, true, true],
    ['pago', true, true, true],
    ['consultando', true, true, true],
    // opened on another device in the first 6 hours: the duplicate seen in GA4
    ['entregue', true, false, false],
    ['pago', true, false, false],
    // old delivery on the buyer's own device: a read, not a purchase
    ['entregue', false, true, false],
    ['aguardando_pagamento', true, true, false],
    ['reembolsado', true, true, false],
    [undefined, true, true, false],
  ])('status %s, recent delivery %s, this device %s -> %s', (status, recente, doAparelho, esperado) => {
    expect(compraContaNoRelatorio(status as string | undefined, recente as boolean, doAparelho as boolean)).toBe(esperado)
  })
})
