import { FONTE_PARCEIRA, ROTULO_PARCEIRA } from './fonte-parceira'
import { ehNotificacao, juntarNotificacoes } from './leilao-notificacao'
// O que o card de leilao do relatorio pago MOSTRA de cada passagem.
//
// Decisao do Cesar (01/out): por enquanto NENHUM valor em R$ (venda, lance,
// avaliacao). E filtro de EXIBICAO: vale tambem pra snapshot antigo, que ainda
// traz valor/valor_final gravados.

// O que a fonte expoe sobre o ESTADO DO VEICULO. Ordem aqui = ordem da tela.
// 18/out/2026 (Cesar, caso GDL8A24): o card mostra tambem chave, categoria,
// combustivel e judicial, e o km no leilao comparado com o km atual. Chave
// fora da lista e ignorada (status, tipo, valor_*). Campo vazio nao aparece.
export const ROTULO_DETALHE: Record<string, string> = {
  condicao: 'Condição',
  monta: 'Monta',
  sinistro: 'Sinistro',
  dano: 'Dano',
  km: 'Km no leilão',
  possui_chave: 'Chave',
  funcionando: 'Funcionando',
  subcategoria: 'Categoria',
  categoria: 'Categoria',
  combustivel: 'Combustível',
  sucata: 'Sucata',
  judicial: 'Leilão judicial',
  patio: 'Pátio',
  desfecho: 'Desfecho',
  // Owner, 03/12/2026: the price PAID for the vehicle shows when the house
  // publishes it (winning bid, without commission and fees). Opening bid,
  // appraisal and any other money field stay out (semValorEmReais below).
  valor_venda: 'Valor de venda',
  observacao: 'Observação',
}
const ORDEM_DETALHE = Object.keys(ROTULO_DETALHE)

const TEM_REAIS = /R\$\s*\d|\d\s*reais\b/i

/** Sale price as a positive number: a number, or a plain numeric string ("9850.50"). Anything else: null. */
function valorVendaNumero(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+(\.\d{1,2})?$/.test(v.trim()) ? Number(v.trim()) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}

/** 17000 -> "R$ 17.000,00". */
function reais(n: number): string {
  return `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/**
 * Tira do texto os trechos com valor em reais ("Lance inicial: R$ 12.000,00").
 * Corta por frase/separador e descarta o trecho inteiro que tiver R$; se nao
 * sobrar nada, null.
 */
export function semValorEmReais(texto: unknown): string | null {
  const s = String(texto ?? '').trim()
  if (!s) return null
  if (!TEM_REAIS.test(s)) return s
  const resto = s
    .split(/(?<=[;|·\n])\s*|(?<=\.)\s+|\s+-\s+/)
    .map((t) => t.trim())
    .filter((t) => t && !TEM_REAIS.test(t))
    .join(' ')
    .replace(/\s*[;|·,-]\s*$/, '')
    .trim()
  return resto || null
}

// Palavras que as fontes mandam sem acento (evidencias e condicao).
const ACENTOS: Record<string, string> = {
  compativel: 'compatível', incompativel: 'incompatível', fabricacao: 'fabricação', versao: 'versão',
  cambio: 'câmbio', motorizacao: 'motorização', combustivel: 'combustível', numero: 'número',
  media: 'média', mecanica: 'mecânica', eletrica: 'elétrica', alcool: 'álcool', hidraulica: 'hidráulica',
  veiculo: 'veículo', veiculos: 'veículos', mecanico: 'mecânico', patio: 'pátio', informacao: 'informação',
  identificacao: 'identificação', avaria: 'avaria', avarias: 'avarias', recuperavel: 'recuperável', irrecuperavel: 'irrecuperável',
}
/** Poe acento nas palavras conhecidas, preservando o resto do texto. */
export function comAcentos(texto: string): string {
  return String(texto ?? '').replace(/[A-Za-zÀ-ú]+/g, (w) => {
    const a = ACENTOS[w.toLowerCase()]
    if (!a) return w
    if (w === w.toUpperCase()) return a.toUpperCase()
    if (w[0] === w[0].toUpperCase()) return a[0].toUpperCase() + a.slice(1)
    return a
  })
}

/** "SINISTRADO MEDIA MONTA" -> "Sinistrado média monta"; texto ja em caixa mista fica como veio. */
export function humanizarValorFonte(v: string): string {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim()
  if (!s) return s
  const base = s === s.toUpperCase() && /[A-Z]/.test(s) ? s.toLowerCase() : s
  const c = comAcentos(base)
  return c[0].toUpperCase() + c.slice(1)
}

const km = (n: number) => `${Math.round(n).toLocaleString('pt-BR')} km`

/**
 * Detalhes do veiculo na passagem, rotulo e valor. `kmAtual` (hodometro mais
 * recente do relatorio, com data) acrescenta a comparacao com o km do leilao,
 * so quando a leitura e posterior ao leilao. `semDesfecho` tira o desfecho
 * cru quando o card ja mostra o desfecho saneado.
 */
/**
 * Km da fonte: ponto ou virgula seguidos de 1 ou 2 digitos no fim e casa
 * decimal ("290516.00" = 290.516 km, nao 29.051.600; 04/12/2026). Com 3
 * digitos depois do separador e milhar ("290.516").
 */
function kmNumero(v: unknown): number {
  if (typeof v === 'number') return Math.round(v)
  const t = String(v ?? '').trim()
  const dec = t.match(/^(\d+)[.,](\d{1,2})$/)
  if (dec) return Math.round(Number(`${dec[1]}.${dec[2]}`))
  return Number(t.replace(/\D/g, ''))
}

export function detalhesLegiveis(bruto: unknown, op: { kmAtual?: { km: number; data: string | null } | null; dataLeilao?: string | null; semDesfecho?: boolean } = {}): { rotulo: string; valor: string }[] {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return []
  const dados = bruto as Record<string, unknown>
  const out: { rotulo: string; valor: string }[] = []
  const vistos = new Set<string>()
  for (const k of ORDEM_DETALHE) {
    if (op.semDesfecho && k === 'desfecho') continue
    const v = dados[k]
    if (v === null || v === undefined || v === '') continue
    const rotulo = ROTULO_DETALHE[k]
    if (vistos.has(rotulo)) continue // categoria x subcategoria: so a primeira
    let valor: string | null
    if (k === 'valor_venda') {
      const n = valorVendaNumero(v)
      if (n === null) continue
      valor = `${reais(n)} (informado pela leiloeira, sem comissão e taxas)`
    } else if (typeof v === 'boolean') valor = v ? 'Sim' : 'Não'
    else if (k === 'km') {
      const n = kmNumero(v)
      if (!Number.isFinite(n) || n <= 0) continue
      valor = km(n)
      const atual = op.kmAtual
      const dl = String(op.dataLeilao || '').slice(0, 10)
      const da = String(atual?.data || '').slice(0, 10)
      if (atual && Number.isFinite(atual.km) && atual.km > 0 && dl && da && da > dl) {
        const dif = atual.km - n
        const quando = `${da.slice(8, 10)}/${da.slice(5, 7)}/${da.slice(0, 4)}`
        valor += dif >= 0
          ? `; hoje ${km(atual.km)} (leitura de ${quando}), ${km(dif)} rodados desde o leilão`
          : `; leitura de ${quando} com ${km(atual.km)}, MENOR que a do leilão: confira o painel`
      }
    } else {
      const t = semValorEmReais(v)
      valor = t ? humanizarValorFonte(t) : null
    }
    if (valor) { out.push({ rotulo, valor }); vistos.add(rotulo) }
  }
  return out
}

// ---------- Gravidade do sinistro (18/out/2026) ----------
//
// O nivel vem da leiloes-api (o que a LEILOEIRA declarou), nao da
// classificacao do DETRAN: a copy diz "declarada" e o que a regra do Contran
// (Res. 810/2020) preve, sem afirmar que ja consta no documento deste carro.
// Nivel sem explicacao (desconhecido, notificado): so o chip.
export const EXPLICA_GRAVIDADE: Record<string, string> = {
  pequena_monta: 'Pequena monta declarada pela leiloeira: dano leve, com no máximo uma peça estrutural ou de segurança afetada. Pela regra do Contran, só média e grande monta bloqueiam o cadastro. Confira o reparo na vistoria.',
  media_monta: 'Média monta declarada pela leiloeira: dano em 2 a 6 peças estruturais ou de segurança, recuperável. Pela regra do Contran, quando o DETRAN registra a média monta, o carro só volta a circular depois do reparo, com Certificado de Segurança Veicular (CSV) e vistoria, e o documento passa a trazer "Sinistrado" ou "DMM" de forma permanente. Peça ao vendedor o CSV e as notas do reparo, e confira o documento.',
  sucata: 'Sucata ou irrecuperável declarada pela leiloeira. Pela regra do Contran, a grande monta (mais de 6 peças estruturais ou de segurança danificadas) torna o veículo irrecuperável, sem volta à circulação. Se este carro está rodando, confira o documento com muita atenção.',
  sinistro: 'Sinistro sem a monta informada pela leiloeira: o dano pode ir de leve a grave. Peça uma vistoria cautelar e confira se o documento traz "Sinistrado" ou "DMM".',
  patio: 'Leilão de pátio: veículo removido ou apreendido e não retirado pelo dono. Isso, por si só, não indica dano.',
  financiamento: 'Retomada de financiamento: o banco recuperou o veículo por falta de pagamento. Isso, por si só, não indica dano.',
  conservado: 'A leiloeira declarou o veículo em condição de circular.',
  com_documento: 'A leiloeira declarou que o veículo é vendido com documento, apto a voltar a circular. Confira o documento e faça uma vistoria cautelar.',
}

export function explicaGravidade(nivel: unknown): string | null {
  return EXPLICA_GRAVIDADE[String(nivel || '')] || null
}

// ---------- Fonte, comitente e leiloeiro (decisao do Cesar, 06/out) ----------
//
// REVERTE a regra antiga de mascarar a casa privada como "Leiloeira
// particular": o card mostra o nome da CASA. O leiloeiro (a pessoa) de casa
// privada continua fora. Valor em R$ so o de venda informado pela leiloeira
// (detalhes.valor_venda, desde 03/12/2026). DETRAN segue "Detran UF".

/** Nome de exibicao das casas privadas, pela chave `fonte` do indice. */
export const NOME_CASA_LEILAO: Record<string, string> = {
  copart: 'Copart', copart_brasil: 'Copart',
  superbid: 'Superbid',
  sodre: 'Sodré Santoro', sodre_santoro: 'Sodré Santoro',
  freitas: 'Freitas Leiloeiro',
  vip: 'VIP Leilões',
  palacio: 'Palácio dos Leilões',
  serpa: 'Serpa Leilões',
  aj: 'AJ Leilões',
  guariglia: 'Guariglia Leilões',
  balbino: 'Balbino Leilões',
  sancar: 'Sancar Leilões',
  lagoa_santa: 'Lagoa Santa Leilões',
  eleiloes: 'E-Leilões', e_leiloes: 'E-Leilões',
  leilo: 'Leilo',
  flex: 'Flex Leilões',
  pestana: 'Pestana Leilões',
  milan: 'Milan Leilões',
  sato: 'Sato Leilões',
  fidalgo: 'Fidalgo Leilões',
  kronberg: 'Kronberg Leilões',
  sold: 'Sold Leilões',
  globo: 'Globo Leilões',
  norte: 'Norte Leilões',
}

// Passagem achada pelo canhao de PDFs chega com fonte "canhao:<dominio>" e
// fonte_tipo "privado" (Cesar, 27/out, HIY1244: aparecia "Canhao:leilao.detran
// .mg.gov.br"). Edital de DETRAN vira a passagem do orgao ("Detran MG").
// Any other domain (Cesar, 13/11/2026: a host is never a source): the approved
// name the API sends in fonte_exibicao, or "Leiloeira particular". The
// internal name never reaches the screen.
const RE_CANHAO = /^canhao:(.+)$/i
const RE_DETRAN_GOV = /(?:^|\.)detran\.([a-z]{2})\.gov\.br$/
export const ROTULO_LEILOEIRA_PARTICULAR = 'Leiloeira particular'
const RE_GENERICO_LEILOEIRA = /^leiloeira( particular)?$/i

/**
 * Text that must never be shown as a source: a host ("cdn.exemplo.net"), a
 * URL or the internal collector name. Agency and house names pass.
 */
export function fonteInterna(v: unknown): boolean {
  const s = String(v ?? '').trim()
  if (!s) return false
  return /:\/\//.test(s) || /canh[aã]o/i.test(s) || /[a-z0-9]\.[a-z]{2,}(?![a-z])/i.test(s)
}

// Platforms that host many houses (Cesar, 19/out/2026): the platform never
// shows as a house name, only the house. Same list as the auctions API
// (api/casas_nomes.py): vlance_<slug>, vlance_v3, soleon_<host>, sishp_<host>,
// leilotech (its CDN arrives as a canhao passage, handled above).
const RE_PLATAFORMA = /vlance|soleon|leilotech|sishp/i
const RE_FONTE_PLATAFORMA = /^(vlance_v3|vlance|soleon|sishp|leilotech)(?:_(.*))?$/
/** House names approved for platform sources (same as the auctions API). */
export const NOME_CASA_PLATAFORMA: Record<string, string> = {
  vlance_exclusivomultleiloes: 'MultLeiloes',
  vlance_multleiloes: 'MultLeiloes',
}

/** Approved display name, or null when it is empty, generic, internal or a platform. */
// A label needs at least one letter or digit: "---" or "..." is not a name.
const temNome = (s: string) => /[\p{L}\p{N}]/u.test(s)

function nomeAprovado(v: unknown): string | null {
  const s = String(v ?? '').trim()
  return s && temNome(s) && !RE_GENERICO_LEILOEIRA.test(s) && !fonteInterna(s) && !RE_PLATAFORMA.test(s) ? s : null
}

/**
 * House name read from the platform key, when readable: "vlance_cesvi" ->
 * "Cesvi", "soleon_www.casa-x.com.br" -> "Casa X" (first label of the host).
 * Digits, short or empty slugs and IP-like hosts give null.
 */
function casaDaPlataforma(resto: string | undefined): string | null {
  const r = String(resto || '').trim().toLowerCase()
  if (!r) return null
  const slug = r.includes('.') ? r.replace(/^www\./, '').split('.')[0] : r
  if (!/^[a-z][a-z0-9]*(?:[_-][a-z0-9]+)*$/.test(slug) || (slug.match(/[a-z]/g) || []).length < 3) return null
  const nome = slug.split(/[_-]+/).filter(Boolean).map(titulo).join(' ')
  return RE_PLATAFORMA.test(nome) ? null : nome
}

export function passagemSemCanhao<T extends { fonte?: string | null; fonte_tipo?: string | null; fonte_exibicao?: string | null }>(p: T): T & { via_canhao?: boolean } {
  const m = RE_CANHAO.exec(String(p?.fonte || '').trim())
  if (!m) return p
  const dominio = m[1].trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')
  const uf = RE_DETRAN_GOV.exec(dominio)?.[1]
  if (uf) return { ...p, fonte: `detran_${uf}`, fonte_tipo: 'detran', fonte_exibicao: `Detran ${uf.toUpperCase()}`, via_canhao: true }
  return { ...p, fonte_exibicao: nomeAprovado(p.fonte_exibicao) || ROTULO_LEILOEIRA_PARTICULAR, via_canhao: true }
}

// Lot without leading zeros; "0", "00" (no lot) is not a lot to join on.
const loteNorm = (v: unknown) => String(v ?? '').trim().replace(/^0+/, '')
const dataNorm = (v: unknown) => String(v ?? '').trim().slice(0, 10)

/**
 * Normalizes canhao passages and drops the one that repeats an auction the
 * direct collection already brought: same source and lot (DETRAN edital) or,
 * whatever the source type, same lot (leading zeros ignored) and same auction
 * date (Cesar, 13/11/2026: one card per auction). A canhao passage alone
 * stays. Display filter only; the snapshot keeps everything.
 *
 * Only a STRONG direct passage (confirmado/provavel) absorbs the canhao one: a
 * weak passage may leave the screen (model lock, possivel not shown) and take
 * the auction with it (review of PR #750). When it absorbs it, the direct card
 * (the richer one) shows the higher level of the two, so no auction is lost
 * and no level is lowered (review 2 of PR #750).
 */
export function passagensSemCanhao(lista: unknown): any[] {
  if (!Array.isArray(lista)) return []
  const norm: any[] = lista.map((p: any) => passagemSemCanhao(p))
  const forte = (p: any) => !p.via_canhao && loteNorm(p.lote) && (FORCA[p.nivel] ?? 0) >= FORCA.provavel
  const chaveFonte = (p: any) => `${p.fonte}|${loteNorm(p.lote)}`
  const chaveData = (p: any) => (dataNorm(p.data_leilao) ? `${loteNorm(p.lote)}|${dataNorm(p.data_leilao)}` : null)
  // Strong direct passages that are the same auction as this canhao passage.
  const mesmas = (c: any): number[] => norm.flatMap((d: any, i: number) => {
    if (!forte(d)) return []
    if (c.fonte_tipo === 'detran' && chaveFonte(d) === chaveFonte(c)) return [i]
    const k = chaveData(c)
    return k && chaveData(d) === k ? [i] : []
  })
  // Direct passage index -> the absorbed canhao passage that raised its level.
  const maisForte = new Map<number, any>()
  const fora = new Set<number>()
  norm.forEach((c: any, i: number) => {
    if (!c.via_canhao || !loteNorm(c.lote)) return
    const alvo = mesmas(c)
    if (!alvo.length) return
    fora.add(i)
    for (const d of alvo) {
      const atual = maisForte.get(d)?.nivel ?? norm[d].nivel
      if ((FORCA[c.nivel] ?? 0) > (FORCA[atual] ?? 0)) maisForte.set(d, c)
    }
  })
  return norm.flatMap((p: any, i: number) => {
    if (fora.has(i)) return []
    const c = maisForte.get(i)
    return [c ? subirNivel(p, c) : p]
  })
}

/**
 * The direct card takes the level of the stronger passage of the same auction
 * and, with it, what backs that level on screen (review 3 of PR #750): its
 * evidence first, then the direct one, without repeats, and its `certeza` when
 * it has one. Severity, origin, auctioneer, edital and photos stay the direct
 * card's. Returns a new object.
 */
function subirNivel(p: any, c: any): any {
  const lista = (v: unknown) => (Array.isArray(v) ? v : [])
  const evidencias = [...new Set([...lista(c.evidencias), ...lista(p.evidencias)])]
  const out: any = { ...p, nivel: c.nivel }
  if (evidencias.length) out.evidencias = evidencias
  if (c.certeza !== undefined) out.certeza = c.certeza
  return out
}

const FORCA: Record<string, number> = { confirmado: 3, provavel: 2, possivel: 1 }

// ---------- Same auction in our base and in the partner base (13/11/2026) ----------
//
// The vehicle history partner brings auctions with only the year. When a
// strong passage of ours (confirmado/provavel) is the same event (same year
// and same lot or same principal), the partner card goes: ours has date,
// photos and edital. A weak passage of ours never absorbs it (it may leave the
// screen with the model lock, as in the canhao rule above).

const STOP_COMITENTE = new Set([
  'S', 'A', 'SA', 'LTDA', 'CIA', 'COMPANHIA', 'DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'ME', 'EPP', 'EIRELI',
  'SEGURO', 'SEGUROS', 'SEGURADORA', 'GERAIS', 'GERAL', 'BANCO', 'BCO', 'FINANCEIRA', 'CREDITO', 'FINANCIAMENTO',
  'INVESTIMENTO', 'ARRENDAMENTO', 'MERCANTIL', 'LEASING', 'SOCIEDADE', 'ANONIMA', 'PREFEITURA', 'MUNICIPAL',
  'MUNICIPIO', 'DEPARTAMENTO', 'ESTADUAL', 'TRANSITO',
])

function tokensComitente(v: unknown): string[] {
  const c = comitenteExibicao(v)
  if (!c || c.generico) return []
  return sem(c.texto).toUpperCase().split(/[^A-Z0-9]+/).filter((t) => t.length > 1 && !STOP_COMITENTE.has(t))
}

/** Same principal, read loosely: "MAPFRE SEGUROS GERAIS S/A" and "Mapfre Seguros" match. */
export function mesmoComitente(a: unknown, b: unknown): boolean {
  const ta = tokensComitente(a)
  const tb = tokensComitente(b)
  if (!ta.length || !tb.length) return false
  return tb.includes(ta[0]) || ta.includes(tb[0])
}

/** Year of a passage: the auction date or, for a partner record, the year it carries. */
export function anoDaPassagem(p: any): string | null {
  const d = dataNorm(p?.data_leilao).slice(0, 4)
  if (/^\d{4}$/.test(d)) return d
  const a = String(p?.ano_leilao ?? '').trim()
  return /^\d{4}$/.test(a) ? a : null
}

const ehParceira = (p: any) => p?.fonte_tipo === FONTE_PARCEIRA || p?.fonte === FONTE_PARCEIRA

/** Same auction: same year and the same lot (leading zeros ignored) or the same principal. */
export function mesmoEventoLeilao(a: any, b: any): boolean {
  const ano = anoDaPassagem(a)
  if (!ano || anoDaPassagem(b) !== ano) return false
  const lote = loteNorm(a?.lote)
  return (!!lote && loteNorm(b?.lote) === lote) || mesmoComitente(a?.comitente, b?.comitente)
}

/** Drops the partner passages that repeat a strong passage of ours. Display only. */
export function passagensSemParceiraRepetida(lista: unknown): any[] {
  if (!Array.isArray(lista)) return []
  const fortes = lista.filter((d: any) => !ehParceira(d) && (FORCA[d?.nivel] ?? 0) >= FORCA.provavel)
  if (!fortes.length) return lista
  return lista.filter((p: any) => !ehParceira(p) || !fortes.some((d: any) => mesmoEventoLeilao(p, d)))
}

// ---------- Partner records of one year: one card (Cesar, 27/11/2026) ----------
//
// "A mesma comitente no mesmo ano conta so uma vez." The partner base gives only the year.
// Real case (hz98...): "HDI Seguros S.A." and "HDI Seguros SA Novo", both salvage in 2025,
// plus "Leilao em 2025, lote 995380" with no principal, showed as three auctions.
// - Records with a principal: one card per event (mesmoEventoLeilao: same year and the same
//   lot or the same principal).
// - A record with no principal joins the card with its lot; else, when the year has exactly
//   one card, that card (Cesar chose this: an insurer's salvage sale happens at an auction).
//   With two different principals in one year it is left alone: it could be either.
// The card kept is the LAST occurrence (Cesar, 30/11/2026: "aparecer a ultima ocorrencia"):
// among the records with a principal, the strongest level, then the latest date, as in
// soUltimoDaCasaNoAno. Records with only the year keep their order. A missing lot comes from the others.
// Display only: the snapshot keeps every record.
export function parceirasDoMesmoAno(lista: unknown): any[] {
  if (!Array.isArray(lista)) return []
  const porAno = new Map<string, any[]>()
  for (const p of lista) {
    const ano = ehParceira(p) ? anoDaPassagem(p) : null
    if (ano) porAno.set(ano, [...(porAno.get(ano) || []), p])
  }
  const troca = new Map<any, any>()
  const sai = new Set<any>()
  for (const doAno of porAno.values()) {
    if (doAno.length < 2) continue
    const grupos: any[][] = []
    const semQuem: any[] = []
    for (const p of doAno) {
      if (!tokensComitente(p?.comitente).length) { semQuem.push(p); continue }
      const g = grupos.find((x) => x.some((q) => mesmoEventoLeilao(p, q)))
      if (g) g.push(p)
      else grupos.push([p])
    }
    for (const p of semQuem) {
      const lote = loteNorm(p?.lote)
      const g = (lote && grupos.find((x) => x.some((q) => loteNorm(q?.lote) === lote)))
        || (grupos.length === 1 ? grupos[0] : null)
      if (g) g.push(p)
      else grupos.push([p])
    }
    for (const g of grupos) {
      if (g.length < 2) continue
      const comQuem = g.filter((p) => tokensComitente(p?.comitente).length)
      const candidatos = comQuem.length ? comQuem : g
      const forca = Math.max(...candidatos.map((p) => FORCA[p?.nivel] ?? 0))
      const base = candidatos
        .filter((p) => (FORCA[p?.nivel] ?? 0) === forca)
        .sort((a, b) => dataNorm(b?.data_leilao).localeCompare(dataNorm(a?.data_leilao)))[0]
      const lote = base.lote || g.map((p) => p?.lote).find(Boolean) || null
      const evidencias = [...new Set(g.flatMap((p) => (Array.isArray(p?.evidencias) ? p.evidencias : [])))]
      troca.set(base, { ...base, lote, ...(evidencias.length ? { evidencias } : {}) })
      for (const p of g) if (p !== base) sai.add(p)
    }
  }
  if (!sai.size) return lista
  return lista.filter((p) => !sai.has(p)).map((p) => troca.get(p) ?? p)
}

// ---------- Same house, same year: only the last auction (Cesar, 25/11/2026) ----------
//
// "Quando temos 2 leiloes proximos (mesmo ano) pela mesma casa, vamos reportar so o
// ultimo." Real case: the same lot in two editais of one Detran, two months apart,
// showed as two auctions and "voltou a leilao 2 meses depois". Within
// one house and one calendar year only the most recent passage stays. It is chosen among
// the strongest level of the group, so a newer weaker match never hides a stronger one.
// The house is the SOURCE itself, never its display label (review of #802: two platform
// houses or two canhao domains can share a label): a DETRAN by its key (direct or found by
// the canhao on detran.xx.gov.br), a private source by its key, a platform house by its
// full key. Other canhao passages are not grouped: one host may publish for many houses.
// Standalone DETRAN notices are never grouped, and this runs BEFORE juntarNotificacoes, so a
// notice is never lost; a notice the API already nested in a dropped card goes with it.
// Partner records (year only) stay with passagensSemParceiraRepetida.
// Display only: the snapshot keeps every passage.

// Sources that publish for many houses under ONE label: never grouped (review 2 of #802).
const FONTES_DE_VARIAS_CASAS = new Set(['gazeta_publicidade_legal'])

function casaDaPassagem(p: any): string | null {
  const chave = String(p?.fonte || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
  if (!chave || FONTES_DE_VARIAS_CASAS.has(chave)) return null
  if (p?.fonte_tipo === 'detran') return RE_CANHAO.test(chave) ? null : chave
  if (p?.via_canhao || RE_CANHAO.test(chave)) return null
  const plataforma = RE_FONTE_PLATAFORMA.exec(chave)
  if (plataforma && !plataforma[2]) return null           // the house only in the ref: unknown
  // Source key AND the label the page shows (review 2 of #802): sources such as msis,
  // suporte_classico, wrleiloes and agenciaares carry several houses under one key, each
  // with its own label. A marketplace that shows one label for every seller (Superbid,
  // Leilo, Copart) counts as one house, as the page shows it.
  const rotulo = fonteExibicaoLeilao(p)
  if (!rotulo || rotulo === ROTULO_LEILOEIRA_PARTICULAR) return null
  return `${chave}|${rotulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()}`
}

function chaveCasaAno(p: any): string | null {
  // a DETRAN notice is not an auction: it never hides, nor is hidden by, an auction card
  if (!p || ehParceira(p) || ehNotificacao(p)) return null
  const d = dataNorm(p.data_leilao)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null
  const casa = casaDaPassagem(p)
  return casa ? `${casa}|${d.slice(0, 4)}` : null
}

export function soUltimoDaCasaNoAno(lista: unknown): any[] {
  if (!Array.isArray(lista)) return []
  const grupos = new Map<string, any[]>()
  for (const p of lista) {
    const k = chaveCasaAno(p)
    if (k) grupos.set(k, [...(grupos.get(k) || []), p])
  }
  const fica = new Set<any>()
  for (const g of grupos.values()) {
    const forca = Math.max(...g.map((p) => FORCA[p?.nivel] ?? 0))
    const melhor = g
      .filter((p) => (FORCA[p?.nivel] ?? 0) === forca)
      .sort((a, b) => dataNorm(b.data_leilao).localeCompare(dataNorm(a.data_leilao)))[0]
    fica.add(melhor)
  }
  return lista.filter((p) => chaveCasaAno(p) === null || fica.has(p))
}

const NIVEIS_RESUMO = ['confirmado', 'provavel', 'possivel'] as const

/**
 * The history as the screen shows it: canhao passages without repeated
 * auctions, notices inside the card of the same agency auction (Cesar,
 * 13/11/2026: one card per auction), and one passage per house and year (Cesar,
 * 25/11/2026: only the last). When a passage leaves, the summary counts
 * are rebuilt and the API linha_do_tempo and recorrencia (which counted the
 * removed passages) are dropped, so the page builds the timeline per card. Timeline sources from
 * the API never show a host. Does not change the snapshot.
 */
export function historicoParaExibicao<H extends { passagens?: any[]; resumo?: any; linha_do_tempo?: any; recorrencia?: any }>(h: H | null | undefined): H | null | undefined {
  if (!h || !Array.isArray(h.passagens)) return h
  const passagens = juntarNotificacoes(soUltimoDaCasaNoAno(parceirasDoMesmoAno(passagensSemParceiraRepetida(passagensSemCanhao(h.passagens)))))
  const linha = Array.isArray(h.linha_do_tempo)
    ? h.linha_do_tempo.map((e: any) => (e && Array.isArray(e.fontes)
        ? { ...e, fontes: [...new Set(e.fontes.map((f: unknown) => rotuloFonteLinhaDoTempo(f, h.passagens!.map((x: any) => passagemSemCanhao(x)), e)))] }
        : e))
    : h.linha_do_tempo
  if (passagens.length === h.passagens.length) return { ...h, passagens, linha_do_tempo: linha }
  const r = h.resumo
  const conta = (n: string) => passagens.filter((p: any) => p?.nivel === n).length
  const resumo = r && typeof r === 'object'
    ? {
        ...r,
        n_confirmado: conta('confirmado'),
        n_provavel: conta('provavel'),
        n_possivel: conta('possivel'),
        nivel_max: NIVEIS_RESUMO.find((n) => conta(n) > 0) ?? null,
        fontes_com_passagem: [...new Set(passagens.map((p: any) => String(p?.fonte || '')).filter(Boolean))],
      }
    : r
  // Recurrence text talks about the intervals of the API timeline: it goes too.
  return { ...h, passagens, resumo, linha_do_tempo: null, recorrencia: null }
}

/**
 * The auction history exactly as the customer sees it (page and alert e-mail):
 * model lock FIRST, then one card per auction. In this order nothing is joined
 * into a card that the model lock would remove (review of PR #750, 13/11/2026).
 */
export function historicoNaTela<H extends { passagens?: any[]; resumo?: any; linha_do_tempo?: any; recorrencia?: any }>(
  h: H | null | undefined,
  veiculo: { modelo?: string | null; marca?: string | null } | null | undefined,
): H | null | undefined {
  return historicoParaExibicao(historicoCompativelComVeiculo(h, veiculo))
}

const titulo = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

/**
 * Nome publico da fonte de uma passagem. Orgao: "Detran SP" (fonte_exibicao
 * da API ou montado do codigo). Casa privada: nome da casa pelo mapa; casa
 * fora do mapa vira a chave humanizada ("lagoa_santa" -> "Lagoa Santa").
 * Canhao passage: approved name from the API or "Leiloeira particular". No
 * path returns a host, a URL or the internal name (Cesar, 13/11/2026).
 */
export function fonteExibicaoLeilao(p: { fonte?: string | null; fonte_tipo?: string | null; fonte_exibicao?: string | null; via_canhao?: boolean }): string {
  const chave = String(p.fonte || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
  // Base parceira: rotulo unico, nunca o nome do fornecedor (shared/fonte-parceira.ts).
  if (chave === FONTE_PARCEIRA || p.fonte_tipo === FONTE_PARCEIRA) return ROTULO_PARCEIRA
  const exib = String(p.fonte_exibicao || '').trim()
  if (p.fonte_tipo === 'detran' && !RE_CANHAO.test(chave)) {
    if (exib && !fonteInterna(exib)) return exib
    return chave.split('_').filter(Boolean).map((x) => (x.length === 2 ? x.toUpperCase() : titulo(x))).join(' ')
  }
  if (p.via_canhao || RE_CANHAO.test(chave)) return nomeAprovado(exib) || ROTULO_LEILOEIRA_PARTICULAR
  if (NOME_CASA_LEILAO[chave]) return NOME_CASA_LEILAO[chave]
  const plataforma = RE_FONTE_PLATAFORMA.exec(chave)
  if (plataforma) {
    // vlance_v3 carries the house only in the ref: approved name or generic.
    const resto = plataforma[1] === 'vlance_v3' ? undefined : plataforma[2]
    return NOME_CASA_PLATAFORMA[chave] || nomeAprovado(exib) || casaDaPlataforma(resto) || ROTULO_LEILOEIRA_PARTICULAR
  }
  const aprovado = nomeAprovado(exib)
  if (aprovado) return aprovado
  const humano = chave.split('_').filter(Boolean).map(titulo).join(' ')
  // Empty or punctuation-only key (review 2 of PR #750): never an empty label.
  if (!temNome(humano) || RE_GENERICO_LEILOEIRA.test(humano)) return ROTULO_LEILOEIRA_PARTICULAR
  return fonteInterna(humano) || fonteInterna(chave) ? ROTULO_LEILOEIRA_PARTICULAR : humano
}

/**
 * Source label of an API timeline event, through the SAME function as the
 * cards (review 2 of PR #750): a label that names a passage source (its
 * fonte_exibicao or fonte) gets that card's label; any other label is read as
 * a source of its own. So the timeline never says "Leiloeira particular" while
 * the card of the same auction says "Cesvi".
 *
 * The card label is used only when the passages behind the label agree on it
 * (review 3 of PR #750): when the event has a date, the passages whose auction
 * date falls inside the event; otherwise (or when none falls inside) all the
 * passages with that label. Several houses sharing a generic label never give
 * the event the name of the first one.
 */
export function rotuloFonteLinhaDoTempo(
  f: unknown,
  passagens: any[] = [],
  evento?: { data?: string | null; dataFim?: string | null; data_fim?: string | null } | null,
): string {
  const bruto = String(f ?? '').trim()
  const sozinho = fonteExibicaoLeilao({ fonte: bruto, fonte_exibicao: bruto })
  const k = bruto.toLowerCase()
  if (!k) return sozinho
  const comRotulo = passagens.filter((x: any) => x && [x.fonte_exibicao, x.fonte].some((v) => String(v ?? '').trim().toLowerCase() === k))
  const ini = dataNorm(evento?.data)
  const fim = dataNorm(evento?.data_fim ?? evento?.dataFim) || ini
  const naData = ini
    ? comRotulo.filter((x: any) => { const d = dataNorm(x.data_leilao); return !!d && d >= ini && d <= fim })
    : []
  const nomes = new Set((naData.length ? naData : comRotulo).map((x: any) => fonteExibicaoLeilao(x)))
  return nomes.size === 1 ? [...nomes][0] : sozinho
}

export const COMITENTE_GENERICO = 'Particular ou empresa (a leiloeira não divulga o nome)'
const GENERICO = /^(particular\s*\/\s*empresa|empresa\s*\/\s*particular|particular|empresa|diversos|varios|vários|n[aã]o\s+informado|nao\s+divulgado|-+)$/i
const CONECTIVOS = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

/**
 * Comitente pra tela. Generico ("PARTICULAR/EMPRESA", Copart) vira a frase
 * explicita; nome em caixa alta e humanizado ("CPFL SERVICOS, ..." ->
 * "Cpfl Servicos, ..."), mantendo siglas sem vogal (CPFL, S/A) e conectivos
 * em minuscula. Nome ja em caixa mista fica como veio.
 */
export function comitenteExibicao(bruto: unknown): { texto: string; generico: boolean } | null {
  const s = String(bruto ?? '').replace(/\s+/g, ' ').trim()
  if (!s) return null
  if (GENERICO.test(s)) return { texto: COMITENTE_GENERICO, generico: true }
  if (s !== s.toUpperCase()) return { texto: s, generico: false }
  const texto = s.split(' ').map((w, i) => {
    const min = w.toLowerCase()
    if (i > 0 && CONECTIVOS.has(min)) return min
    if (!/[AEIOUÁÉÍÓÚÂÊÔÃÕ]/i.test(w)) return w // CPFL, S/A, SP
    return w.split(/([/-])/).map((p) => (/^[/-]$/.test(p) ? p : titulo(p))).join('')
  }).join(' ')
  return { texto, generico: false }
}

/**
 * Frase curta pelo tipo do comitente, inferido do nome. So "costuma ser",
 * nunca afirma o fato. Generico ou desconhecido: null. Ordem importa:
 * "Tribunal de Justica do Estado de SP" e Justica, nao orgao publico.
 */
export function fraseComitente(bruto: unknown): string | null {
  const c = comitenteExibicao(bruto)
  if (!c || c.generico) return null
  const n = c.texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  if (/tribunal|justica|\bvara\b|\bjuizo\b|\btj[a-z]{2}\b|\btr[tf]\b/.test(n)) return 'Justiça: leilão judicial, por dívida ou processo.'
  if (/segurador|\bseguros?\b|mapfre|allianz|suhai|tokio marine|\bhdi\b|liberty|porto seguro/.test(n)) return 'Seguradora: costuma ser carro indenizado por sinistro ou roubo.'
  if (/\bbanco\b|financeir|credito|leasing|\bfidc\b|bradesco|santander|\bitau\b|\bsafra\b|creditas|\bpan\b|caixa economica/.test(n)) return 'Banco ou financeira: costuma ser retomada de financiamento.'
  if (/localiza|movida|unidas|locadora|locacao de veiculos|foco aluguel|rent a car|hertz/.test(n)) return 'Locadora: costuma ser renovação de frota.'
  if (/detran|prefeitura|policia|\bprf\b|municipio|secretaria|departamento|governo|receita federal|\bder\b/.test(n)) return 'Órgão público: costuma ser veículo apreendido ou removido ao pátio.'
  return null
}

// ---------- Pagina publica do lote (edital judicial que nao pode ser entregue) ----------
//
// Decisao do Cesar (07/out): edital judicial que reprovou no portao de LGPD
// (traz dados pessoais das partes) vira LINK pra pagina publica do lote na
// leiloeira. So https e so host de leiloeira conhecida: o link sai do nosso
// relatorio pago, entao nunca pode apontar pra qualquer lugar.
export const HOSTS_PAGINA_LEILOEIRA = ['superbid.net']

export function paginaPublicaLeilao(bruto: unknown, hosts: string[] = HOSTS_PAGINA_LEILOEIRA): string | null {
  if (typeof bruto !== 'string' || !bruto.trim()) return null
  let url: URL
  try { url = new URL(bruto.trim()) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  const h = url.hostname.toLowerCase()
  if (!hosts.some((base) => h === base || h.endsWith('.' + base))) return null
  return url.toString()
}

export const AVISO_PAGINA_PUBLICA = 'O edital deste leilão judicial traz dados pessoais das partes, por isso fica disponível só no site da leiloeira.'

/**
 * Tipo curto do comitente e a leitura em poucas palavras, para o chip do card
 * de passagem (ficha em linhas, Cesar 21/out/2026). Sai da mesma regra de
 * fraseComitente. null quando nao da pra dizer.
 */
export function tipoComitente(bruto: unknown): { tipo: string; leitura: string } | null {
  const f = fraseComitente(bruto)
  if (!f) return null
  const [antes, depois = ''] = f.split(': ')
  const tipo = antes === 'Banco ou financeira' ? 'Banco' : antes === 'Órgão público' ? 'Órgão' : antes
  const leitura = depois.replace(/\.$/, '').replace(/^costuma ser (carro )?/, '').replace(/^leilão judicial, /, '')
  return { tipo, leitura }
}

/** Nota curta do nivel na linha "Nivel" do card. */
export const NOTA_NIVEL: Record<string, string> = {
  confirmado: 'placa ou chassi iguais',
  provavel: 'identificador parcial',
  possivel: 'pode ser outro veículo',
}

/**
 * A fonte classificou o estado do veiculo? (Cesar, 21/out/2026: a linha
 * "Gravidade" da ficha so aparece com monta ou condicao de fato; "Sinistro
 * (monta não informada)" e "Condição não informada" ficam fora, o sinistro sem
 * monta ja aparece no indicador e no parecer.)
 */
export function gravidadeInformada(g: { nivel?: string | null; rotulo?: string | null } | null | undefined): boolean {
  if (!g || !g.rotulo) return false
  if (String(g.nivel || '').toLowerCase() === 'desconhecido') return false
  return !/n[aã]o informad/i.test(String(g.rotulo))
}

/** Rotulo cabe numa pilula (ate ~14 caracteres)? Acima disso vira texto colorido (Cesar, 21/out/2026). */
export function cabeEmPilula(texto: unknown, max = 14): boolean {
  return String(texto ?? '').trim().length <= max
}

// ---------- Trava de modelo divergente (28/out/2026, caso PCU1D83) ----------
//
// Relatorio de uma SPIN mostrou passagem "possivel" da Superbid cujo modelo na
// fonte era "ONIX 1.4 AT LTZ", com fotos de um Onix. A leiloes-api vai corrigir
// o matching; aqui e a trava de EXIBICAO: passagem possivel/provavel com
// familia de modelo diferente da do veiculo nao vai pra tela. Confirmado
// (placa ou chassi iguais) nunca sai. Em duvida, MANTEM.

const MARCAS_MODELO = new Set([
  'I', 'IMP', 'CHEV', 'CHEVROLET', 'GM', 'VW', 'VOLKSWAGEN', 'FIAT', 'FORD', 'HYUNDAI', 'TOYOTA', 'HONDA',
  'RENAULT', 'NISSAN', 'JEEP', 'PEUGEOT', 'CITROEN', 'MMC', 'MITSUBISHI', 'MBENZ', 'MERCEDES', 'BENZ',
  'MERCEDESBENZ', 'KIA', 'BMW', 'AUDI', 'VOLVO', 'SUZUKI', 'YAMAHA', 'CAOA', 'CHERY', 'JAC', 'LIFAN',
  'BYD', 'GWM', 'RAM', 'DODGE', 'CHRYSLER', 'LAND', 'ROVER', 'LANDROVER', 'PORSCHE', 'SUBARU', 'TROLLER',
  'IVECO', 'SCANIA', 'DAFRA', 'SHINERAY', 'KAWASAKI', 'HARLEY', 'DAVIDSON', 'TRIUMPH', 'DUCATI', 'MINI',
  'SMART', 'JAGUAR', 'LEXUS', 'EFFA', 'HAFEI', 'AGRALE', 'MARCOPOLO', 'VWCAMINHOES',
])
// Palavras que vem antes do nome e nao dizem a familia ("NOVO UNO", "NEW FIESTA").
const PREFIXOS_MODELO = new Set(['NOVO', 'NOVA', 'NEW', 'NUEVO'])
// Motor/versao: 1.8L, 1.4, 2.0T, 16V, 8V.
const RE_MOTOR = /^\d+[.,]\d+[A-Z]*$|^\d+V$/

function tokensModelo(modelo: unknown, marca?: unknown): string[] {
  const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
  const extra = new Set(norm(marca).split(/[\s/.-]+/).map((t) => t.replace(/[^A-Z0-9]/g, '')).filter(Boolean))
  // "CHEV/SPIN 1.8L", "I/HYUNDAI HB20S": o que vem antes da ultima barra e marca.
  const s = norm(modelo)
  const corpo = s.includes('/') ? s.slice(s.lastIndexOf('/') + 1) : s
  return corpo
    .split(/\s+/)
    .filter((t) => !RE_MOTOR.test(t))
    .map((t) => t.replace(/[^A-Z0-9]/g, ''))
    .filter((t) => t && !MARCAS_MODELO.has(t) && !extra.has(t))
}

/** Familia do modelo: primeira palavra significativa ("SPIN 1.8 LTZ" -> "SPIN"). null se nao der pra dizer. */
export function familiaModelo(modelo: unknown, marca?: unknown): string | null {
  const t = tokensModelo(modelo, marca).filter((x) => !PREFIXOS_MODELO.has(x))
  return t[0] || null
}

/**
 * A passagem pode ser deste veiculo, pelo modelo? false so quando o nivel e
 * possivel/provavel, os dois modelos existem e as familias divergem (nem
 * iguais, nem uma prefixo da outra como HB20S/HB20, nem a familia de um
 * aparecendo no nome do outro como GRAND SIENA/SIENA).
 */
export function passagemCompativelComVeiculo(
  passagem: { nivel?: string | null; veiculo_na_fonte?: Record<string, any> | null } | null | undefined,
  veiculo: { modelo?: string | null; marca?: string | null } | null | undefined,
): boolean {
  if (!passagem) return true
  if (passagem.nivel !== 'possivel' && passagem.nivel !== 'provavel') return true
  const vf = passagem.veiculo_na_fonte
  const famFonte = familiaModelo(vf?.modelo, vf?.marca)
  const famVeic = familiaModelo(veiculo?.modelo, veiculo?.marca)
  if (!famFonte || !famVeic) return true
  if (famFonte.startsWith(famVeic) || famVeic.startsWith(famFonte)) return true
  if (tokensModelo(vf?.modelo, vf?.marca).includes(famVeic)) return true
  if (tokensModelo(veiculo?.modelo, veiculo?.marca).includes(famFonte)) return true
  return false
}

const NIVEIS_ORDEM = ['confirmado', 'provavel', 'possivel'] as const

/**
 * Aplica a trava de modelo no historico inteiro. Se alguma passagem saiu,
 * refaz o resumo a partir do que sobrou (sem passagem, sem "indicio") e
 * descarta linha_do_tempo/recorrencia da API, que poderiam citar o lote
 * removido (a pagina volta a montar a linha por passagem).
 */
export function historicoCompativelComVeiculo<H extends { passagens?: any[]; resumo?: any; linha_do_tempo?: any; recorrencia?: any }>(
  h: H | null | undefined,
  veiculo: { modelo?: string | null; marca?: string | null } | null | undefined,
): H | null | undefined {
  if (!h || !Array.isArray(h.passagens)) return h
  const passagens = h.passagens.filter((p) => passagemCompativelComVeiculo(p, veiculo))
  if (passagens.length === h.passagens.length) return h
  const conta = (n: string) => passagens.filter((p) => p?.nivel === n).length
  const r = h.resumo || {}
  const resumo = r && typeof r === 'object'
    ? {
        ...r,
        n_confirmado: conta('confirmado'),
        n_provavel: conta('provavel'),
        n_possivel: conta('possivel'),
        nivel_max: NIVEIS_ORDEM.find((n) => conta(n) > 0) ?? null,
        tem_indicio: passagens.length > 0 && !!r.tem_indicio,
        possiveis_ambiguos: passagens.length > 0 ? r.possiveis_ambiguos || 0 : 0,
        fontes_com_passagem: [...new Set(passagens.map((p) => String(p?.fonte || '')).filter(Boolean))],
      }
    : r
  return { ...h, passagens, resumo, linha_do_tempo: null, recorrencia: null }
}

// ---------- Certeza por identificador e casa do leilao (Cesar, 29/out) ----------

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Passagem confirmada por chassi completo ou placa completa iguais: e certeza,
 * entao o card nao mostra "Ver o que foi comparado" (Cesar, 29/out), com ou
 * sem conflito (caso JRP5326: "marca diferente" nas duas passagens).
 */
export function passagemCertezaPorIdentificador(p: { nivel?: unknown; evidencias?: unknown } | null | undefined): boolean {
  if (!p || p.nivel !== 'confirmado') return false
  const ev = Array.isArray(p.evidencias) ? p.evidencias.map((e) => sem(String(e ?? ''))) : []
  return ev.some((e) => e.includes('chassi completo igual') || e.includes('placa completa igual'))
}

/** Nota do nivel quando o que ligou a passagem ao veiculo foi o numero do motor. */
export const NOTA_MOTOR = 'ligado pelo número do motor'

/**
 * A passagem foi ligada ao veiculo pelo NUMERO DO MOTOR, sem chassi, placa ou
 * Renavam completos iguais (Cesar, 09/nov/2026: o motor vem da fonte livre da
 * placa e vai pra busca de leiloes da completa). A nota do nivel passa a dizer
 * isso em vez de "placa ou chassi iguais", que seria falso.
 */
export function ligadoPeloMotor(p: { evidencias?: unknown } | null | undefined): boolean {
  if (!p) return false
  const ev = Array.isArray(p.evidencias) ? p.evidencias.map((e) => sem(String(e ?? ''))) : []
  if (!ev.some((e) => e.includes('numero do motor igual'))) return false
  return !ev.some((e) => e.includes('chassi completo igual') || e.includes('placa completa igual') || e.includes('renavam igual'))
}

/** Nota do nivel quando o confirmado veio do conjunto, sem placa, chassi ou Renavam completos. */
export const NOTA_CONJUNTO = 'pelo conjunto dos dados comparados'

/** Explicacao desse confirmado: nunca diz que a placa ou o chassi completos constam. */
export const EXPLICA_CONJUNTO = 'O registro do leilão não traz a placa nem o chassi completos. Os trechos que ele publica e os demais dados comparados batem com este veículo.'

/**
 * Confirmado SEM identificador completo igual (chassi, placa ou Renavam
 * inteiros): a confirmacao veio do conjunto (trechos da placa e do chassi,
 * marca, modelo e ano). Cesar, 03/12/2026: "se isso tudo bater
 * nao e possivel, e confirmado". O texto padrao do confirmado ("completos ...
 * constam") seria falso aqui. A ligacao pelo motor tem nota propria.
 */
export function confirmadoPeloConjunto(p: { nivel?: unknown; evidencias?: unknown } | null | undefined): boolean {
  if (!p || p.nivel !== 'confirmado' || ligadoPeloMotor(p)) return false
  const ev = Array.isArray(p.evidencias) ? p.evidencias.map((e) => sem(String(e ?? ''))) : []
  return !ev.some((e) => e.includes('chassi completo igual') || e.includes('placa completa igual') || e.includes('renavam igual'))
}

/**
 * Texto da data do leilao no card. So le data ISO (aaaa-mm-dd...): o parser
 * leniente do Date transformava "2023" e "2023 (estimado)" em 01/01/2023, uma
 * data inventada (03/12/2026). Sem data ISO, outro texto volta como veio; sem
 * data nenhuma, o ano estimado ("2023 (estimado)") quando a passagem marca
 * ano_leilao_estimado. Registro da base parceira so com o ano tem titulo proprio.
 */
export function textoDataLeilao(p: { data_leilao?: unknown; ano_leilao?: unknown; ano_leilao_estimado?: unknown } | null | undefined): string | null {
  const bruta = String(p?.data_leilao ?? '').trim()
  // Ano antes de 1900 e data vazia de outro sistema ("0001-01-01"): sem data no card.
  const anoBruto = (bruta.match(/^(\d{4})-/) || bruta.match(/^\d{2}\/\d{2}\/(\d{4})/) || [])[1]
  const d = anoBruto && Number(anoBruto) < 1900 ? '' : bruta
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  if (d) return d
  const ano = String(p?.ano_leilao ?? '').trim()
  if (p?.ano_leilao_estimado === true && /^\d{4}$/.test(ano)) return `${ano} (estimado)`
  return null
}

/** Leiloeiro do edital de orgao. "Oficial designado" (placeholder antigo da API) vira null. */
export function leiloeiroValido(v: unknown): string | null {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim()
  if (!s || /^oficial designad[oa]$/i.test(sem(s))) return null
  return s
}

const DOMINIO = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/

/**
 * Casa que realizou o leilao de DETRAN (leiloes-api: casa_leilao.site/nome).
 * So o dominio, sem protocolo, www ou caminho; sem site valido, null.
 */
export function sanearCasaLeilao(v: unknown): { site: string; nome: string | null } | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const site = String(o.site ?? '').trim().toLowerCase()
    .replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '').replace(/\.$/, '')
  if (!DOMINIO.test(site)) return null
  const nome = String(o.nome ?? '').replace(/\s+/g, ' ').trim()
  return { site, nome: nome && sem(nome) !== site ? nome : null }
}

/** "Realizado por RJ Leilões (rjleiloes.com.br)" ou "Realizado por rjleiloes.com.br". */
export function textoCasaLeilao(v: unknown): string | null {
  const c = sanearCasaLeilao(v)
  if (!c) return null
  return c.nome ? `Realizado por ${c.nome} (${c.site})` : `Realizado por ${c.site}`
}
