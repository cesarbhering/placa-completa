import { alertarFalhaHaiku } from './alerta-haiku'
// Melhor candidato FIPE pro relatorio PAGO (ver docs/feat-fipe-melhor-candidato.md).
//
// O problema real (OXK7426, Etios HB X 1.3): a wdapi devolveu so 3
// candidatos de score, todos Sedan 1.5 - a versao certa nem estava na
// lista. Aqui a gente monta um universo maior (nossa fipe-api) e aplica um
// funil deterministico (cilindrada->litragem, carroceria, versao) antes de
// recorrer a um LLM. So entra no jogo quando sobra mais de um candidato
// depois do funil; quando sobra exatamente um, a decisao e por REGRA, sem
// LLM nenhum.
//
// Fail-open TOTAL: qualquer erro (fipe-api fora do ar, Haiku fora/timeout,
// parse ruim) cai no comportamento de sempre - melhor score da wdapi - e so
// loga. Isto nunca pode quebrar a montagem do relatorio.

import { marcaExibicao } from '../../shared/marca-exibicao'
import { codigoDaTabela, type TabelaFipe } from '../../shared/tabela-fipe'
import { cambioDoNome, cambioPorSufixo, versaoFipeManual, versaoFipeAutomatica, opcoesDeCambio } from '../../shared/cambio-nome'
import { cambioPeloChassi } from '../../shared/cambio-chassi'
import { filtrarPelaVersaoDoNome, filtrarPeloModeloDoNome, filtrarPelaVariante, filtrarPeloNomeDoVeiculo, versaoDoNome, siglasParaPrompt, fatosMercedes, LEGENDA_MERCEDES, fatosPicapeGM, LEGENDA_PICAPE_GM, LEGENDA_RENAULT, faltaVersaoDoNome, modeloQueCasa, filtrarPelasPalavrasDoNome, opcoesDePortas, portasDoNome } from '../../shared/versao-fipe'
import { fatosToyota, LEGENDA_TOYOTA } from '../../shared/toyota-nome'
import { LEGENDA_GWM } from '../../shared/gwm-nome'
import { ehEletricoPuro, ehHibrido, ehPlugin } from '../../shared/propulsao'

export { codigoDaTabela, type TabelaFipe }

export interface FipeCandidato {
  codigo_fipe: string
  modelo: string
  valor: number | null
  texto_valor: string | null
  combustivel: string | null
  mes_referencia: string | null
  // Identificador interno da fipe-api usado por /models/fipe/{codigo_modelo}
  // /price-history - NAO e o mesmo numero que codigo_fipe (ex: codigo_fipe
  // "002122-9" tem codigo_modelo "6246"). So vem de graca quando o candidato
  // e da wdapi; quando vem do universo da fipe-api (/modelos, que nao expoe
  // esse campo) e resolvido sob demanda so pro escolhido, ver
  // resolverCodigoModelo().
  codigoModelo?: string | null
}

// regra_cambio_sufixo: o funil chegou a 1 candidato porque o "A"/"M" no fim do
// nome do cadastro disse o cambio (shared/cambio-nome.ts, cambioPorSufixo).
// regra_versao: chegou a 1 porque a sigla de versao do nome (EXC, HL, PR2, D...)
// casou com a versao da FIPE; sem ela sobrava mais de um.
// eixos: caminhao; chegou a 1 porque a quantidade de eixos do registro casou
// com a versao FIPE que declara eixos no nome ("3-Eixos", "6x2"...).
export type FipeDecididoPor = 'regra' | 'regra_versao' | 'regra_cambio_sufixo' | 'eixos' | 'haiku' | 'ambiguo' | 'fallback' | 'wdapi'

export interface FipeMelhorCandidatoResultado {
  escolhido: FipeCandidato | null
  decididoPor: FipeDecididoPor
  candidatos: FipeCandidato[]
  confianca?: 'alta' | 'media' | 'baixa'
  justificativa?: string
}

export interface FipeMelhorCandidatoInput {
  // registro cru do senatran_consultas.response[0] (ou equivalente)
  senatran: {
    cilindrada?: number | string | null
    potencia?: number | string | null
    descricaoMarcaModelo?: string | null
    anoModelo?: number | string | null
    // Codigo de combustivel do registro: desempata so diesel/eletrico (claros).
    codigoCombustivel?: number | string | null
    // So pra saber se e moto: o funil de carro (litragem, carroceria, cambio)
    // nao vale pra duas rodas.
    descricaoTipoVeiculo?: string | null
    descricaoEspecie?: string | null
    // Camada 2: cambio de um sinal externo (recall), usado so quando a descricao
    // do registro nao traz MT/AT.
    transmissaoHint?: 'manual' | 'automatico' | null
    /** Chassi (camada 2: cambio pelo prefixo, so pra desempate de cambio). */
    chassi?: string | null
    /** Caminhao: quantidade de eixos do registro (desempata "3-Eixos", "6x2"...). */
    quantidadeDeEixos?: number | string | null
  } | null
  // payload cru da wdapi (fipe.dados[], VERSAO, marca, anoModelo, extra.combustivel)
  wdapi: any
  /** Segmento ja decidido (server/utils/segmento.ts). Escolhe a tabela FIPE. */
  segmento?: string | null
  fipeApiUrl: string
  fipeApiToken: string
  anthropicApiKey?: string
  /** Token do pedido, so pra o alerta de falha do Haiku (nunca vai pro prompt). */
  pedidoToken?: string | null
}

// Haiku 5.5 (pedido do Cesar, 10/out). Nele `temperature` da 400 (deprecated)
// e o thinking vem ligado por padrao (content[0] vira um bloco 'thinking' e os
// tokens acabam pensando): por isso sem temperature, thinking desligado e o
// texto lido do bloco 'text', onde quer que ele esteja.
export const HAIKU_MODEL = 'claude-haiku-5-5'
// Juiz da FIPE em Opus 5.5 (pedido do Cesar, 01/dez; de 04/nov a 30/nov foi o
// Fable 5.1). O Opus 5.5 NAO aceita thinking 'disabled' nem temperature (400):
// vai 'adaptive' com effort 'low' explicito (o padrao dele e 'medium'), e
// max_tokens maior porque o pensamento conta nele.
// Revisor do DETRAN e agrupador de recall seguem no Haiku (HAIKU_MODEL).
export const FIPE_JUIZ_MODEL = 'claude-opus-5-5'
export const FIPE_JUIZ_MAX_TOKENS = 2000
// O Fable respondia em ~3 s com effort low; 15 s de folga sem segurar a entrega
// (a fila do relatorio e assincrona, o cliente nao espera este fetch na tela).
export const HAIKU_TIMEOUT_MS = 15000
// fipe-api tem timeout proprio: a frio ela passou de 3 s, o funil caia no
// fallback e o valor virava o melhor score da fonte livre.
export const FIPE_API_TIMEOUT_MS = 8000

// ---------------------------------------------------------------------------
// Universo: fipe-api (marca/ano) UNIAO com os candidatos da wdapi.
// ---------------------------------------------------------------------------

function parseValorReais(texto: string | null | undefined): number | null {
  if (!texto) return null
  const n = Number(texto.replace(/[^\d,]/g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

// null = a chamada falhou (fora do ar, timeout, resposta invalida) - sinal
// distinto de "[]" (chamou certinho e nao achou nada), pra quem chama saber
// que deve abortar o funil TODO e cair no fallback, em vez de tentar montar
// o universo so com os poucos candidatos da wdapi (que e exatamente o
// problema que a gente esta tentando resolver).
const MESES_REFERENCIA: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
}

/** "novembro de 2026" -> numero que cresce com o tempo; -1 quando nao da pra ler. */
export function ordemMesReferencia(mes: string | null | undefined): number {
  const t = String(mes || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const m = t.match(/([a-z]+)\s+de\s+(\d{4})/)
  if (!m || !MESES_REFERENCIA[m[1]]) return -1
  return Number(m[2]) * 12 + MESES_REFERENCIA[m[1]]
}

/**
 * Um candidato por codigo FIPE: o do mes de referencia mais recente. Quando a
 * FIPE renomeia o modelo, a fipe-api devolve o mesmo codigo duas vezes, com o
 * nome e o valor de um mes antigo depois do atual, e o antigo ganhava (Royal
 * Enfield, 01/12/2026: valor de outubro/2025 no lugar do de novembro/2026).
 */
export function soMesMaisRecente<T extends { codigo_fipe: string; mes_referencia?: string | null }>(lista: T[]): T[] {
  const porCodigo = new Map<string, T>()
  for (const c of lista) {
    const atual = porCodigo.get(c.codigo_fipe)
    if (!atual || ordemMesReferencia(c.mes_referencia) > ordemMesReferencia(atual.mes_referencia)) porCodigo.set(c.codigo_fipe, c)
  }
  return [...porCodigo.values()]
}

async function buscarUniversoFipeApi(
  marca: string,
  ano: string | number,
  fipeApiUrl: string,
  fipeApiToken: string,
): Promise<FipeCandidato[] | null> {
  if (!marca || !ano || !fipeApiUrl) return null
  const url = `${fipeApiUrl}/modelos?marca=${encodeURIComponent(marca)}&ano=${encodeURIComponent(String(ano))}`
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), FIPE_API_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${fipeApiToken}` },
      signal: controller.signal,
    })
    if (!res.ok) return null
    const body = await res.json()
    const lista = Array.isArray(body?.data) ? body.data : []
    return soMesMaisRecente(lista
      .filter((item: any) => item?.codigo_fipe && item?.modelo)
      .map((item: any) => ({
        codigo_fipe: String(item.codigo_fipe),
        modelo: String(item.modelo),
        valor: typeof item.valor === 'number' ? item.valor : parseValorReais(String(item.valor ?? '')),
        texto_valor: null,
        combustivel: item.combustivel ?? null,
        mes_referencia: item.mes_referencia ?? null,
      })))
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * Universo da fipe-api com UMA nova tentativa quando a chamada falha (null).
 * Uma oscilacao de segundos deixava o relatorio pago sem FIPE e sem lista
 * (caso Onix 10TAT HB, 01/nov/2026). "[]" (respondeu e nao achou) nao repete.
 */
async function buscarUniversoComRetentativa(
  marca: string,
  ano: string | number,
  fipeApiUrl: string,
  fipeApiToken: string,
): Promise<FipeCandidato[] | null> {
  const primeira = await buscarUniversoFipeApi(marca, ano, fipeApiUrl, fipeApiToken)
  if (primeira !== null || !marca || !ano || !fipeApiUrl) return primeira
  return buscarUniversoFipeApi(marca, ano, fipeApiUrl, fipeApiToken)
}

// ---------------------------------------------------------------------------
// Tabela FIPE (carros, motos, caminhoes).
//
// A FIPE tem tres tabelas e o codigo FIPE diz de qual e: carros comecam com 0,
// motos com 8, caminhoes e onibus com 5. A busca por marca na fipe-api mistura
// as tabelas quando o nome coincide (HONDA traz moto e carro), e o apelido de
// marca leva pra tabela de carros ("VW" vira "VW - VolksWagen"). Foi assim que
// um caminhao VW 24.280 (PUF7J27) saiu com o valor de um Touareg. Por isso o
// universo inteiro, inclusive os candidatos da fonte livre, passa pelo filtro
// da tabela certa.
// ---------------------------------------------------------------------------

const RE_TIPO_MOTO = /MOTOCICLETA|MOTONETA|CICLOMOTOR|TRICICLO|QUADRICICLO|SCOOTER|\bMOTO\b/i
const RE_TIPO_CAMINHAO = /CAMINH[AÃ]O|[OÔ]NIBUS|MICRO-?[OÔ]NIBUS|CAVALO MEC|TRATOR/i

/**
 * Tabela FIPE do veiculo. O tipo do registro manda (CAMINHAO, CAMINHAO TRATOR,
 * ONIBUS -> caminhoes; MOTOCICLETA, MOTONETA, CICLOMOTOR -> motos); depois o
 * segmento ja decidido; o resto e carro (inclusive CAMINHONETE, que na FIPE e
 * tabela de carros).
 */
export function tabelaFipe(
  senatran: FipeMelhorCandidatoInput['senatran'],
  wdapi?: any,
  segmento?: string | null,
): TabelaFipe {
  const tipo = `${senatran?.descricaoTipoVeiculo ?? ''} ${senatran?.descricaoEspecie ?? ''}`
  if (RE_TIPO_CAMINHAO.test(tipo)) return 'caminhoes'
  if (RE_TIPO_MOTO.test(tipo)) return 'motos'
  if (segmento === 'caminhao') return 'caminhoes'
  if (segmento === 'moto') return 'motos'
  const fonte = `${wdapi?.segmento ?? ''} ${wdapi?.sub_segmento ?? ''} ${wdapi?.extra?.tipo_veiculo ?? ''} ${wdapi?.extra?.segmento ?? ''}`
  if (RE_TIPO_CAMINHAO.test(fonte)) return 'caminhoes'
  if (ehMoto(senatran, wdapi)) return 'motos'
  return 'carros'
}

const soAlnum = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '')

/**
 * Algum pedaco do nome FIPE casa com o nome do modelo ("24.280" ~ "24-280",
 * "L 2638" ~ "L-2638"). Nome so com numero ("2638") tambem casa como sufixo de
 * prefixo curto ("L-2638", "LK-2638", "LS-2638"): ai quem desempata e o nome
 * composto com a letra (ver nomesDoModelo).
 */
function nomeCasa(modelo: string, nome: string): boolean {
  const n = soAlnum(nome)
  if (!n) return false
  return String(modelo || '').split(/\s+/).some((t) => {
    const a = soAlnum(t)
    if (a === n || (a.startsWith(n) && /\d$/.test(n))) return true
    return /^\d{3,}$/.test(n) && /^[A-Z]{1,3}\d+$/.test(a) && a.endsWith(n)
  })
}

/**
 * Nomes do modelo pra casar com a FIPE, do mais especifico ao mais geral.
 * Caminhao: "M.BENZ/L 2638" -> ["L2638", "2638"]; "M.BENZ/LS 2638" ->
 * ["LS2638", "2638"] (prefixo de ate 3 letras + numero). Caso CYU7D91: o "L"
 * sumia e o nome virava "2638", que nao casava com "L-2638".
 */
export function nomesDoModelo(tokens: string[]): string[] {
  const [a, b] = tokens
  if (a && b && /^[A-Z]{1,3}$/.test(a) && /^\d{3,5}$/.test(b)) return [a + b, b]
  return a ? [a] : []
}

/**
 * Candidato serve pra este veiculo? Da tabela certa, sempre. Da tabela de
 * carros num caminhao, so se o nome bater: van e caminhao leve (Master, HR,
 * Bongo) sao registrados como CAMINHAO mas estao na tabela de carros da FIPE.
 * Moto nunca aceita outra tabela.
 */
export function candidatoDaTabela(
  codigo: string | null | undefined,
  modelo: string | null | undefined,
  tabela: TabelaFipe,
  nomeModelo: string | null | undefined,
): boolean {
  if (codigoDaTabela(codigo, tabela)) return true
  if (tabela !== 'caminhoes' || !nomeModelo) return false
  return codigoDaTabela(codigo, 'carros') && nomeCasa(String(modelo || ''), nomeModelo)
}

/** Nome do modelo no registro: "VW/24.280 CRM 6X2" -> "24.280". */
export function nomeDoModelo(senatran: FipeMelhorCandidatoInput['senatran'], wdapi?: any): string | null {
  const t = tokensDoModelo(senatran?.descricaoMarcaModelo || wdapi?.MODELO)
  // Prefixo de 1 letra + numero ("L 2638", "F 4000"): o nome e o composto.
  if (t[0]?.length === 1 && /^\d{3,5}$/.test(t[1] || '')) return t[0] + t[1]
  return t[0] || null
}

function soDaTabela<T extends { codigo_fipe: string; modelo: string }>(lista: T[], tabela: TabelaFipe, nome: string | null): T[] {
  return lista.filter((c) => candidatoDaTabela(c.codigo_fipe, c.modelo, tabela, nome))
}

function candidatosDaWdapi(wdapi: any): FipeCandidato[] {
  const dados = wdapi?.fipe?.dados
  if (!Array.isArray(dados)) return []
  return dados
    .filter((d: any) => d?.codigo_fipe && d?.texto_modelo)
    .map((d: any) => ({
      codigo_fipe: String(d.codigo_fipe),
      modelo: String(d.texto_modelo),
      valor: parseValorReais(d.texto_valor),
      texto_valor: d.texto_valor ?? null,
      combustivel: d.combustivel ?? null,
      mes_referencia: d.mes_referencia ?? null,
      codigoModelo: d.codigo_modelo ? String(d.codigo_modelo) : null,
    }))
}

// ---------------------------------------------------------------------------
// Resolucao lazy do codigo_modelo (so pro escolhido, so quando falta).
// /brands e /brands/{id}/models nao mudam com frequencia - cache em memoria
// do processo e suficiente, fail-open (null) em qualquer erro.
// ---------------------------------------------------------------------------

// Marcas da fipe-api com o tipo de veiculo (1 carros, 2 motos, 3 caminhoes).
// O NOME sozinho colide entre tabelas ("Honda" carros x "HONDA" motos,
// "Fiat" x "FIAT"): o cache antigo por nome em minusculas guardava so uma
// delas, e a PCX 150 (FZK5F28) ficou sem historico e sem seguro.
type MarcaFipe = { id: number; nome: string; tipo: number | null }
const marcasCache = new Map<string, { em: number; lista: MarcaFipe[] }>()
const TTL_MARCAS = 12 * 60 * 60 * 1000
const TIPO_DA_TABELA: Record<TabelaFipe, number> = { carros: 1, motos: 2, caminhoes: 3 }

async function marcasFipe(fipeApiUrl: string, fipeApiToken: string): Promise<MarcaFipe[]> {
  const hit = marcasCache.get(fipeApiUrl)
  if (hit && Date.now() - hit.em < TTL_MARCAS) return hit.lista
  const res = await fetch(`${fipeApiUrl}/brands`, { headers: { Authorization: `Bearer ${fipeApiToken}` } })
  if (!res.ok) return []
  const body = await res.json()
  const lista: MarcaFipe[] = (Array.isArray(body?.data) ? body.data : [])
    .filter((b: any) => typeof b?.name === 'string' && typeof b?.id === 'number')
    .map((b: any) => ({ id: b.id, nome: b.name.trim().toLowerCase(), tipo: typeof b.vehicle_type === 'number' ? b.vehicle_type : null }))
  if (lista.length) marcasCache.set(fipeApiUrl, { em: Date.now(), lista })
  return lista
}

/** Tabela do candidato pelo codigo FIPE (0 carros, 8 motos, 5 caminhoes). */
function tabelaDoCodigo(codigo: string): TabelaFipe | null {
  for (const t of ['carros', 'motos', 'caminhoes'] as TabelaFipe[]) {
    if (/^\d{6}-\d$/.test(codigo) && codigoDaTabela(codigo, t)) return t
  }
  return null
}

/**
 * Marcas onde procurar o modelo: as do tipo da tabela do candidato primeiro,
 * com o nome da marca nessa tabela (VOLKSWAGEN x "VW - VolksWagen"); as
 * outras com o mesmo nome so depois.
 */
export async function marcasParaResolver(
  marca: string,
  codigoFipe: string,
  fipeApiUrl: string,
  fipeApiToken: string,
): Promise<number[]> {
  const lista = await marcasFipe(fipeApiUrl, fipeApiToken)
  const tabela = tabelaDoCodigo(codigoFipe)
  const nomes = new Set([marca, tabela ? marcaParaFipeApi(marca, tabela) : marca].map((n) => String(n || '').trim().toLowerCase()))
  const comNome = lista.filter((b) => nomes.has(b.nome))
  const tipo = tabela ? TIPO_DA_TABELA[tabela] : null
  const daTabela = tipo ? comNome.filter((b) => b.tipo === tipo) : []
  return [...daTabela, ...comNome.filter((b) => !daTabela.includes(b))].map((b) => b.id)
}

async function resolverCodigoModelo(
  marca: string,
  modeloNome: string,
  codigoFipe: string,
  fipeApiUrl: string,
  fipeApiToken: string,
): Promise<string | null> {
  try {
    for (const brandId of await marcasParaResolver(marca, codigoFipe, fipeApiUrl, fipeApiToken)) {
      const res = await fetch(`${fipeApiUrl}/brands/${brandId}/models`, { headers: { Authorization: `Bearer ${fipeApiToken}` } })
      if (!res.ok) continue
      const body = await res.json()
      const lista = Array.isArray(body?.data) ? body.data : []
      const match = lista.find((m: any) => typeof m?.name === 'string' && m.name.trim() === modeloNome.trim())
      if (match?.fipe_code) return String(match.fipe_code)
    }
    return null
  } catch {
    return null
  }
}

// Preenche codigoModelo do escolhido quando faltar (candidato veio do
// universo da fipe-api, nao da wdapi) - sem isso, price-history e seguro
// ficam sem series pra ele. Fail-open: erro/nao-achado deixa null, quem
// consome (valor-custo.ts) ja trata price-history/seguro ausentes.
export async function comCodigoModelo(
  candidato: FipeCandidato,
  marca: string,
  fipeApiUrl: string,
  fipeApiToken: string,
): Promise<FipeCandidato> {
  if (candidato.codigoModelo) return candidato
  const codigoModelo = await resolverCodigoModelo(marca, candidato.modelo, candidato.codigo_fipe, fipeApiUrl, fipeApiToken)
  return { ...candidato, codigoModelo }
}

function unirUniverso(a: FipeCandidato[], b: FipeCandidato[]): FipeCandidato[] {
  const porCodigo = new Map<string, FipeCandidato>()
  // wdapi primeiro: se a fipe-api tiver o mesmo codigo, ela sobrescreve
  // (valor/mes_referencia mais fresco).
  for (const item of a) porCodigo.set(item.codigo_fipe, item)
  for (const item of b) porCodigo.set(item.codigo_fipe, { ...porCodigo.get(item.codigo_fipe), ...item })
  return [...porCodigo.values()]
}

function melhorScoreWdapi(wdapi: any, tabela: TabelaFipe = 'carros', nome: string | null = null, descricao: string | null = null): FipeCandidato | null {
  const daTabela = Array.isArray(wdapi?.fipe?.dados)
    ? wdapi.fipe.dados.filter((d: any) => candidatoDaTabela(d?.codigo_fipe, d?.texto_modelo, tabela, nome))
    : null
  const dados = daTabela && descricao ? filtrarPeloNomeDoVeiculo(daTabela, descricao, (d: any) => String(d?.texto_modelo || '')) : daTabela
  if (!Array.isArray(dados) || !dados.length) return null
  const melhor = dados.reduce((best: any, item: any) => ((item?.score || 0) > (best?.score || 0) ? item : best), dados[0])
  if (!melhor?.codigo_fipe) return null
  return {
    codigo_fipe: String(melhor.codigo_fipe),
    modelo: String(melhor.texto_modelo || ''),
    valor: parseValorReais(melhor.texto_valor),
    texto_valor: melhor.texto_valor ?? null,
    combustivel: melhor.combustivel ?? null,
    mes_referencia: melhor.mes_referencia ?? null,
    // Ja vem da fonte: sem ele, o escolhido pelo atalho (score alto) caia na
    // resolucao por nome e podia ficar sem historico/seguro.
    codigoModelo: melhor.codigo_modelo ? String(melhor.codigo_modelo) : null,
  }
}

/**
 * Melhor candidato da fonte livre QUANDO da pra confiar nele sozinho: score
 * alto e nome do modelo casando com o registro. Os dois juntos importam: score
 * alto com nome que nao bate ja apontou carro errado, e nome batendo com score
 * baixo e coincidencia de familia.
 */
const SCORE_CONFIAVEL = 85


// ---------------------------------------------------------------------------
// Funil deterministico
// ---------------------------------------------------------------------------

// Faixas de cilindrada (cc) -> litragem nominal, como aparece no nome FIPE
// ("1.0", "1.3", "1.5"...). Faixas com folga pra cobrir variacao entre
// fabricante/ano do mesmo motor nominal.
const FAIXAS_CILINDRADA: { min: number; max: number; label: string }[] = [
  { min: 0, max: 1050, label: '1.0' },
  { min: 1051, max: 1250, label: '1.2' },
  { min: 1251, max: 1350, label: '1.3' },
  { min: 1351, max: 1430, label: '1.4' },
  { min: 1431, max: 1520, label: '1.5' },
  { min: 1521, max: 1620, label: '1.6' },
  { min: 1621, max: 1850, label: '1.8' },
  { min: 1851, max: 2050, label: '2.0' },
  { min: 2051, max: 2450, label: '2.4' },
  { min: 2451, max: 3200, label: '3.0' },
]

// Motores reais nao respeitam fronteira exata (1.4 costuma vir 1368-1398cc,
// 1.5 costuma vir 1451-1499cc, mas varia por fabricante/ano). Perto da
// fronteira entre duas faixas, devolve AS DUAS - na duvida entre rotulos
// vizinhos, o funil nao elimina nenhum (melhor sobrar candidato de menos pra
// decidir por nome/Haiku do que eliminar o certo por engano).
const TOLERANCIA_FRONTEIRA_CC = 20

function litragensDaCilindrada(cilindrada: unknown): string[] {
  const cc = Number(cilindrada)
  if (!Number.isFinite(cc) || cc <= 0) return []
  const idx = FAIXAS_CILINDRADA.findIndex((f) => cc >= f.min && cc <= f.max)
  if (idx === -1) return []
  const labels = new Set([FAIXAS_CILINDRADA[idx].label])
  if (idx + 1 < FAIXAS_CILINDRADA.length && FAIXAS_CILINDRADA[idx].max - cc <= TOLERANCIA_FRONTEIRA_CC) {
    labels.add(FAIXAS_CILINDRADA[idx + 1].label)
  }
  if (idx - 1 >= 0 && cc - FAIXAS_CILINDRADA[idx].min <= TOLERANCIA_FRONTEIRA_CC) {
    labels.add(FAIXAS_CILINDRADA[idx - 1].label)
  }
  return [...labels]
}

/**
 * Litragem pelo NOME do cadastro ("I/HYUNDAI TUCSON GL 20L" -> 2.0): "20L"
 * (2 digitos + L) vira "2.0" e "2.0" solto vale como esta. "16V" (valvulas) e
 * "V6" nao sao litragem. So 1.0 a 6.0. Caso ELF2808 (27/out/2026): cilindrada
 * veio 0 e o 2.7 sobrou na lista de um Tucson 20L.
 */
export function litragensDoNome(descricao: unknown): string[] {
  const texto = String(descricao ?? '').toUpperCase()
  const labels = new Set<string>()
  for (const m of texto.matchAll(/(?<![A-Z0-9.])(\d)(\d)L(?![A-Z0-9])/g)) labels.add(`${m[1]}.${m[2]}`)
  for (const m of texto.matchAll(/(?<![\d.])(\d)\.(\d)(?![\d.])/g)) labels.add(`${m[1]}.${m[2]}`)
  return [...labels].filter((l) => Number(l) >= 1 && Number(l) <= 6)
}

/**
 * Cilindrada valida manda; o nome entra como fallback (cilindrada 0/vazia) ou
 * como confirmacao (perto da fronteira a cilindrada da 2 rotulos e o nome diz qual).
 */
function litragemDosFatos(cilindrada: unknown, descricao: unknown): string[] {
  const pelaCc = litragensDaCilindrada(cilindrada)
  const peloNome = litragensDoNome(descricao)
  if (!pelaCc.length) return peloNome.length === 1 ? peloNome : []
  const concordam = pelaCc.filter((l) => peloNome.includes(l))
  return concordam.length ? concordam : pelaCc
}

function litragemDoCandidato(modelo: string): string | null {
  const m = String(modelo).match(/(?<![\d.])(\d\.\d)(?![\d.])/)
  return m ? m[1] : null
}

function cvDoCandidato(modelo: string): number | null {
  const m = String(modelo).match(/\b(\d{2,4})\s?cv\b/i)
  return m ? Number(m[1]) : null
}

const TOLERANCIA_POTENCIA = 0.15

/**
 * Criterio fraco: com potencia conhecida e candidatos de litragens diferentes
 * ainda na lista, sai quem tem "NNNcv" no nome mais de 15% longe dela. Quem
 * nao traz cv fica. Fail-safe: se ninguem sobrar, mantem a lista.
 */
function filtrarPelaPotencia(restantes: FipeCandidato[], potencia: number | null): FipeCandidato[] {
  if (!potencia || restantes.length < 2) return restantes
  const litragens = new Set(restantes.map((c) => litragemDoCandidato(c.modelo)).filter(Boolean))
  if (litragens.size < 2) return restantes
  const porPotencia = restantes.filter((c) => {
    const cv = cvDoCandidato(c.modelo)
    return cv == null || Math.abs(cv - potencia) / potencia <= TOLERANCIA_POTENCIA
  })
  return porPotencia.length ? porPotencia : restantes
}

type Carroceria = 'hatch' | 'sedan' | 'sw' | null

function carroceriaDaDescricao(descricaoMarcaModelo: unknown): Carroceria {
  const texto = String(descricaoMarcaModelo || '').toUpperCase()
  if (/\bSW\b|\bPERUA\b/.test(texto)) return 'sw'
  if (/\bSED\b|\bSEDAN\b/.test(texto)) return 'sedan'
  if (/\bHB\b|\bHATCH\b/.test(texto)) return 'hatch'
  return null
}

type Transmissao = 'manual' | 'automatico' | null

// Cambio do nome do cadastro (camada 1): dicionario por marca em
// shared/cambio-nome.ts ("1.4MT", "10TAT", Hyundai "1.6M", AT6, CVT, DCT...).
function transmissaoDaDescricao(descricaoMarcaModelo: unknown): Transmissao {
  return cambioDoNome(String(descricaoMarcaModelo || ''))
}

/**
 * Versao manual da FIPE. A FIPE escreve "Mec." em parte das versoes manuais e,
 * em muitas, so OMITE o cambio: "PRISMA Sed. LT 1.4 8V FlexPower 4p" e a manual
 * e "... 4p Aut." a automatica (caso BCK2C28, 21/out/2026). Entao manual = tem
 * "Mec." OU nao tem marca de automatico. No cadastro: MT = manual, AT = automatico
 * (soltos ou colados ao motor: "1.4MT", "1.0AT", "16V AT6", "10TAT"; shared/cambio-nome.ts).
 */
export function candidatoEManual(modelo: string): boolean {
  return versaoFipeManual(modelo) || !versaoFipeAutomatica(modelo)
}

/** Aut. e os automatizados que a FIPE nomeia pelo sistema (Dualogic, I-Motion...). */
export function candidatoEAutomatico(modelo: string): boolean {
  return versaoFipeAutomatica(modelo)
}

// SENATRAN codigo de combustivel (RENAVAM) -> so os casos CLAROS e de valor
// FIPE bem diferente: diesel e eletrico. Flex/gasolina/alcool ficam null (a FIPE
// nao separa flex de forma consistente; filtrar por eles estreitaria errado).
function combustivelDoCodigo(codigo: unknown): 'diesel' | 'eletrico' | null {
  // O registro manda com zero a esquerda ("03"); compara o numero.
  const c = String(parseInt(String(codigo ?? '').trim(), 10))
  if (c === '3' || c === '11') return 'diesel' // Diesel / Diesel+GNV
  if (c === '6' || c === '7') return 'eletrico' // Eletrico (fonte interna/externa)
  return null
}

/**
 * Flex x so gasolina (caso QGH1J91, "I/M.BENZ GLA200FF" flex: a lista trouxe
 * tambem o GLA 200 Vis. Black Ed., so gasolina). 16/17 = alcool/gasolina(/GNV);
 * 2 = so gasolina. "FF" no nome da Mercedes e Flex Fuel, nao versao.
 */
function baseDoCodigo(codigo: unknown): 'flex' | 'gasolina' | null {
  const n = parseInt(String(codigo ?? '').trim(), 10)
  if (n === 16 || n === 17) return 'flex'
  if (n === 2) return 'gasolina'
  return null
}

/**
 * Cadastro so a combustao: alcool (1), gasolina (2), diesel (3), alcool e
 * gasolina (16) e com GNV (17). Hibrido sai com codigo proprio (18 em diante:
 * gasolina e eletrico), entao estes nunca sao plug-in.
 */
function soCombustao(codigo: unknown): boolean {
  const n = parseInt(String(codigo ?? '').trim(), 10)
  return n === 1 || n === 2 || n === 3 || n === 16 || n === 17
}

export function candidatoEFlex(c: Pick<FipeCandidato, 'modelo' | 'combustivel'>): boolean {
  return /\bflex|flexpower|totalflex|t\.\s?flex|\bFF\b/i.test(String(c.modelo || '')) || /flex|[aá]lcool/i.test(String(c.combustivel || ''))
}

function candidatoEDiesel(c: FipeCandidato): boolean {
  return /diesel/i.test(`${c.combustivel ?? ''} ${c.modelo ?? ''}`)
}

// Hibrido (HEV/PHEV/"(Hibrido)") nao e eletrico (THX8888, 22/out/2026).
function candidatoEEletrico(c: FipeCandidato): boolean {
  return ehEletricoPuro(c.combustivel, c.modelo)
}

function candidatoESedan(modelo: string): boolean {
  return /\bSED\b|\bSEDAN\b/i.test(modelo)
}

function candidatoESw(modelo: string): boolean {
  return /\bSW\b|\bPERUA\b/i.test(modelo)
}

function candidatoTemLitragem(modelo: string, labels: string[]): boolean {
  return labels.some((label) => modelo.includes(label))
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Palavras que aparecem no campo VERSAO mas NAO distinguem versao nenhuma:
// sao equipamento, cambio, combustivel ou adjetivo comercial, e o nome do
// modelo na FIPE quase nunca as repete.
//
// Isto virou bug de produto (placa FZK5F28): VERSAO chegou como "ABS", o funil
// filtrou o universo por "ABS" no nome, e o PCX 150/DLX correto, que na FIPE
// nao tem "ABS" no nome, foi eliminado. Sobraram tres motos grandes com "ABS"
// no nome, e a scooter 150 virou uma CB 1000R de R$58 mil no relatorio.
const VERSAO_GENERICA = new Set([
  'ABS', 'CBS', 'FLEX', 'DLX', 'DELUXE', 'CVT', 'AT', 'MT', 'AUT', 'MEC',
  '4X4', '4X2', 'AWD', '4WD', 'TURBO', 'GNV', 'HIB', 'HYBRID', 'ELET',
  'ELETRICO', 'LIMITED', 'PLUS', 'SPORT', 'STD', 'BASE', 'PREMIUM', 'TOP',
  'FULL', 'ADV', 'PRO', 'MAX', 'GL', 'GLS', 'STANDARD', 'ESPECIAL',
])

/** Versao que serve pra filtrar: existe, e curta, e nao e palavra generica. */
function versaoDiscriminante(bruta: unknown): string | null {
  const v = String(bruta ?? '').trim()
  if (!v || v.length > 12) return null
  if (VERSAO_GENERICA.has(v.toUpperCase())) return null
  return v
}

function candidatoTemVersao(modelo: string, versao: string): boolean {
  const v = versao.trim()
  if (!v) return true
  const re = new RegExp(`\\b${escapeRegex(v)}\\b`, 'i')
  return re.test(modelo)
}

interface Fatos {
  litragem: string[]
  /** Potencia do registro (cv), criterio fraco entre litragens diferentes. */
  potencia: number | null
  carroceria: Carroceria
  versao: string | null
  transmissao: Transmissao
  /** Diesel/eletrico do registro: desempata versoes de combustivel bem diferente. */
  combustivel: 'diesel' | 'eletrico' | null
  /** Flex ou so gasolina no registro: separa versoes flex das so gasolina. */
  base: 'flex' | 'gasolina' | null
  /** Cadastro so a combustao (nem o nome nem o combustivel dizem eletrico): tira o plug-in. */
  semParteEletrica: boolean
  /** Duas rodas: o funil de carro nao vale, e cilindrada nao vira litragem. */
  moto: boolean
  /** Nome e cilindrada do modelo, pra casar moto por texto ("PCX", "150"). */
  tokensModelo: string[]
  /** Cabine da picape: simples e dupla sao veiculos de preco bem diferente. */
  cabine: 'simples' | 'dupla' | null
  /** Caminhao/onibus: funil proprio (modelo numerico e tracao). */
  caminhao: boolean
  /** Tracao do caminhao na descricao ("6X2"), quando houver. */
  tracao: string | null
  /** Nome do registro, pra versao/motorizacao que ja vem nele (XEI18VVT). */
  descricao: string
}

function tracaoDaDescricao(descricao: unknown): string | null {
  const m = String(descricao ?? '').toUpperCase().match(/\b(\d{1,2})X(\d)\b/)
  return m ? `${m[1]}X${m[2]}` : null
}

/**
 * Caminhao: o modelo e um numero ("24.280" no registro, "24-280" na FIPE) e a
 * tracao (6x2, 8x2) separa versoes de preco bem diferente. O funil de carro
 * (litragem, carroceria, cambio) nao serve aqui.
 */
function filtrarCaminhao(universo: FipeCandidato[], fatos: Fatos): FipeCandidato[] {
  let restantes = universo
  // Nome do modelo antes de tudo: o composto ("L2638") primeiro, o numero
  // ("2638") se o composto nao casar com ninguem.
  for (const nome of nomesDoModelo(fatos.tokensModelo.map(soAlnum))) {
    const porModelo = restantes.filter((c) => nomeCasa(c.modelo, nome))
    if (porModelo.length) { restantes = porModelo; break }
  }
  if (fatos.tracao) {
    const re = new RegExp(`\\b${fatos.tracao}\\b`, 'i')
    const porTracao = restantes.filter((c) => re.test(c.modelo))
    if (porTracao.length) restantes = porTracao
  }
  if (fatos.combustivel === 'diesel') {
    const porDiesel = restantes.filter(candidatoEDiesel)
    if (porDiesel.length) restantes = porDiesel
  }
  return restantes
}

function cabineDaDescricao(descricao: unknown): 'simples' | 'dupla' | null {
  const d = String(descricao ?? '').toUpperCase()
  if (/\bCD\b|CABINE DUPLA/.test(d)) return 'dupla'
  if (/\bCS\b|CABINE SIMPLES/.test(d)) return 'simples'
  return null
}

// Tokens uteis do nome do modelo, pra casar moto por nome em vez de cilindrada:
// "HONDA/PCX 150 DLX ABS" vira ["PCX", "150"]. Marca, generico e numero solto
// de 4 digitos ficam de fora.
/**
 * Desempate pelas palavras do cadastro (05/nov/2026, sem o atalho da wdapi).
 * Entre candidatos que sobraram do funil, olha so as palavras que NAO sao comuns
 * a todos ("DLX" x "SPORT" em "PCX 150/DLX" x "PCX 150 SPORT"). Fica o candidato
 * cujas palavras proprias aparecem TODAS no nome do cadastro, com pelo menos
 * uma; se sobrar exatamente um, ele e a resposta. Nome colado ou sem a palavra
 * nao decide nada (segue para o juiz).
 */
export function desempatePorPalavras(cands: FipeCandidato[], descricao: unknown): FipeCandidato | null {
  if (cands.length < 2) return null
  const bruto = String(descricao ?? '').toUpperCase()
  const doCadastro = new Set((bruto.includes('/') ? bruto.slice(bruto.indexOf('/') + 1) : bruto).split(/[^A-Z0-9]+/).filter(Boolean))
  if (!doCadastro.size) return null
  const tok = (m: string) => new Set(String(m || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean))
  const sets = cands.map((c) => tok(c.modelo))
  const comuns = new Set([...sets[0]].filter((t) => sets.every((st) => st.has(t))))
  const passamCom = (temNoCadastro: (t: string) => boolean) => cands.filter((_, i) => {
    const proprias = [...sets[i]].filter((t) => !comuns.has(t))
    return proprias.length > 0 && proprias.every(temNoCadastro)
  })
  const exatos = passamCom((t) => doCadastro.has(t))
  if (exatos.length === 1) return exatos[0]
  // Nome do cadastro cortado (04/12/2026: "XRE 300 SAHARA RAL" = Rally): palavra
  // so de letras, com 3 ou mais, que comeca a palavra propria do candidato.
  // Palavra exata ganha antes; com 2 letras nada conta (LT nao vira LTZ).
  if (exatos.length === 0) {
    const abreviadas = [...doCadastro].filter((c) => /^[A-Z]{3,}$/.test(c))
    const porPrefixo = passamCom((t) => doCadastro.has(t) || (/^[A-Z]+$/.test(t) && abreviadas.some((c) => t.startsWith(c))))
    if (porPrefixo.length === 1) {
      // Outra versao igual a esta com uma palavra a mais ("ESSENCE" x "ESSENCE
      // Dualogic") pode ser o que o resto do nome abrevia ("DL"): fica para o juiz.
      const i = cands.indexOf(porPrefixo[0])
      const proprias = [...sets[i]].filter((t) => !comuns.has(t))
      const temIrmaMaior = sets.some((st, j) => j !== i && st.size > sets[i].size && proprias.every((t) => st.has(t)))
      if (!temIrmaMaior) return porPrefixo[0]
    }
  }
  return null
}

function tokensDoModelo(descricao: unknown): string[] {
  const bruto = String(descricao ?? '').toUpperCase()
  // Importado ("I/AUDI Q5 SB", "I/BMW R1250GS"): o "I/" nao e marca, e sem
  // segunda barra a marca e a primeira palavra. Antes a marca virava o nome do
  // modelo ("AUDI"): duvida so de acabamento de importado nunca virava versao
  // estimada, e moto importada nao era filtrada pelo nome (03/12/2026).
  const importado = /^I\s*\//.test(bruto)
  const semI = bruto.replace(/^I\s*\//, '')
  const semMarca = semI.includes('/') ? semI.slice(semI.indexOf('/') + 1)
    : importado ? semI.split(/\s+/).slice(1).join(' ')
      : semI
  const partes = semMarca.split(/[^A-Z0-9.]+/).filter(Boolean)
  // Marca abreviada que repete parte do nome no modelo ("RE/ROYAL HUNTER 350"):
  // a palavra da marca nao e o nome do modelo.
  const marcaCheia = semI.includes('/') ? ALIAS_MARCA_MOTO[semI.slice(0, semI.indexOf('/')).trim()] : undefined
  if (marcaCheia) {
    const palavras = new Set(marcaCheia.split(/\s+/))
    while (partes.length > 1 && palavras.has(partes[0])) partes.shift()
  }
  return partes
    // Letra solta so fica quando vem antes de numero ("L 2638", "F 4000"): e prefixo do nome.
    .filter((t, i) => (t.length >= 2 || (/^[A-Z]$/.test(t) && /^\d{3,5}$/.test(partes[i + 1] || ''))) && !VERSAO_GENERICA.has(t))
    .slice(0, 4)
}

/** Mantem os candidatos que casam com o PRIMEIRO token do modelo (o nome). */
function filtrarPorTokensDoModelo(universo: FipeCandidato[], tokens: string[]): FipeCandidato[] {
  if (!tokens.length) return universo
  const nome = tokens[0]
  // Nome colado no cadastro ("R1250GS") x separado na FIPE ("R 1250 GS
  // Sport"): casa pelo comeco do nome so com letras e numeros. So nome misto
  // (letra + numero) e de 4+ caracteres, pra "R" nao casar com tudo.
  const colado = /[A-Z]/i.test(nome) && /\d/.test(nome) && soAlnum(nome).length >= 4 ? soAlnum(nome) : null
  // Palavra inteira: "GOL" nao casa com "Golf" nem "SUPER" com "Supernova"
  // (01/12/2026). Numero colado depois do nome continua valendo ("CB300R").
  const comNome = universo.filter((c) => new RegExp(`\\b${escapeRegex(nome)}(?![A-Za-zÀ-ÿ])`, 'i').test(c.modelo) || nomeCasa(c.modelo, nome)
    || (!!colado && soAlnum(c.modelo).startsWith(colado)))
  if (!comNome.length) return []
  if (tokens.length < 2) return comNome
  // Com o segundo token (normalmente a cilindrada, "150") da pra separar
  // PCX 150 de PCX 160 sem depender do funil de carro.
  const comSegundo = comNome.filter((c) => c.modelo.toUpperCase().includes(tokens[1]))
  return comSegundo.length ? comSegundo : comNome
}

// Moto pela fonte livre (segmento/tipo) ou pelo registro (especie/tipo). A
// cilindrada sozinha NAO decide: 149cc e moto, mas 1000cc tambem pode ser.
function ehMoto(senatran: FipeMelhorCandidatoInput['senatran'], wdapi: any): boolean {
  const sinais = [
    wdapi?.segmento, wdapi?.sub_segmento, wdapi?.extra?.tipo_veiculo,
    wdapi?.extra?.especie, wdapi?.extra?.segmento,
    senatran?.descricaoTipoVeiculo, senatran?.descricaoEspecie,
  ]
  return sinais.some((v) => /MOTO|SCOOTER|CICLOMOTOR|TRICICLO/i.test(String(v ?? '')))
}

function extrairFatos(senatran: FipeMelhorCandidatoInput['senatran'], wdapi: any, tabela: TabelaFipe = 'carros'): Fatos {
  const litragem = litragemDosFatos(senatran?.cilindrada, senatran?.descricaoMarcaModelo)
  const potenciaBruta = Number(senatran?.potencia)
  const potencia = Number.isFinite(potenciaBruta) && potenciaBruta > 0 ? potenciaBruta : null
  const carroceria = carroceriaDaDescricao(senatran?.descricaoMarcaModelo)
  // Cambio: primeiro o do registro (MT/AT na descricao); se nao houver, o hint
  // externo (Camada 2, texto do recall). O registro sempre tem prioridade.
  const transmissao =
    transmissaoDaDescricao(senatran?.descricaoMarcaModelo) ?? (senatran?.transmissaoHint ?? null)
  // Versao generica (ABS, FLEX, DLX...) nao filtra: ver VERSAO_GENERICA.
  const versao = versaoDiscriminante(wdapi?.VERSAO)
  return {
    litragem, potencia, carroceria, versao, transmissao,
    // Sem codigo de combustivel, o sufixo Mercedes diz: CDI = diesel, FF = flex.
    combustivel: combustivelDoCodigo(senatran?.codigoCombustivel)
      ?? (fatosMercedes(senatran?.descricaoMarcaModelo)?.diesel || fatosPicapeGM(senatran?.descricaoMarcaModelo)?.diesel
        || fatosToyota(senatran?.descricaoMarcaModelo)?.combustivel === 'diesel' ? 'diesel' : null),
    base: baseDoCodigo(senatran?.codigoCombustivel) ?? (fatosMercedes(senatran?.descricaoMarcaModelo)?.flex ? 'flex' : null),
    semParteEletrica: soCombustao(senatran?.codigoCombustivel)
      && !ehPlugin(senatran?.descricaoMarcaModelo) && !ehHibrido(senatran?.descricaoMarcaModelo),
    moto: tabela === 'motos',
    tokensModelo: tokensDoModelo(senatran?.descricaoMarcaModelo || wdapi?.MODELO),
    cabine: cabineDaDescricao(senatran?.descricaoMarcaModelo) ?? fatosPicapeGM(senatran?.descricaoMarcaModelo)?.cabine
      ?? fatosToyota(senatran?.descricaoMarcaModelo)?.cabine ?? null,
    caminhao: tabela === 'caminhoes',
    tracao: tracaoDaDescricao(senatran?.descricaoMarcaModelo) ?? fatosPicapeGM(senatran?.descricaoMarcaModelo)?.tracao
      ?? fatosToyota(senatran?.descricaoMarcaModelo)?.tracao ?? null,
    descricao: String(senatran?.descricaoMarcaModelo || ''),
  }
}

// ---------------------------------------------------------------------------
// Adventure / GSA (Cesar, 01/nov/2026). "BMW/R1250GS" sem ADV no cadastro nao
// e uma GS Adventure: as versoes Adventure (e GSA, a sigla da GS Adventure)
// saem da lista. Cadastro com ADV, ADVENTURE ou GSA: nada sai. Se o filtro
// zerar a lista, volta a lista de antes.
// ---------------------------------------------------------------------------
const RE_ADVENTURE_CANDIDATO = /\bADVENTURE\b|\bADV\b|\bGSA\b/i

export function filtrarAdventure<T extends { modelo: string }>(candidatos: T[], descricao: unknown): T[] {
  const d = String(descricao ?? '').toUpperCase()
  const semMarca = d.includes('/') ? d.slice(d.indexOf('/') + 1) : d
  if (/ADV|GSA/.test(semMarca.replace(/[^A-Z0-9]/g, ''))) return candidatos
  const sem = candidatos.filter((c) => !RE_ADVENTURE_CANDIDATO.test(String(c.modelo || '')))
  return sem.length ? sem : candidatos
}

// ---------------------------------------------------------------------------
// Versao estimada (Cesar, 01/nov/2026). Duvida entre versoes da MESMA familia
// (mesmo modelo e motorizacao, so o acabamento muda) nao deixa o relatorio sem
// valor: mostra a faixa e usa a versao do meio (mediana por valor) como
// estimativa. Familias diferentes (scooter 150 x moto grande) seguem sem valor.
// Conservador: todos com o nome do modelo, mesma litragem, mesma carroceria,
// mesmo cambio no nome, todos com valor e diferenca de ate 25% entre os
// extremos.
// ---------------------------------------------------------------------------
export const FAMILIA_SPREAD_MAX = 0.25

// Hibrido no nome FIPE, inclusive abreviado: "(Hib.)", "(Híb)", "S-Tro./Hib.".
function candidatoEHibrido(modelo: string): boolean {
  return ehHibrido(modelo) || ehPlugin(modelo) || /\bH[IÍ]B\b/i.test(modelo)
}
function cambioDoCandidato(modelo: string): 'a' | 'm' | '?' {
  return candidatoEAutomatico(modelo) ? 'a' : candidatoEManual(modelo) ? 'm' : '?'
}
function carroceriaDoCandidato(modelo: string): string {
  return candidatoESedan(modelo) ? 'sedan' : candidatoESw(modelo) ? 'sw' : 'outra'
}

export function mesmaFamiliaFipe(candidatos: Pick<FipeCandidato, 'modelo' | 'valor'>[], nomeModelo: string | null | undefined): boolean {
  if (candidatos.length < 2) return false
  const nome = soAlnum(String(nomeModelo || ''))
  if (nome.length < 2) return false
  if (!candidatos.every((c) => soAlnum(c.modelo).includes(nome) || nomeCasa(c.modelo, nome))) return false
  const um = <T>(f: (m: string) => T) => new Set(candidatos.map((c) => f(String(c.modelo)))).size === 1
  // Hibrido e a combustao na mesma lista nao sao a mesma familia: um Fusion
  // GTDI nao pode ter a estimativa do Fusion Hybrid (03/12/2026).
  if (!um(litragemDoCandidato) || !um(carroceriaDoCandidato) || !um(cambioDoCandidato) || !um(candidatoEHibrido)) return false
  const valores = candidatos.map((c) => Number(c.valor))
  if (!valores.every((v) => Number.isFinite(v) && v > 0)) return false
  return Math.max(...valores) / Math.min(...valores) - 1 <= FAMILIA_SPREAD_MAX
}

/**
 * Versao do meio (por valor) quando a duvida e so de acabamento. Numero par:
 * a de baixo das duas do meio (estimativa conservadora). null = familias
 * diferentes, sem estimativa.
 */
export function versaoEstimadaFipe<T extends Pick<FipeCandidato, 'modelo' | 'valor'>>(
  candidatos: T[],
  nomeModelo: string | null | undefined,
): { candidato: T; min: number; max: number } | null {
  if (!mesmaFamiliaFipe(candidatos, nomeModelo)) return null
  const ordem = [...candidatos].sort((a, b) => Number(a.valor) - Number(b.valor))
  return { candidato: ordem[Math.floor((ordem.length - 1) / 2)], min: Number(ordem[0].valor), max: Number(ordem[ordem.length - 1].valor) }
}

function aplicarFunil(universo: FipeCandidato[], fatos: Fatos, opts: { semSigla?: boolean } = {}): FipeCandidato[] {
  // Adventure/GSA so com ADV ou GSA no cadastro (vale pra moto e carro).
  let restantes = filtrarAdventure(universo, fatos.descricao)

  // Moto nao passa pelo funil de carro. Cilindrada de moto nao vira "litragem"
  // (149cc nao e "1.4"), scooter nao tem carroceria sedan/hatch/SW e o cambio
  // da descricao nao se aplica. Rodar esse funil numa moto so servia pra
  // eliminar o candidato certo, que foi o que aconteceu com a PCX 150.
  if (fatos.moto) {
    let porModelo = filtrarPorTokensDoModelo(restantes, fatos.tokensModelo)
    // Modelo renomeado na FIPE ("XRE 300 SAHARA" no cadastro, "SAHARA 300" na
    // FIPE de 2027): outra palavra do nome que seja o modelo na FIPE, com a
    // cilindrada do nome para separar (shared/versao-fipe.ts, modeloQueCasa).
    if (!porModelo.length) {
      const outro = modeloQueCasa(restantes, fatos.descricao)
      if (outro && outro !== fatos.tokensModelo[0]) {
        porModelo = filtrarPorTokensDoModelo(restantes, [outro, ...fatos.tokensModelo.filter((t) => /^\d{2,4}$/.test(t))])
      }
    }
    return porModelo.length ? porModelo : restantes
  }

  if (fatos.caminhao) return filtrarCaminhao(restantes, fatos)

  // Modelo do nome primeiro: TRACKER nao pode terminar com ONIX (TTR6F65).
  restantes = filtrarPeloModeloDoNome(restantes, fatos.descricao)
  // Variante que e outro carro (C3 x C3 Picasso, TST1A23).
  restantes = filtrarPelaVariante(restantes, fatos.descricao)

  if (fatos.litragem.length) {
    const porLitragem = restantes.filter((c) => candidatoTemLitragem(c.modelo, fatos.litragem))
    if (porLitragem.length) restantes = porLitragem
  }
  restantes = filtrarPelaPotencia(restantes, fatos.potencia)

  // Versao e motorizacao do NOME do registro (shared/versao-fipe.ts): "COROLLA
  // XEI18VVT" nao pode sobrar com um SE-G na lista. Fail-safe por filtro.
  restantes = filtrarPelaVersaoDoNome(restantes, fatos.descricao, opts)

  // Combustivel: so diesel e eletrico (valor FIPE bem diferente do a gasolina).
  // Fail-safe: se nenhum candidato bate, mantem todos (nao inventa exclusao).
  if (fatos.combustivel) {
    const porCombustivel = restantes.filter((c) =>
      fatos.combustivel === 'diesel' ? candidatoEDiesel(c) : candidatoEEletrico(c),
    )
    if (porCombustivel.length) restantes = porCombustivel
  }
  // Flex no registro: fora as versoes so gasolina (e vice-versa), se sobrar alguem.
  if (fatos.base) {
    // Gasolina: so versao que nao e flex NEM diesel/eletrico (gasolina nunca vira diesel).
    const porBase = restantes.filter((c) => (fatos.base === 'flex'
      ? candidatoEFlex(c)
      : !candidatoEFlex(c) && !candidatoEDiesel(c) && !candidatoEEletrico(c)))
    if (porBase.length) restantes = porBase
  }

  // Cadastro so a combustao nao e hibrido plug-in: sai a versao TFSIe, PHEV ou
  // Plug-in. Caso do Q5 SB a gasolina (03/12/2026), que ficava com os Q5 SB
  // TFSIe na lista. Hibrido sem plug-in no nome fica (a FIPE marca "(Hib.)"
  // tambem hibrido leve, que o cadastro traz como gasolina). Fail-safe.
  if (fatos.semParteEletrica) {
    const semPlugin = restantes.filter((c) => !ehPlugin(c.modelo))
    if (semPlugin.length) restantes = semPlugin
  }

  if (fatos.carroceria) {
    const porCarroceria = restantes.filter((c) => {
      if (fatos.carroceria === 'sedan') return candidatoESedan(c.modelo)
      if (fatos.carroceria === 'sw') return candidatoESw(c.modelo)
      // hatch: nem sedan, nem SW
      return !candidatoESedan(c.modelo) && !candidatoESw(c.modelo)
    })
    if (porCarroceria.length) restantes = porCarroceria
  }

  // Cabine da picape: CS (simples) e CD (dupla) sao carros diferentes com
  // precos bem diferentes. Caso real (GMF8I88): "SAVEIRO CS RB MF" tinha entre
  // os candidatos a Saveiro Extreme CD, R$25 mil mais cara que a Robust certa.
  if (fatos.cabine) {
    const porCabine = restantes.filter((c) => {
      const temCd = /\bCD\b|CABINE DUPLA/i.test(c.modelo)
      const temCs = /\bCS\b|CABINE SIMPLES/i.test(c.modelo)
      return fatos.cabine === 'simples' ? !temCd : !temCs
    })
    if (porCabine.length) restantes = porCabine
  }

  if (fatos.versao) {
    const porVersao = restantes.filter((c) => candidatoTemVersao(c.modelo, fatos.versao!))
    if (porVersao.length) restantes = porVersao
  }

  // Sigla de versao do nome que nenhum candidato tem (SRX com so SR/SRV na
  // lista): o cambio nao decide, senao escolheria a versao errada.
  if (fatos.transmissao && (opts.semSigla || !faltaVersaoDoNome(restantes, fatos.descricao))) {
    // Manual: primeiro quem diz "Mec."; sem nenhum, quem nao e automatico
    // (a FIPE omite o cambio na manual). Automatico: "Aut." e os automatizados.
    const explicitoMec = fatos.transmissao === 'manual' ? restantes.filter((c) => versaoFipeManual(c.modelo)) : []
    const porTransmissao = explicitoMec.length ? explicitoMec : restantes.filter((c) =>
      fatos.transmissao === 'manual' ? candidatoEManual(c.modelo) : candidatoEAutomatico(c.modelo),
    )
    if (porTransmissao.length) restantes = porTransmissao
  }

  return restantes
}

// ---------------------------------------------------------------------------
// Juiz Haiku (so quando sobra >1 candidato)
// ---------------------------------------------------------------------------

interface HaikuVeredito {
  /** null = o juiz disse que nenhum candidato serve (resposta valida, vira duvida com lista). */
  codigo_fipe: string | null
  confianca: 'alta' | 'media' | 'baixa'
  justificativa: string
}

/** Valor do enum que o juiz usa quando nenhum candidato serve. */
export const HAIKU_NENHUM = 'nenhum'
// O 5.5 escreve justificativa longa e cerca o JSON de ```json: com 300 tokens a
// resposta era cortada no meio (FAG9103, 11/out: "JSON invalido" 3x). Com
// structured outputs o formato e garantido; 600 da folga pra justificativa.

/** Schema do structured output: codigo so dentre os candidatos (ou "nenhum"). */
export function schemaVeredito(codigos: string[]) {
  return {
    type: 'object',
    properties: {
      codigo_fipe: { type: 'string', enum: [...codigos, HAIKU_NENHUM] },
      confianca: { type: 'string', enum: ['alta', 'media', 'baixa'] },
      justificativa: { type: 'string' },
    },
    required: ['codigo_fipe', 'confianca', 'justificativa'],
    additionalProperties: false,
  }
}

/** Trecho saneado do texto cru pro log (sem placa, chassi ou numero longo). */
export function trechoSaneado(texto: string, max = 200): string {
  return String(texto || '')
    .replace(/\b[A-HJ-NPR-Z0-9]{17}\b/gi, (m) => (/\d/.test(m) && /[A-Z]/i.test(m) ? '<chassi>' : m))
    .replace(/\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b/gi, '<placa>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

/**
 * Le o veredito. Tolerante: cerca de ```json, texto em volta, mais de um
 * objeto (fica o 1o) e JSON cortado no meio (codigo e confianca vem antes da
 * justificativa, entao sao lidos mesmo sem o fecho). "nenhum"/null/"" no
 * codigo = nenhum candidato serve: veredito valido com codigo null.
 */
export function parseVereditoHaiku(texto: string): HaikuVeredito | null {
  const t = String(texto || '').replace(/```(?:json)?/gi, '')
  let obj: any = null
  const ini = t.indexOf('{')
  if (ini >= 0) {
    let prof = 0, emStr = false, esc = false
    for (let i = ini; i < t.length; i++) {
      const ch = t[i]
      if (emStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') emStr = false; continue }
      if (ch === '"') emStr = true
      else if (ch === '{') prof++
      else if (ch === '}' && --prof === 0) { try { obj = JSON.parse(t.slice(ini, i + 1)) } catch { obj = null } break }
    }
  }
  if (!obj) {
    // Cortado (max_tokens): pega os campos que ja vieram.
    const cod = t.match(/"codigo_fipe"\s*:\s*(null|"([^"]*)")/)
    const conf = t.match(/"confianca"\s*:\s*"(alta|media|baixa)"/)
    if (!cod || !conf) return null
    const just = t.match(/"justificativa"\s*:\s*"((?:[^"\\]|\\.)*)/)
    obj = { codigo_fipe: cod[1] === 'null' ? null : cod[2], confianca: conf[1], justificativa: just ? just[1] : '' }
  }
  if (!obj || !['alta', 'media', 'baixa'].includes(obj.confianca)) return null
  const cod = obj.codigo_fipe == null ? '' : String(obj.codigo_fipe).trim()
  const nenhum = !cod || /^(nenhum|none|null)$/i.test(cod)
  return {
    codigo_fipe: nenhum ? null : cod,
    confianca: nenhum ? 'baixa' : obj.confianca,
    justificativa: String(obj.justificativa || ''),
  }
}

/** Texto do primeiro bloco 'text' (o 5.5 pode mandar 'thinking' antes). */
export function textoDaResposta(body: any): string | null {
  const bloco = Array.isArray(body?.content) ? body.content.find((b: any) => b?.type === 'text') : null
  return typeof bloco?.text === 'string' ? bloco.text : null
}

/** Log [fipe-haiku] + e-mail (com anti-spam) ao Cesar. Sem placa/chassi. */
function falhaHaiku(motivo: string, detalhe: string | null, token: string | null | undefined) {
  console.warn(`[fipe-haiku] ${motivo}${detalhe ? ` ${detalhe}` : ''}`)
  void alertarFalhaHaiku({ motivo, detalhe, modelo: FIPE_JUIZ_MODEL, token: token ?? null }).catch(() => {})
}

/**
 * Fato pro juiz: a versao que a sigla do nome ja diz ("DUSTER 16 D 4X2" ->
 * Dynamique; "COROLLA XEI18VVT" -> XEi). Vazio quando o nome nao traz versao.
 */
export function versaoPeloNomeParaPrompt(descricao: string | null | undefined): string[] {
  const versoes = versaoDoNome(descricao).versoes
  if (!versoes.length) return []
  const ext = (v: string) => v.charAt(0) + v.slice(1).toLowerCase()
  return [`- versao pela sigla do nome do cadastro: ${ext(versoes[0])} (na FIPE pode vir abreviada: ${versoes.join(', ')})`]
}

async function julgarComHaiku(
  fatos: Fatos,
  senatran: FipeMelhorCandidatoInput['senatran'],
  wdapi: any,
  candidatos: FipeCandidato[],
  anthropicApiKey: string,
  pedidoToken?: string | null,
): Promise<HaikuVeredito | null> {
  const prompt = [
    'Voce e um perito em identificacao de versao de veiculo pela tabela FIPE.',
    'Dados oficiais do veiculo (SENATRAN + wdapi):',
    `- descricao SENATRAN: ${senatran?.descricaoMarcaModelo || 'desconhecida'}`,
    `- cilindrada: ${senatran?.cilindrada ?? 'desconhecida'}`,
    `- potencia: ${senatran?.potencia ?? 'desconhecida'}`,
    `- marca/modelo/submodelo/versao (wdapi): ${marcaExibicao(wdapi)} / ${wdapi?.MODELO || ''} / ${wdapi?.SUBMODELO || ''} / ${wdapi?.VERSAO || ''}`,
    `- ano modelo: ${wdapi?.anoModelo ?? senatran?.anoModelo ?? 'desconhecido'}`,
    `- combustivel (wdapi): ${wdapi?.extra?.combustivel || 'desconhecido'}`,
    ...versaoPeloNomeParaPrompt(senatran?.descricaoMarcaModelo),
    '',
    'Candidatos da tabela FIPE (ja pre-filtrados por cilindrada/carroceria/versao/cambio):',
    ...candidatos.map((c) => `- codigo_fipe=${c.codigo_fipe} | ${c.modelo} | valor=${c.valor ?? 'desconhecido'}`),
    '',
    'Escolha o candidato que melhor corresponde aos dados oficiais. Responda',
    'APENAS com um JSON no formato exato (justificativa em ate 25 palavras):',
    '{"codigo_fipe": "...", "confianca": "alta"|"media"|"baixa", "justificativa": "..."}',
    `Se NENHUM candidato corresponder ao veiculo, responda "codigo_fipe":"${HAIKU_NENHUM}".`,
    'Use "confianca":"baixa" se nao tiver certeza suficiente pra decidir entre os candidatos.',
    'A sigla de versao no nome do cadastro identifica a versao FIPE escrita por extenso.',
    LEGENDA_MERCEDES,
    LEGENDA_PICAPE_GM,
    LEGENDA_RENAULT,
    LEGENDA_TOYOTA,
    LEGENDA_GWM,
    `Siglas conhecidas: ${siglasParaPrompt()}. Ex.: "VW/NIVUS HL TSI" e o Nivus Highline.`,
    'Se a sigla do cadastro corresponde a um unico candidato, escolha esse candidato com confianca alta.',
    'IMPORTANTE: se os candidatos so se diferenciam pelo cambio (Mec./Aut./',
    'Dualogic/CVT) e NENHUM dado oficial acima indica o cambio do veiculo,',
    'isso e ambiguidade real, nao adivinhe - responda "confianca":"baixa".',
  ].join('\n')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), HAIKU_TIMEOUT_MS)
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': anthropicApiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: FIPE_JUIZ_MODEL,
        max_tokens: FIPE_JUIZ_MAX_TOKENS,
        thinking: { type: 'adaptive' },
        // Structured outputs: o JSON sai no formato do schema, sem cerca nem texto em volta.
        output_config: { effort: 'low', format: { type: 'json_schema', schema: schemaVeredito(candidatos.map((c) => c.codigo_fipe)) } },
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: controller.signal,
    })
    if (!res.ok) {
      // So status e tipo do erro (sem placa/chassi): o caso HSX1F20 caiu no
      // fallback sem deixar rastro nenhum.
      let tipo = '', msg = ''
      try { const b: any = await res.json(); tipo = String(b?.error?.type || ''); msg = String(b?.error?.message || '').slice(0, 200) } catch { /* corpo nao e json */ }
      falhaHaiku(`HTTP ${res.status}${tipo ? ` ${tipo}` : ''}`, msg || null, pedidoToken)
      return null
    }
    const body = await res.json()
    const texto = textoDaResposta(body)
    if (typeof texto !== 'string') {
      falhaHaiku('sem bloco text', `stop_reason=${body?.stop_reason ?? '?'}`, pedidoToken)
      return null
    }
    const veredito = parseVereditoHaiku(texto)
    if (!veredito) falhaHaiku('JSON invalido', `stop_reason=${body?.stop_reason ?? '?'} texto="${trechoSaneado(texto)}"`, pedidoToken)
    return veredito
  } catch (e: any) {
    if (e?.name === 'AbortError') falhaHaiku(`timeout ${HAIKU_TIMEOUT_MS} ms`, null, pedidoToken)
    else falhaHaiku('erro de rede', String(e?.message || e).slice(0, 200), pedidoToken)
    return null
  } finally {
    clearTimeout(timeout)
  }
}

// ---------------------------------------------------------------------------
// Orquestracao
// ---------------------------------------------------------------------------

// Nome da marca no "idioma" da fipe-api quando nao veio o texto_marca da
// FIPE. CHEVROLET cru casa com a marca de CAMINHOES na fipe-api; os carros
// estao em "GM - Chevrolet". Mesmo cuidado com VW e Mercedes.
const ALIAS_MARCA_FIPE: Record<string, string> = {
  GM: 'GM - Chevrolet', CHEV: 'GM - Chevrolet', CHEVROLET: 'GM - Chevrolet',
  VW: 'VW - VolksWagen', VOLKSWAGEN: 'VW - VolksWagen', VOLKS: 'VW - VolksWagen',
  'M.BENZ': 'Mercedes-Benz', MBENZ: 'Mercedes-Benz', MB: 'Mercedes-Benz', MERCEDES: 'Mercedes-Benz', 'MERCEDES-BENZ': 'Mercedes-Benz',
  KIA: 'Kia Motors', CITROEN: 'Citroën',
}
// Na tabela de caminhoes os nomes sao outros: VOLKSWAGEN (nao "VW -
// VolksWagen"), CHEVROLET, MERCEDES-BENZ.
const ALIAS_MARCA_CAMINHAO: Record<string, string> = {
  VW: 'VOLKSWAGEN', VOLKS: 'VOLKSWAGEN', VOLKSWAGEN: 'VOLKSWAGEN', 'VW - VOLKSWAGEN': 'VOLKSWAGEN',
  GM: 'CHEVROLET', CHEV: 'CHEVROLET', CHEVROLET: 'CHEVROLET', 'GM - CHEVROLET': 'CHEVROLET',
  'M.BENZ': 'MERCEDES-BENZ', MBENZ: 'MERCEDES-BENZ', MB: 'MERCEDES-BENZ', MERCEDES: 'MERCEDES-BENZ', 'MERCEDES-BENZ': 'MERCEDES-BENZ',
  IVECOFIAT: 'IVECO', 'IVECO-FIAT': 'IVECO',
}
// Marca de moto abreviada no registro ("RE/SUPER METEOR 650"). A fipe-api casa
// "RE" por aproximacao com McLaren, Renault e outras, e a moto ficava sem FIPE
// (caso real de 01/12/2026).
const ALIAS_MARCA_MOTO: Record<string, string> = {
  RE: 'ROYAL ENFIELD',
}
export function marcaParaFipeApi(marca: string | null | undefined, tabela: TabelaFipe = 'carros'): string {
  const m = String(marca || '').trim()
  if (tabela === 'caminhoes') return ALIAS_MARCA_CAMINHAO[m.toUpperCase()] || m.toUpperCase()
  // A busca por marca na fipe-api ignora caixa: HONDA serve pra moto. So nao
  // pode virar o nome da tabela de carros.
  if (tabela === 'motos') return ALIAS_MARCA_MOTO[m.toUpperCase()] || m
  return ALIAS_MARCA_FIPE[m.toUpperCase()] || m
}

/**
 * Marca do registro SENATRAN: "CHEVROLET/CELTA 1.0L LT" -> CHEVROLET,
 * "I/LAMBORGHINI HURAC SPYD" -> LAMBORGHINI (I/ = importado). Codigo de uma
 * letra ou REB (reboque) nao e marca: devolve ''.
 */
export function marcaDoRegistro(descricao: string | null | undefined): string {
  let d = String(descricao || '').trim().toUpperCase()
  if (!d) return ''
  // "I/" no comeco = veiculo IMPORTADO ("I/M.BENZ GLA200FF"): nao e marca.
  d = d.replace(/^I\s*\//, '')
  const antesDaBarra = d.includes('/') ? d.split('/')[0] : d.split(/\s+/)[0]
  const marca = antesDaBarra.trim().split(/\s+/)[0] || ''
  if (marca.length < 2 || marca === 'REB' || marca === 'SREB') return ''
  return marca
}

// ---------------------------------------------------------------------------
// Eixos (caminhao). A FIPE separa versoes do mesmo caminhao pelos eixos:
// "F-13000 2p (diesel)" x "F-13000 3-Eixos 2p (diesel)" (NEJ2882, 1984).
// O registro traz quantidadeDeEixos; aqui ele decide entre essas versoes.

/** Eixos que o nome da versao FIPE declara: "3-Eixos"/"3 Eixos" ou a tracao
 * (4x2 = 2, 6x2/6x4 = 3, 8x2/8x4 = 4). null quando o nome nao diz. */
export function eixosDoNome(modelo: unknown): number | null {
  const m = String(modelo || '').toUpperCase()
  const porEixo = m.match(/\b(\d)\s*-?\s*EIXOS?\b/)
  if (porEixo) return Number(porEixo[1])
  const porTracao = m.match(/\b([468])\s*X\s*[24]\b/)
  if (porTracao) return Number(porTracao[1]) / 2
  return null
}

/** Mantem so as versoes compativeis com a quantidade de eixos do registro.
 * Versao sem eixos no nome conta como 2 quando algum irmao declara 3 ou mais
 * (padrao FIPE: a base e a de 2 eixos); sem esse irmao, fica (nao da pra
 * dizer). Sem eixos no registro, ou se nada sobrar, devolve a lista intacta. */
export function filtrarPorEixos(candidatos: FipeCandidato[], quantidadeDeEixos: unknown): FipeCandidato[] {
  const eixos = Number(quantidadeDeEixos)
  if (!Number.isInteger(eixos) || eixos < 2 || candidatos.length < 2) return candidatos
  const declarados = candidatos.map((c) => eixosDoNome(c.modelo))
  if (declarados.every((d) => d === null)) return candidatos
  const temIrmaoMaior = declarados.some((d) => d !== null && d >= 3)
  const compativeis = candidatos.filter((_, i) => {
    const d = declarados[i] ?? (temIrmaoMaior ? 2 : null)
    return d === null || d === eixos
  })
  return compativeis.length ? compativeis : candidatos
}

function ehCaminhao(input: FipeMelhorCandidatoInput, tabela: TabelaFipe): boolean {
  return tabela === 'caminhoes' || input.segmento === 'caminhao'
    || /CAMINH/i.test(String(input.senatran?.descricaoTipoVeiculo || ''))
}

export async function escolherMelhorFipe(input: FipeMelhorCandidatoInput): Promise<FipeMelhorCandidatoResultado> {
  const tabela = tabelaFipe(input.senatran, input.wdapi, input.segmento)
  const nome = nomeDoModelo(input.senatran, input.wdapi)
  const fallback = (): FipeMelhorCandidatoResultado => ({
    escolhido: melhorScoreWdapi(input.wdapi, tabela, nome, input.senatran?.descricaoMarcaModelo ?? null),
    decididoPor: 'fallback',
    candidatos: [],
  })

  try {
    // texto_marca (fipe.dados) e o nome no "idioma" da propria FIPE/fipe-api -
    // NEM SEMPRE bate com wdapi.marca/MARCA (taxonomia da apiplacas/SENATRAN).
    // Achado real testando ONIX: wdapi.marca = "CHEVROLET", mas a fipe-api so
    // reconhece "GM - Chevrolet" (existe um outro brand "CHEVROLET" pra
    // CAMINHOES, entao usar o nome errado nao so falha - podia casar marca
    // errada). Cai pro wdapi so se fipe.dados vier vazio — e ai usa a marca de
    // EXIBICAO, nao o campo cru: em importado o cru e um codigo ("I"), que
    // buscaria o universo FIPE de uma marca inexistente.
    // Sem fipe.dados (caso FUG0A96, Lamborghini, e os zero-km que a fonte
    // devolve vazios), a marca sai da wdapi ou do proprio registro SENATRAN
    // ("I/LAMBORGHINI HURAC SPYD"), traduzida pro nome da fipe-api.
    // Fora da tabela de carros o texto_marca da fonte nao serve: no caminhao
    // VW ela devolveu "VW - VolksWagen", que e a marca de CARROS. Ai vale a
    // marca do registro traduzida pra tabela certa.
    let marca = tabela === 'carros'
      ? (input.wdapi?.fipe?.dados?.[0]?.texto_marca
        || marcaParaFipeApi(marcaExibicao(input.wdapi) || marcaDoRegistro(input.senatran?.descricaoMarcaModelo)))
      : marcaParaFipeApi(
        marcaDoRegistro(input.senatran?.descricaoMarcaModelo) || marcaExibicao(input.wdapi) || input.wdapi?.fipe?.dados?.[0]?.texto_marca,
        tabela,
      )
    const ano = input.wdapi?.anoModelo || input.senatran?.anoModelo
    if (!marca || !ano) return fallback()

    let universoFipeApi = await buscarUniversoComRetentativa(marca, ano, input.fipeApiUrl, input.fipeApiToken)
    // Carro: o texto_marca da fonte nem sempre e o nome de carros da fipe-api
    // ("CHEVROLET" e a marca de CAMINHOES; os carros estao em "GM - Chevrolet").
    // Se o universo nao tem NENHUM carro com o nome do modelo, refaz com a
    // marca do registro traduzida e fica com ela se ela tiver.
    if (tabela === 'carros' && nome && universoFipeApi !== null
      && !soDaTabela(universoFipeApi, tabela, nome).some((c) => nomeCasa(c.modelo, nome))) {
      const alternativa = marcaParaFipeApi(marcaDoRegistro(input.senatran?.descricaoMarcaModelo) || marcaExibicao(input.wdapi))
      if (alternativa && alternativa.toUpperCase() !== String(marca).toUpperCase()) {
        const outro = await buscarUniversoComRetentativa(alternativa, ano, input.fipeApiUrl, input.fipeApiToken)
        if (outro && soDaTabela(outro, tabela, nome).some((c) => nomeCasa(c.modelo, nome))) {
          universoFipeApi = outro
          marca = alternativa
        }
      }
    }
    // Caminhao sem o modelo na tabela de caminhoes: pode ser van ou caminhao
    // leve que a FIPE lista entre os carros (Master, HR, Bongo). Busca tambem
    // la; o filtro abaixo so deixa entrar o que tiver o nome do modelo.
    if (tabela === 'caminhoes' && universoFipeApi !== null && nome
      && !universoFipeApi.some((c) => codigoDaTabela(c.codigo_fipe, 'caminhoes') && nomeCasa(c.modelo, nome))) {
      const marcaCarro = marcaParaFipeApi(marcaDoRegistro(input.senatran?.descricaoMarcaModelo) || marcaExibicao(input.wdapi))
      const deCarro = marcaCarro ? await buscarUniversoComRetentativa(marcaCarro, ano, input.fipeApiUrl, input.fipeApiToken) : null
      if (deCarro) universoFipeApi = [...universoFipeApi, ...deCarro]
    }
    if (universoFipeApi === null) {
      // fipe-api fora do ar: sem universo confiavel, nao vale a pena rodar o
      // funil so com os (poucos) candidatos da wdapi.
      return fallback()
    }
    const universoWdapi = soDaTabela(candidatosDaWdapi(input.wdapi), tabela, nome)
    const universo = unirUniverso(universoWdapi, soDaTabela(universoFipeApi, tabela, nome))
    if (!universo.length) return fallback()

    const fatos = extrairFatos(input.senatran, input.wdapi, tabela)

    // Sem atalho da fonte livre (Cesar, 05/nov/2026): a versao e decidida pelo
    // nosso funil (fipe-api + regras + juiz), nunca pelo score da wdapi. O
    // atalho decidia sozinho em cerca de 3% dos relatorios; agora esses casos
    // passam pelas mesmas regras e pelo juiz que resolvem o resto.

    const doFunil = aplicarFunil(universo, fatos)

    if (doFunil.length === 0) return fallback()

    // Caminhao: os eixos do registro escolhem entre "F-13000" e "F-13000
    // 3-Eixos" antes de qualquer juiz. Deterministico; se sobrar mais de um,
    // segue o fluxo de sempre com a lista ja enxugada.
    const porEixos = doFunil.length > 1 && ehCaminhao(input, tabela)
      ? filtrarPorEixos(doFunil, input.senatran?.quantidadeDeEixos)
      : doFunil
    if (porEixos.length === 1 && doFunil.length > 1) {
      const escolhido = await comCodigoModelo(porEixos[0], marca, input.fipeApiUrl, input.fipeApiToken)
      return {
        escolhido, decididoPor: 'eixos', candidatos: porEixos, confianca: 'alta',
        justificativa: `${input.senatran?.quantidadeDeEixos} eixos no cadastro`,
      }
    }

    // Words of the registration name (2026-12-05, "FIAT/UNO ELECTRONIC"): the
    // versions that carry the most of them stay (shared/versao-fipe.ts). One
    // left out of several is a decision by rule.
    const filtrados = filtrarPelasPalavrasDoNome(porEixos, input.senatran?.descricaoMarcaModelo)
    if (filtrados.length === 1 && porEixos.length > 1) {
      const escolhido = await comCodigoModelo(filtrados[0], marca, input.fipeApiUrl, input.fipeApiToken)
      return { escolhido, decididoPor: 'regra_versao', candidatos: filtrados, confianca: 'alta', justificativa: 'registration name word' }
    }

    const pelaPalavra = desempatePorPalavras(filtrados, input.senatran?.descricaoMarcaModelo)
    if (pelaPalavra) {
      const escolhido = await comCodigoModelo(pelaPalavra, marca, input.fipeApiUrl, input.fipeApiToken)
      return { escolhido, decididoPor: 'regra_versao', candidatos: filtrados, confianca: 'alta', justificativa: 'palavra da versao no nome do cadastro' }
    }

    if (filtrados.length === 1) {
      const escolhido = await comCodigoModelo(filtrados[0], marca, input.fipeApiUrl, input.fipeApiToken)
      // Foi o "A"/"M" final que deu o cambio (o resto do nome nao dizia)? Marca
      // a decisao pra dar pra auditar a regra nova.
      const desc = input.senatran?.descricaoMarcaModelo
      // Foi a sigla de versao? (sem ela o funil deixaria mais de um)
      const pelaVersao = versaoDoNome(desc).versoes.length > 0 && aplicarFunil(universo, fatos, { semSigla: true }).length > 1
      const peloSufixo = !pelaVersao && !!cambioPorSufixo(desc) && !cambioDoNome(desc, { semSufixo: true }) && !input.senatran?.transmissaoHint
      const decididoPor = pelaVersao ? 'regra_versao' : peloSufixo ? 'regra_cambio_sufixo' : 'regra'
      return {
        escolhido, decididoPor, candidatos: filtrados, confianca: 'alta',
        ...(pelaVersao ? { justificativa: 'versao do nome do cadastro casou com a FIPE' } : {}),
        ...(peloSufixo ? { justificativa: 'cambio pelo sufixo A/M do nome do cadastro' } : {}),
      }
    }

    // Camada 2: sobraram exatamente uma versao manual e uma automatica (a
    // duvida e SO o cambio) e o nome do cadastro nao disse o cambio: o prefixo
    // do chassi decide quando ha regra unanime (shared/cambio-chassi.ts).
    if (!fatos.transmissao && !faltaVersaoDoNome(filtrados, fatos.descricao)) {
      const par = opcoesDeCambio(filtrados)
      const pelo = par ? cambioPeloChassi(input.senatran?.chassi) : null
      if (par && pelo) {
        const achado = pelo === 'manual' ? par.manual : par.automatico
        const escolhido = await comCodigoModelo(achado, marca, input.fipeApiUrl, input.fipeApiToken)
        return { escolhido, decididoPor: 'regra', candidatos: [achado], confianca: 'alta', justificativa: 'cambio pelo prefixo do chassi' }
      }
    }

    // Doubt only about doors (2026-12-05): no source tells the doors of a car,
    // so the judge would guess. Honest doubt with the two versions; the report
    // asks "2 ou 4 portas?" (pages/premium/[token].vue) and valor-custo.ts
    // estimates by the cheaper one meanwhile.
    if (!portasDoNome(fatos.descricao) && opcoesDePortas(filtrados)) {
      return { escolhido: null, decididoPor: 'ambiguo', candidatos: filtrados, confianca: 'baixa', justificativa: 'doubt only about doors' }
    }

    if (!input.anthropicApiKey) {
      // Sem juiz disponivel e mais de um candidato: ambiguidade honesta em
      // vez de chute - mostra shortlist, nao decide sozinho.
      return { escolhido: null, decididoPor: 'ambiguo', candidatos: filtrados.slice(0, 5) }
    }

    const veredito = await julgarComHaiku(fatos, input.senatran, input.wdapi, filtrados.slice(0, 8), input.anthropicApiKey, input.pedidoToken)
    // Juiz sem veredito (fora do ar/timeout/parse ruim/limite): sempre duvida
    // honesta com a lista (ver o `if (!veredito)` abaixo, 13/nov/2026).
    // Codigo fora da lista: com FIPE na fonte, fail-open pro comportamento
    // antigo (melhor score da fonte, via semAjuda). SEM
    // FIPE na fonte o fallback nao tem candidato nenhum (HSX1F20: Celta Spirit
    // saiu sem FIPE e sem lista), entao vira duvida honesta com a shortlist do
    // funil: o relatorio mostra as versoes (e a pergunta de cambio, se for o caso).
    // Duvida que e SO de cambio (uma Mec. e uma Aut. da mesma versao) e o juiz
    // nao respondeu: o melhor score da fonte seria um chute de cambio. Vira
    // duvida honesta (a tela pergunta "manual ou automatico?"). Caso NJD2I54
    // (21/out/2026, "HILUX CD4X4 SRV" 2008): SRV Mec. x SRV Aut. caia sempre no
    // fallback e o refazer recusava como "fipe-api instavel".
    const soCambio = !fatos.transmissao && !!opcoesDeCambio(filtrados)
    // O melhor score da fonte so vale se o funil tambem o aceitou: fora da
    // lista ele ja foi descartado por cilindrada, carroceria ou cambio (um
    // Onix Plus sedan pra um "ONIX 10TAT HB"), e sem ele o relatorio ficava
    // sem FIPE e sem lista (01/nov/2026). Nesses casos: duvida honesta.
    const semAjuda = (): FipeMelhorCandidatoResultado => {
      const fb = fallback()
      const naLista = !!fb.escolhido && filtrados.some((c) => c.codigo_fipe === fb.escolhido!.codigo_fipe)
      return naLista && !soCambio
        ? fb
        : { escolhido: null, decididoPor: 'ambiguo', candidatos: filtrados.slice(0, 5), confianca: 'baixa' }
    }
    // Judge called but no verdict (API down, error, usage limit, timeout,
    // unreadable reply): always the honest doubt with the funnel shortlist,
    // never the source's best score. Here the funnel left 2+ candidates, so
    // the buyer gets the list to choose from instead of a silent guess.
    if (!veredito) {
      return { escolhido: null, decididoPor: 'ambiguo', candidatos: filtrados.slice(0, 5), confianca: 'baixa' }
    }
    // O juiz disse que nenhum candidato serve: resposta valida, nao falha.
    // Duvida honesta com a lista do funil (nunca o melhor score da fonte).
    if (veredito.codigo_fipe === null) {
      return { escolhido: null, decididoPor: 'ambiguo', candidatos: filtrados.slice(0, 5), confianca: 'baixa', justificativa: veredito.justificativa }
    }

    const achado = filtrados.find((c) => c.codigo_fipe === veredito.codigo_fipe) || null
    if (!achado) return semAjuda()
    const escolhido = await comCodigoModelo(achado, marca, input.fipeApiUrl, input.fipeApiToken)

    if (veredito.confianca === 'baixa') {
      return {
        escolhido,
        decididoPor: 'ambiguo',
        candidatos: filtrados.slice(0, 5),
        confianca: 'baixa',
        justificativa: veredito.justificativa,
      }
    }

    return {
      escolhido,
      decididoPor: 'haiku',
      candidatos: filtrados,
      confianca: veredito.confianca,
      justificativa: veredito.justificativa,
    }
  } catch (err) {
    console.error('[fipe-candidato] erro inesperado, caindo no fallback:', err)
    return fallback()
  }
}
