// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

// "Report ready" push on delivery (spec 29/11/2026, section 5.4), point 1:
// processarPedidoPago fires it loose right after the delivery is recorded,
// before the e-mail, and never lets it touch the delivery.

const ordem: string[] = []
const gravarEntregaMock = vi.hoisted(() => vi.fn())
vi.mock('./push-relatorio', () => ({ enviarPushRelatorioPronto: vi.fn(async () => { ordem.push('push'); return 'enviado' }) }))
vi.mock('./parceiro-historico', () => ({
  iniciarHistoricoVeicular: vi.fn(() => new Promise(() => {})),
  completarHistoricoVeicularDepois: vi.fn(),
}))
vi.mock('./renajud-detalhe', () => ({ completarRenajudDepois: vi.fn() }))
vi.mock('./entrega-pedido', () => ({ gravarEntrega: gravarEntregaMock }))
vi.mock('./aviso-venda', () => ({ avisarVenda: vi.fn(async () => {}) }))
vi.mock('./nfse', () => ({ enfileirarNfse: vi.fn(async () => {}), cancelarNfse: vi.fn(async () => {}) }))
vi.mock('./gcc-reserva', () => ({ ambienteDaConsultaPaga: () => 'homolog' }))
vi.mock('./cupom-recompra', () => ({ gerarCupomRecompra: vi.fn(async () => null) }))
// Like the real emVoo for the caller: a task that rejects is not the caller's problem.
vi.mock('./tarefas-em-voo', () => ({ emVoo: (_n: string, fn: () => any) => Promise.resolve().then(fn).catch(() => undefined) }))
vi.mock('./premium-jobs', () => ({ criarJobsDaEntrega: vi.fn(async () => 0) }))
vi.mock('./fotos-na-geracao', () => ({ completarFotosNaGeracao: vi.fn(async () => {}) }))
vi.mock('./fotos-depois', () => ({ agendarFotosRapido: vi.fn() }))

const { processarPedidoPago } = await import('./premium-processar')
const { enviarPushRelatorioPronto } = await import('./push-relatorio')

function banco() {
  const q: any = {}
  for (const m of ['update', 'eq', 'in', 'select', 'is']) q[m] = () => q
  q.then = (ok: any, erro: any) => Promise.resolve({ data: [{ id: 'p1' }], error: null }).then(ok, erro)
  return { from: () => q }
}
const pedido = (x: any = {}) => ({ id: 'p1', placa: 'TST2B34', email: 'cliente@exemplo.com', token_entrega: 'TokenFicticioDeTeste0003', abacatepay_id: 'cobranca-teste', plano: 'completa', ambiente: 'homolog', ...x })

beforeEach(() => {
  ordem.length = 0
  vi.mocked(enviarPushRelatorioPronto).mockClear()
  vi.mocked(enviarPushRelatorioPronto).mockImplementation(async () => { ordem.push('push'); return 'enviado' })
  gravarEntregaMock.mockReset()
  gravarEntregaMock.mockImplementation(async () => { ordem.push('entrega'); return null })
  vi.stubGlobal('useRuntimeConfig', () => ({}))
  vi.stubGlobal('consultarSenatran', vi.fn(async () => ({ consultaId: 'c1', trace: [], placaConsultada: 'TST2B34', response: { chassi: '' } })))
  vi.stubGlobal('montarRelatorioSnapshot', vi.fn(async () => ({ consulta: null })))
  vi.stubGlobal('enviarRelatorioEmail', vi.fn(async () => { ordem.push('email'); return true }))
  vi.stubGlobal('sendErrorEmail', vi.fn(async () => {}))
  vi.stubGlobal('ehErroDeRede', () => false)
  vi.stubGlobal('esperar', async () => {})
  vi.stubGlobal('temRecallPendente', () => false)
  vi.stubGlobal('completarRecallMontadoraDepois', () => {})
  vi.stubGlobal('completarDetranDepois', () => {})
  vi.stubGlobal('provedorDoPedido', () => ({ reembolsarPix: async () => ({ ok: true }) }))
  vi.stubGlobal('deveAvisarClienteEstorno', () => false)
  vi.stubGlobal('enviarEstornoEmail', async () => true)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('report ready push in the paid order flow', () => {
  it('fires once with the order id, after the delivery is recorded and before the e-mail', async () => {
    const sb = banco()
    await processarPedidoPago(sb, pedido())
    expect(enviarPushRelatorioPronto).toHaveBeenCalledTimes(1)
    expect(vi.mocked(enviarPushRelatorioPronto).mock.calls[0].slice(0, 2)).toEqual([sb, 'p1'])
    expect(ordem.indexOf('entrega')).toBeLessThan(ordem.indexOf('push'))
    expect(ordem.indexOf('push')).toBeLessThan(ordem.indexOf('email'))
  })

  it('a push that rejects changes nothing: the e-mail still goes', async () => {
    vi.mocked(enviarPushRelatorioPronto).mockRejectedValue(new Error('fcm fora do ar'))
    await expect(processarPedidoPago(banco(), pedido())).resolves.not.toThrow()
    expect(ordem).toContain('email')
  })

  it('the delivery is not recorded (error): no push from here', async () => {
    gravarEntregaMock.mockImplementation(async () => 'falha simulada')
    await processarPedidoPago(banco(), pedido())
    expect(enviarPushRelatorioPronto).not.toHaveBeenCalled()
  })

  it('paid query fails and the order is refunded: no push', async () => {
    vi.stubGlobal('consultarSenatran', vi.fn(async () => { throw new Error('HTTP 404 veiculo nao encontrado') }))
    await processarPedidoPago(banco(), pedido())
    expect(enviarPushRelatorioPronto).not.toHaveBeenCalled()
  })
})
