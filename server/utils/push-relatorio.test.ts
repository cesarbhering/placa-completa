// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// "Report ready" push of app purchases (spec 29/11/2026, section 5.2). All data
// here is fictitious. The sender is injected; the Firebase SDK is mocked.

type Linha = Record<string, any>

const AGORA = '2026-11-29T15:00:00.000Z'
const TOKEN = 'fcm-token-ficticio:APA91bFictitious_0123456789'

const firebase = vi.hoisted(() => ({
  initializeApp: vi.fn(),
  cert: vi.fn(),
  getApps: vi.fn(),
  send: vi.fn(),
  getMessaging: vi.fn(),
}))
vi.mock('firebase-admin/app', () => ({
  initializeApp: firebase.initializeApp,
  cert: firebase.cert,
  getApps: firebase.getApps,
}))
vi.mock('firebase-admin/messaging', () => ({ getMessaging: firebase.getMessaging }))

const config: any = { firebaseServiceAccount: '' }
vi.stubGlobal('useRuntimeConfig', () => config)

/** The module keeps state (warn once, memoized app): a fresh copy per test. */
async function carregar() {
  vi.resetModules()
  return await import('./push-relatorio')
}

/**
 * In-memory Supabase with the calls the push makes. Each call resolves on a
 * later macrotask and a conditional update checks and writes in one step, so
 * two flows started together interleave like two containers on one database.
 */
function bancoFalso(pedidos: Linha[] = []) {
  const db: Record<string, Linha[]> = { pedidos_premium: pedidos.map((l) => ({ ...l })) }
  const from = vi.fn((tabela: string) => {
    const filtros: ((l: Linha) => boolean)[] = []
    let valores: Linha | null = null
    let projecao: string[] | null = null
    const executar = () => {
      const alvo = (db[tabela] ?? []).filter((l) => filtros.every((f) => f(l)))
      const cols = (l: Linha) => (projecao ? Object.fromEntries(projecao.map((c) => [c, l[c] ?? null])) : { ...l })
      if (valores) for (const l of alvo) Object.assign(l, valores)
      return { data: alvo.map(cols), error: null }
    }
    const depois = () => new Promise((r) => setTimeout(r, 0))
    const b: any = {
      select: (cols?: string) => { projecao = cols ? cols.split(',').map((c) => c.trim()) : null; return b },
      eq: (c: string, v: any) => { filtros.push((l) => (l[c] ?? null) === v); return b },
      is: (c: string, v: any) => { filtros.push((l) => (l[c] ?? null) === v); return b },
      not: (c: string, op: string, v: any) => {
        if (op !== 'is' || v !== null) throw new Error(`fake: not(${c}, ${op}) sem suporte`)
        filtros.push((l) => (l[c] ?? null) !== null)
        return b
      },
      update: (v: Linha) => { valores = v; return b },
      maybeSingle: () => depois().then(() => ({ data: executar().data[0] ?? null, error: null })),
      then: (res: any, rej: any) => depois().then(executar).then(res, rej),
    }
    return b
  })
  return { cliente: { from } as any, db, from }
}

function pedido(over: Linha = {}): Linha {
  return {
    id: 'pedido-1', placa: 'ABC1D23', status: 'entregue',
    fcm_token: TOKEN, push_pronto_em: null,
    ...over,
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(AGORA))
  config.firebaseServiceAccount = ''
  for (const fn of Object.values(firebase)) fn.mockReset()
  firebase.getApps.mockReturnValue([])
  firebase.initializeApp.mockReturnValue({ name: 'push-relatorio' })
  firebase.cert.mockImplementation((conta: any) => conta)
  firebase.send.mockResolvedValue('projects/p/messages/1')
  firebase.getMessaging.mockReturnValue({ send: firebase.send })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('lerFcmToken', () => {
  it('aceita um token valido', async () => {
    const { lerFcmToken } = await carregar()
    expect(lerFcmToken(TOKEN)).toBe(TOKEN)
  })

  it('apara os espacos', async () => {
    const { lerFcmToken } = await carregar()
    expect(lerFcmToken(`  ${TOKEN}\n`)).toBe(TOKEN)
  })

  it('aceita 20 e 512 caracteres', async () => {
    const { lerFcmToken } = await carregar()
    expect(lerFcmToken('a'.repeat(20))).toBe('a'.repeat(20))
    expect(lerFcmToken('a'.repeat(512))).toBe('a'.repeat(512))
  })

  it.each([
    ['vazio', ''],
    ['19 caracteres', 'a'.repeat(19)],
    ['513 caracteres', 'a'.repeat(513)],
    ['numero', 1234567890123456789012],
    ['objeto', { token: TOKEN }],
    ['null', null],
    ['undefined', undefined],
    ['espaco no meio', `${'a'.repeat(15)} ${'a'.repeat(15)}`],
    ['caractere fora da regra', `${'a'.repeat(25)}/../x`],
    ['e-mail', 'cliente@exemplo.com.br.ficticio'],
  ])('trata como ausente: %s', async (_nome, valor) => {
    const { lerFcmToken } = await carregar()
    expect(lerFcmToken(valor)).toBeNull()
  })
})

describe('montarMensagemPushPronto', () => {
  it('monta o payload inteiro do contrato', async () => {
    const { montarMensagemPushPronto, textoPushPronto, TITULO_PUSH_PRONTO, URL_LOGO_PUSH } = await carregar()
    expect(montarMensagemPushPronto(TOKEN, 'ABC1D23')).toEqual({
      token: TOKEN,
      notification: { title: TITULO_PUSH_PRONTO, body: textoPushPronto('ABC1D23') },
      data: { screen: 'report', plate: 'ABC1D23' },
      android: {
        priority: 'high',
        notification: { channelId: 'general', imageUrl: URL_LOGO_PUSH },
      },
      apns: {
        payload: { aps: { mutableContent: true, sound: 'default' } },
        fcmOptions: { imageUrl: URL_LOGO_PUSH },
      },
    })
  })

  it('a copy aprovada e a logo ficam fixas', async () => {
    const { textoPushPronto, TITULO_PUSH_PRONTO, URL_LOGO_PUSH } = await carregar()
    expect(TITULO_PUSH_PRONTO).toBe('Relatório pronto')
    expect(textoPushPronto('ABC1D23')).toBe('Seu relatório da placa ABC1D23 está pronto, clique aqui para vê-lo.')
    expect(URL_LOGO_PUSH).toBe('https://placacompleta.com.br/push/logo.png')
  })

  it('nao leva token de entrega, link do relatorio nem e-mail', async () => {
    const { montarMensagemPushPronto } = await carregar()
    const texto = JSON.stringify(montarMensagemPushPronto(TOKEN, 'ABC1D23'))
    expect(texto).not.toContain('token_entrega')
    expect(texto).not.toContain('/premium/')
    expect(texto).not.toContain('@')
  })
})

describe('enviarPushRelatorioPronto', () => {
  it('sem envio responde desligado, nao toca no banco e avisa uma vez', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente, from } = bancoFalso([pedido()])
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar: null })).toBe('desligado')
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar: null })).toBe('desligado')
    expect(from).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('sem a variavel do Firebase tambem fica desligado, sem tocar no banco', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente, from } = bancoFalso([pedido()])
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1')).toBe('desligado')
    expect(from).not.toHaveBeenCalled()
  })

  it('caminho feliz: envia uma vez com a placa e grava o carimbo', async () => {
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente, db } = bancoFalso([pedido()])
    const enviar = vi.fn().mockResolvedValue(undefined)
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar })).toBe('enviado')
    expect(enviar).toHaveBeenCalledTimes(1)
    const mensagem = enviar.mock.calls[0][0]
    expect(mensagem.token).toBe(TOKEN)
    expect(mensagem.data).toEqual({ screen: 'report', plate: 'ABC1D23' })
    expect(db.pedidos_premium[0].push_pronto_em).toBe(AGORA)
    expect(db.pedidos_premium[0].fcm_token).toBe(TOKEN)
  })

  it('pedido sem fcm_token pula o push inteiro: nao carrega o Firebase, nao carimba, nao loga', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    config.firebaseServiceAccount = Buffer.from(JSON.stringify({ project_id: 'p', client_email: 'a@b.c', private_key: 'k' })).toString('base64')
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente, db } = bancoFalso([pedido({ fcm_token: null })])
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1')).toBe('sem_token')
    expect(firebase.initializeApp).not.toHaveBeenCalled()
    expect(firebase.getApps).not.toHaveBeenCalled()
    expect(db.pedidos_premium[0]).toEqual(pedido({ fcm_token: null }))
    expect(warn).not.toHaveBeenCalled()
  })

  it('pedido sem fcm_token nao envia', async () => {
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente, db } = bancoFalso([pedido({ fcm_token: null })])
    const enviar = vi.fn()
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar })).toBe('sem_token')
    expect(enviar).not.toHaveBeenCalled()
    expect(db.pedidos_premium[0].push_pronto_em).toBeNull()
  })

  it('carimbo ja preenchido nao envia de novo', async () => {
    const { enviarPushRelatorioPronto } = await carregar()
    const antes = '2026-11-29T14:00:00.000Z'
    const { cliente, db } = bancoFalso([pedido({ push_pronto_em: antes })])
    const enviar = vi.fn()
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar })).toBe('ja_enviado')
    expect(enviar).not.toHaveBeenCalled()
    expect(db.pedidos_premium[0].push_pronto_em).toBe(antes)
  })

  it('duas chamadas em paralelo enviam uma vez so', async () => {
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente } = bancoFalso([pedido()])
    const enviar = vi.fn().mockResolvedValue(undefined)
    const respostas = await Promise.all([
      enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar }),
      enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar }),
    ])
    expect(enviar).toHaveBeenCalledTimes(1)
    expect([...respostas].sort()).toEqual(['enviado', 'ja_enviado'])
  })

  it.each(['pago', 'pendente', 'aguardando_pagamento'])('pedido em %s nao envia nem carimba', async (status) => {
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente, db } = bancoFalso([pedido({ status })])
    const enviar = vi.fn()
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar })).not.toBe('enviado')
    expect(enviar).not.toHaveBeenCalled()
    expect(db.pedidos_premium[0].push_pronto_em).toBeNull()
  })

  it('pedido inexistente nao envia e nao lanca', async () => {
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente } = bancoFalso([])
    const enviar = vi.fn()
    await expect(enviarPushRelatorioPronto(cliente, 'nao-existe', { enviar })).resolves.not.toBe('enviado')
    expect(enviar).not.toHaveBeenCalled()
  })

  it.each([
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token',
    'messaging/invalid-argument',
  ])('%s limpa o fcm_token, mantem o carimbo e nao lanca', async (code) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente, db } = bancoFalso([pedido()])
    const enviar = vi.fn().mockRejectedValue(Object.assign(new Error('fcm'), { code }))
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar })).toBe('token_invalido')
    expect(db.pedidos_premium[0].fcm_token).toBeNull()
    expect(db.pedidos_premium[0].push_pronto_em).toBe(AGORA)
    expect(warn).toHaveBeenCalledTimes(1)
    const registrado = JSON.stringify(warn.mock.calls)
    expect(registrado).toContain(code)
    expect(registrado).not.toContain(TOKEN)
    expect(registrado).not.toContain('ABC1D23')
  })

  it('o codigo do erro do firebase-admin tambem vem em errorInfo', async () => {
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente, db } = bancoFalso([pedido()])
    const enviar = vi.fn().mockRejectedValue({ errorInfo: { code: 'messaging/registration-token-not-registered' } })
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar })).toBe('token_invalido')
    expect(db.pedidos_premium[0].fcm_token).toBeNull()
  })

  it('erro transitorio mantem token e carimbo, avisa sem token nem placa e nao lanca', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { enviarPushRelatorioPronto } = await carregar()
    const { cliente, db } = bancoFalso([pedido()])
    const enviar = vi.fn().mockRejectedValue(Object.assign(new Error(`falha ${TOKEN} ABC1D23`), { code: 'messaging/internal-error' }))
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar })).toBe('falhou')
    expect(db.pedidos_premium[0].fcm_token).toBe(TOKEN)
    expect(db.pedidos_premium[0].push_pronto_em).toBe(AGORA)
    expect(warn).toHaveBeenCalledTimes(1)
    const registrado = JSON.stringify(warn.mock.calls)
    expect(registrado).not.toContain(TOKEN)
    expect(registrado).not.toContain('ABC1D23')
  })

  it('banco que lanca responde falhou e nao lanca', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { enviarPushRelatorioPronto } = await carregar()
    const cliente: any = { from: () => { throw new Error('conexao caiu') } }
    const enviar = vi.fn()
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar })).toBe('falhou')
    expect(enviar).not.toHaveBeenCalled()
  })

  it('banco que rejeita com objeto sem message responde falhou e nao leva o objeto ao log', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { enviarPushRelatorioPronto } = await carregar()
    const cliente: any = { from: () => { throw { detalhe: TOKEN } } }
    const enviar = vi.fn()
    expect(await enviarPushRelatorioPronto(cliente, 'pedido-1', { enviar })).toBe('falhou')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(warn.mock.calls)).not.toContain(TOKEN)
  })

  it('erro devolvido pelo banco no carimbo responde falhou', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { enviarPushRelatorioPronto } = await carregar()
    const b: any = {}
    for (const m of ['update', 'select', 'eq', 'is', 'not', 'maybeSingle']) b[m] = () => b
    b.then = (res: any) => Promise.resolve({ data: null, error: { message: 'gateway' } }).then(res)
    const enviar = vi.fn()
    expect(await enviarPushRelatorioPronto({ from: () => b } as any, 'pedido-1', { enviar })).toBe('falhou')
    expect(enviar).not.toHaveBeenCalled()
  })
})

describe('enviarPeloFirebase', () => {
  const conta = { project_id: 'projeto-ficticio', client_email: 'push@projeto-ficticio.iam.gserviceaccount.com', private_key: 'chave-ficticia' }
  const emBase64 = (v: unknown) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64')

  it('variavel vazia: null, sem iniciar o SDK', async () => {
    const { enviarPeloFirebase } = await carregar()
    expect(await enviarPeloFirebase()).toBeNull()
    expect(firebase.initializeApp).not.toHaveBeenCalled()
  })

  it('base64 que nao e JSON: null', async () => {
    config.firebaseServiceAccount = emBase64('{ isto nao e json')
    const { enviarPeloFirebase } = await carregar()
    expect(await enviarPeloFirebase()).toBeNull()
    expect(firebase.initializeApp).not.toHaveBeenCalled()
  })

  it('credencial que o SDK recusa: null, sem lancar', async () => {
    config.firebaseServiceAccount = emBase64({ client_email: 'a@b.com' })
    firebase.cert.mockImplementation(() => { throw new Error('Service account object must contain a string "private_key" property.') })
    const { enviarPeloFirebase } = await carregar()
    expect(await enviarPeloFirebase()).toBeNull()
  })

  it('conta valida: inicia o app nomeado uma vez em duas chamadas e envia pelo getMessaging', async () => {
    config.firebaseServiceAccount = emBase64(conta)
    const { enviarPeloFirebase, montarMensagemPushPronto } = await carregar()
    const primeira = await enviarPeloFirebase()
    const segunda = await enviarPeloFirebase()
    expect(primeira).toBeTypeOf('function')
    expect(segunda).toBeTypeOf('function')
    expect(firebase.initializeApp).toHaveBeenCalledTimes(1)
    expect(firebase.initializeApp).toHaveBeenCalledWith({ credential: conta }, 'push-relatorio')
    const mensagem = montarMensagemPushPronto(TOKEN, 'ABC1D23')
    await expect(primeira!(mensagem)).resolves.toBeUndefined()
    expect(firebase.getMessaging).toHaveBeenCalledWith({ name: 'push-relatorio' })
    expect(firebase.send).toHaveBeenCalledWith(mensagem)
  })

  it('reaproveita o app nomeado que ja existe', async () => {
    config.firebaseServiceAccount = emBase64(conta)
    const existente = { name: 'push-relatorio' }
    firebase.getApps.mockReturnValue([{ name: '[DEFAULT]' }, existente])
    const { enviarPeloFirebase } = await carregar()
    expect(await enviarPeloFirebase()).toBeTypeOf('function')
    expect(firebase.initializeApp).not.toHaveBeenCalled()
  })

  it('o erro do FCM chega a quem chamou (o util decide o que fazer)', async () => {
    config.firebaseServiceAccount = emBase64(conta)
    firebase.send.mockRejectedValue(Object.assign(new Error('fcm'), { code: 'messaging/internal-error' }))
    const { enviarPeloFirebase, montarMensagemPushPronto } = await carregar()
    const enviar = (await enviarPeloFirebase())!
    await expect(enviar(montarMensagemPushPronto(TOKEN, 'ABC1D23'))).rejects.toMatchObject({ code: 'messaging/internal-error' })
  })
})
