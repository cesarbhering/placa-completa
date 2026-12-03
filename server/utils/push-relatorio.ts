// "Report ready" push of app purchases (Dilmar, 29/11/2026): when the order
// turns 'entregue', the phone that bought gets a push through Firebase Cloud
// Messaging (FCM HTTP v1), next to the delivery e-mail. The app opens on the
// report of that plate.
//
// - One push per order: its own stamp, pedidos_premium.push_pronto_em. Whoever
//   wins the update made on "still null" sends, so the three points that write
//   'entregue' can all call this and only the first one pushes.
// - One attempt per order: the stamp stays even when FCM fails. The e-mail is
//   the guaranteed channel and nothing sweeps to try again.
// - Never throws and never holds the delivery: callers fire it loose
//   (`void enviarPushRelatorioPronto(...).catch(() => {})`).
// - Order without an FCM token: skipped whole (no SDK, no stamp, no log), so
//   the delivery and the e-mail run exactly as they did before the push.
// - Off without NUXT_FIREBASE_SERVICE_ACCOUNT (fail-open, like the rest of the
//   .env): one console.warn per process, answered before the database is read.
// - The FCM token identifies a device: it never goes to a log (nor to the
//   client), and the payload carries no delivery token, report URL or e-mail.
import type { Message } from 'firebase-admin/messaging'

/** Fixed URL (staging points to it too): public/push/logo.png, 512x512. */
export const URL_LOGO_PUSH = 'https://placacompleta.com.br/push/logo.png'
export const TITULO_PUSH_PRONTO = 'Relatório pronto'

/** Android channel the app creates (PUSH_CHANNEL_ID in the app). */
const CANAL_ANDROID = 'general'
const NOME_APP_FIREBASE = 'push-relatorio'
/** What the app sends in fcm_token: FCM tokens are urlsafe, up to a few hundred characters. */
const REGRA_FCM_TOKEN = /^[A-Za-z0-9_:.-]{20,512}$/
/** FCM answers that say this token will never work again: it is cleared from the order. */
const CODIGOS_TOKEN_INVALIDO = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
])

export type EnviarPush = (mensagem: Message) => Promise<void>
export type ResultadoPush = 'enviado' | 'sem_token' | 'ja_enviado' | 'desligado' | 'token_invalido' | 'falhou'

export function textoPushPronto(placa: string): string {
  return `Seu relatório da placa ${placa} está pronto, clique aqui para vê-lo.`
}

/**
 * The token the app sent, or null. Anything that is not a plausible FCM token
 * counts as absent: a bad token never turns into a 400 nor stops a purchase.
 */
export function lerFcmToken(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const limpo = valor.trim()
  return REGRA_FCM_TOKEN.test(limpo) ? limpo : null
}

/** `data` carries only the screen and the plate: the app reads nothing else. */
export function montarMensagemPushPronto(fcmToken: string, placa: string): Message {
  return {
    token: fcmToken,
    notification: { title: TITULO_PUSH_PRONTO, body: textoPushPronto(placa) },
    data: { screen: 'report', plate: placa },
    android: {
      priority: 'high',
      notification: { channelId: CANAL_ANDROID, imageUrl: URL_LOGO_PUSH },
    },
    // iOS shows the big image only with a Notification Service Extension (the
    // app does not have one yet); without it, it ignores the image.
    apns: {
      payload: { aps: { mutableContent: true, sound: 'default' } },
      fcmOptions: { imageUrl: URL_LOGO_PUSH },
    },
  }
}

let enviarMemoizado: EnviarPush | null = null

/**
 * Sender over firebase-admin, or null when the service account is missing or
 * unusable. The JSON goes in base64 in an env (NUXT_FIREBASE_SERVICE_ACCOUNT),
 * like the Google Play one, because of the line breaks in private_key. The SDK
 * loads on demand: no route pays for it until the first push. The named app is
 * created once per process and reused.
 */
export async function enviarPeloFirebase(): Promise<EnviarPush | null> {
  if (enviarMemoizado) return enviarMemoizado
  const b64 = String((useRuntimeConfig() as any).firebaseServiceAccount || '')
  if (!b64) return null
  try {
    const conta = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'))
    const { initializeApp, cert, getApps } = await import('firebase-admin/app')
    const { getMessaging } = await import('firebase-admin/messaging')
    const app = getApps().find((a) => a.name === NOME_APP_FIREBASE)
      ?? initializeApp({ credential: cert(conta) }, NOME_APP_FIREBASE)
    enviarMemoizado = async (mensagem) => { await getMessaging(app).send(mensagem) }
    return enviarMemoizado
  } catch {
    return null
  }
}

let avisouDesligado = false

const codigoDoErro = (e: any): string => String(e?.code ?? e?.errorInfo?.code ?? 'sem_codigo')

/**
 * Without an FCM token on the order, returns 'sem_token' at once. Otherwise
 * stamps push_pronto_em on "still null" (delivered order with a token) and
 * sends. 0 rows updated: nothing goes; the order is read only to say why
 * (stamp filled: 'ja_enviado'; otherwise there is no token to push to, or the
 * order is not delivered: 'sem_token'). Never throws.
 */
export async function enviarPushRelatorioPronto(
  supabase: any,
  pedidoId: string,
  deps: { enviar?: EnviarPush | null } = {},
): Promise<ResultadoPush> {
  const desligado = (): ResultadoPush => {
    if (!avisouDesligado) {
      avisouDesligado = true
      console.warn('[push-relatorio] Firebase service account missing or invalid: report ready push is off')
    }
    return 'desligado'
  }
  try {
    // Push off (no service account): answered before the database is read.
    const configurado = deps.enviar !== undefined ? !!deps.enviar : !!String((useRuntimeConfig() as any).firebaseServiceAccount || '')
    if (!configurado) return desligado()
    // Order without an FCM token (web purchase, app that sent none): the push is
    // skipped whole. No Firebase SDK, no stamp, no log: the delivery and the
    // e-mail go on exactly as before the push existed.
    const { data: atual, error: erroLeitura } = await supabase.from('pedidos_premium')
      .select('fcm_token').eq('id', pedidoId).maybeSingle()
    if (erroLeitura) throw erroLeitura
    if (!atual?.fcm_token) return 'sem_token'
    const enviar = deps.enviar === undefined ? await enviarPeloFirebase() : deps.enviar
    if (!enviar) return desligado()
    const { data, error } = await supabase.from('pedidos_premium')
      .update({ push_pronto_em: new Date().toISOString() })
      .eq('id', pedidoId).is('push_pronto_em', null).not('fcm_token', 'is', null).eq('status', 'entregue')
      .select('placa,fcm_token')
    if (error) throw error
    const pedido = Array.isArray(data) ? data[0] : null
    if (!pedido) {
      const { data: atual } = await supabase.from('pedidos_premium')
        .select('push_pronto_em').eq('id', pedidoId).maybeSingle()
      return atual?.push_pronto_em ? 'ja_enviado' : 'sem_token'
    }
    try {
      await enviar(montarMensagemPushPronto(pedido.fcm_token, pedido.placa))
      return 'enviado'
    } catch (e: any) {
      const code = codigoDoErro(e)
      if (CODIGOS_TOKEN_INVALIDO.has(code)) {
        await supabase.from('pedidos_premium').update({ fcm_token: null }).eq('id', pedidoId)
        // invalid-argument is also what FCM answers to a malformed payload: leave a trace, code only (no token, no plate).
        console.warn(`[push-relatorio] token discarded pedido=${String(pedidoId).slice(0, 8)} code=${code}`)
        return 'token_invalido'
      }
      // Code only: neither the token nor the plate may reach a log.
      console.warn(`[push-relatorio] send failed pedido=${String(pedidoId).slice(0, 8)} code=${code}`)
      return 'falhou'
    }
  } catch (e: any) {
    console.warn(`[push-relatorio] failed pedido=${String(pedidoId).slice(0, 8)}:`, String(e?.message ?? e?.code ?? 'sem_mensagem'))
    return 'falhou'
  }
}
