/**
 * Probable Sodre lot on a newspaper auction passage (Primeiro Lance), Cesar's
 * request of 2026-12-03: leiloes-api matches the newspaper list with the Sodre
 * lot (same chassis as the newspaper and a single lot with the plate ending)
 * and sends detalhes.lote_provavel. The report shows that lot labeled as
 * "provavel", with its own photos, kept apart from the newspaper's.
 *
 * Input: the object that comes out of passagemLgpd (shared/leilao-lgpd.ts),
 * already reduced to the closed field list and carrying the link in `pagina`.
 */
import { midiasDaPassagem, type MidiaLote } from './foto-lote'

export interface LoteProvavelTela {
  titulo: string
  linhas: { rotulo: string; valor: string }[]
  criterio: string | null
  pagina: string | null
  midias: MidiaLote[]
}

const SITUACAO: Record<string, string> = {
  vendido: 'Vendido',
  'não vendido': 'Não vendido',
  'nao vendido': 'Não vendido',
  condicional: 'Venda condicional',
  cancelado: 'Cancelado',
  retirado: 'Retirado',
  andamento: 'Em andamento',
}

// Sodre lot page. Since 2026-12-05 it is /leilao/<auction>/lote/<lot>; the old /lote/<id> route is a 404.
const PAGINA_SODRE = /^https:\/\/www\.sodresantoro\.com\.br\/leilao\/\d+\/lote\/\d+\/?$/

const texto = (v: unknown): string | null => {
  const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
  return s || null
}

/** "2025-03-22" -> "22/03/2025"; a year before 1900 or an empty system date gives nothing. */
function dataBr(v: unknown): string | null {
  const m = String(v ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m && Number(m[1]) >= 1900 ? `${m[3]}/${m[2]}/${m[1]}` : null
}

/** "guarulhos i/sp" -> "Guarulhos I/SP": capitalized words, roman numerals and state code in upper case. */
function patioLegivel(v: unknown): string | null {
  const s = texto(v)
  if (!s) return null
  return s.toLowerCase().split('/').map((parte, i, todas) => {
    const t = parte.trim()
    if (i === todas.length - 1 && i > 0 && /^[a-z]{2}$/.test(t)) return t.toUpperCase()
    return t.split(/\s+/).map((w) => (/^(i{1,3}|iv|v|vi{1,3})$/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
  }).join('/')
}

/** "média monta" -> "Média monta". */
function primeiraMaiuscula(v: unknown): string | null {
  const s = texto(v)
  return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : null
}

export function loteProvavelParaTela(bruto: unknown, token: string): LoteProvavelTela | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null
  const lp = bruto as Record<string, unknown>
  const linhas: { rotulo: string; valor: string }[] = []
  const add = (rotulo: string, valor: string | null) => { if (valor) linhas.push({ rotulo, valor }) }
  add('Leilão', texto(lp.leilao))
  add('Lote', texto(lp.lote))
  add('Data do pregão', dataBr(lp.data_leilao))
  add('Situação', SITUACAO[String(lp.situacao ?? '').trim().toLowerCase()] ?? null)
  const anos = [texto(lp.ano_fab), texto(lp.ano_mod)].filter(Boolean).join('/')
  add('Veículo no lote', [texto(lp.marca), texto(lp.modelo), anos || null].filter(Boolean).join(' ') || null)
  const km = Number(lp.km)
  add('Km no leilão', Number.isFinite(km) && km > 0 ? `${Math.round(km).toLocaleString('pt-BR')} km` : null)
  add('Pátio', patioLegivel(lp.patio))
  add('Monta', primeiraMaiuscula(lp.monta))
  if (!linhas.length) return null
  const casa = texto(lp.casa)
  const pagina = texto(lp.pagina)
  return {
    titulo: `Lote provável na ${casa && !/^sodre santoro$/i.test(casa) ? casa : 'Sodré Santoro'}`,
    linhas,
    criterio: texto(lp.criterio),
    pagina: pagina && PAGINA_SODRE.test(pagina) ? pagina : null,
    midias: midiasDaPassagem({ detalhes: { fotos: lp.fotos } }, token, 'do lote provável na Sodré'),
  }
}
