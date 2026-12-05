import { temRestricaoNacional } from '../../shared/restricoes'
import { ehBaixaDeGravame } from '../../shared/restricao-detran-classe'
import { normalizarResposta, fonteNoPlano } from '../../shared/planos'
import { encrypt } from 'aes-bridge'
import { renavamDaResposta, ufDaResposta } from './detran-multas'
import { emVoo } from './tarefas-em-voo'
import { chaveDePlaca, gravarFonteCache, lerFonteCache, ttlDaFonte } from './fonte-cache'
import { FONTE_CACHE_HISTORICO } from './parceiro-historico-env'
import { pendenteAtivo, pendenteVencido } from '../../shared/fontes-relatorio'

// DETRAN estadual via Infosimples (comeca por SP: /detran/sp/debitos). Substitui
// o runner gov.br quebrado no relatorio PAGO. Traz multas, hodometro (vistorias),
// IPVA, licenciamento e restricoes. Uma chamada por pedido (cada uma custa
// ~R$0,28, ATE em erro de parametro), gated por UF SP e com cache no snapshot.
//
// O certificado depende da UF (DETRAN_UFS.cert): hoje SP e SC = e-CNPJ. Mandado criptografado: base64 do .pfx ->
// aes-bridge encrypt (AES-256-GCM) -> url-safe. A senha do pfx idem. O Infosimples
// decripta com a mesma ENC_KEY. Criptografado em runtime a cada chamada.

const BASE = 'https://api.infosimples.com/api/v2/consultas'

/** aes-bridge encrypt + url-safe (+ -> -, / -> _, sem =), como o Infosimples pede. */
export async function encriptarInfosimples(valor: string, encKey: string): Promise<string> {
  const cifrado = await encrypt(valor, encKey)
  return String(cifrado).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/**
 * Credencial mandada ao Infosimples por UF: certificado (e-CNPJ ou e-CPF) ou
 * login gov.br do Cesar (BA e DF usam a MESMA conta: NUXT_INFOSIMPLES_BA_*),
 * ou 'nenhum' (CE, PA, AM: so placa + renavam).
 */
export type CertInfosimples = 'ecnpj' | 'ecpf' | 'govbr_ba' | 'govbr_df' | 'govbr_ac' | 'govbr_rn' | 'nenhum'

/** UF que entra com o login gov.br (CPF+senha), nao com certificado. */
export function usaLoginGovbr(cert: string | null | undefined): boolean {
  return cert === 'govbr_ba' || cert === 'govbr_df' || cert === 'govbr_ac' || cert === 'govbr_rn'
}

function infosimplesConfig(cert: CertInfosimples = 'ecnpj') {
  const c = useRuntimeConfig() as any
  // Fallback pro process.env em runtime: o override automatico do Nuxt mapeia
  // infosimplesPkcs12B64 pra NUXT_INFOSIMPLES_PKCS12B64 (sem o _ antes do B64),
  // entao a env NUXT_INFOSIMPLES_PKCS12_B64 so chegava se existisse no BUILD.
  // O e-CPF e lido SO do process.env (NUXT_INFOSIMPLES_ECPF_PKCS12_B64/_PASS).
  const env = process.env
  const pkcs12B64 = cert === 'ecpf'
    ? String(env.NUXT_INFOSIMPLES_ECPF_PKCS12_B64 || '')
    : String(c.infosimplesPkcs12B64 || env.NUXT_INFOSIMPLES_PKCS12_B64 || env.NUXT_INFOSIMPLES_PKCS12B64 || '')
  const pkcs12Pass = cert === 'ecpf'
    ? String(env.NUXT_INFOSIMPLES_ECPF_PKCS12_PASS || '')
    : String(c.infosimplesPkcs12Pass || env.NUXT_INFOSIMPLES_PKCS12_PASS || '')
  return {
    token: String(c.infosimplesToken || env.NUXT_INFOSIMPLES_TOKEN || ''),
    encKey: String(c.infosimplesEncKey || env.NUXT_INFOSIMPLES_ENC_KEY || ''),
    pkcs12B64,
    pkcs12Pass,
  }
}

/**
 * Login gov.br do DETRAN-BA (CPF + senha do Cesar, NAO e certificado). A senha
 * vai em TEXTO PURO: criptografada o gov.br recusa (608) e cada recusa conta
 * como tentativa errada na conta dele. Lidas so do process.env.
 */
function loginBa() {
  return {
    cpf: String(process.env.NUXT_INFOSIMPLES_BA_CPF || '').replace(/\D/g, ''),
    senha: String(process.env.NUXT_INFOSIMPLES_BA_SENHA || ''),
  }
}

/** Credencial da UF presente? Sem ela a UF nao roda (fail-open). */
export function infosimplesConfigurado(cert: CertInfosimples = 'ecnpj'): boolean {
  if (cert === 'nenhum') return !!infosimplesConfig('ecnpj').token
  if (usaLoginGovbr(cert)) {
    const t = infosimplesConfig('ecnpj').token
    const l = loginBa()
    return !!(t && l.cpf && l.senha)
  }
  const c = infosimplesConfig(cert)
  return !!(c.token && c.encKey && c.pkcs12B64 && c.pkcs12Pass)
}

/** UF de registro do veiculo (do SENATRAN) e SP? A chamada so vale pra SP por ora. */
export function ehVeiculoSp(uf: string | null | undefined): boolean {
  return String(uf || '').trim().toUpperCase() === 'SP'
}

/** UFs com DETRAN via Infosimples: endpoint, marca no snapshot e fonte de custo. */
export const DETRAN_UFS = {
  // gate: 'sempre' = todo pedido da UF; 'renainf' = so quando o SENATRAN traz
  // indicadorMultaRenainf=true ou restricao nacional. Desde 13/out (decisao do
  // Cesar) TODAS as UFs sao 'sempre', como SP: caso KXK6G54 (MG, RENAINF false)
  // ficou sem bloco e o DETRAN-MG respondia "nada consta". 'renainf' segue
  // suportado em passaNoGateDetran. O backfill manual por token ignora o gate.
  SP: { path: 'detran/sp/debitos', cert: 'ecnpj', gate: 'sempre', fonte: 'detran_sp', fonteCusto: 'infosimples_detran_sp' },
  // SC aceitou o e-CNPJ (teste do Lead, 29/set): decisao final do Cesar. O
  // 'ecpf' segue suportado pra UF futura, mas nenhuma usa hoje.
  SC: { path: 'detran/sc/veiculo', cert: 'ecnpj', gate: 'sempre', fonte: 'detran_sc', fonteCusto: 'infosimples_detran_sc' },
  // MG exige o chassi alem de placa+renavam (vem do SENATRAN).
  // BA: login gov.br (CPF+senha), renavam sem placa. R$0,30 por chamada.
  // complemento: o /multas do BA so traz multas; licenciamento e IPVA vem do
  // /licenciamento (mesmo login, so renavam, R$0,30; teste JPQ6371, 09/out).
  BA: { path: 'detran/ba/multas', cert: 'govbr_ba', gate: 'sempre', fonte: 'detran_ba', fonteCusto: 'infosimples_detran_ba',
    complemento: { path: 'detran/ba/licenciamento', fonteCusto: 'infosimples_detran_ba_licenciamento' } },
  // complemento: o /infracoes so traz multas; IPVA e licenciamento vem do
  // /veiculo (e-CNPJ, placa + renavam, R$0,28, ~15 s; teste IWC7G10, 09/out).
  RS: { path: 'detran/rs/infracoes', cert: 'ecnpj', gate: 'sempre', fonte: 'detran_rs', fonteCusto: 'infosimples_detran_rs',
    complemento: { path: 'detran/rs/veiculo', fonteCusto: 'infosimples_detran_rs_veiculo' } },
  // MG: o DETRAN so traz o ANO do ultimo IPVA pago. IPVA em atraso sem valor
  // vai pra SEFAZ-MG com o documento do dono (CONSULTAS_COM_DOCUMENTO.MG).
  MG: { path: 'detran/mg/multas-descritivos', cert: 'ecnpj', gate: 'sempre', fonte: 'detran_mg', fonteCusto: 'infosimples_detran_mg', exigeChassi: true },
  // GO: e-CNPJ, placa+renavam. R$0,28 por chamada (teste do Lead, 30/set).
  GO: { path: 'detran/go/debitos', cert: 'ecnpj', gate: 'sempre', fonte: 'detran_go', fonteCusto: 'infosimples_detran_go' },
  // PR: e-CPF (NAO o e-CNPJ), so renavam (sem placa). R$0,24. A resposta e uma
  // LISTA (data[] = uma multa por item, pagas e em aberto), nao data[0].
  PR: { path: 'detran/pr/multas-descritivos', cert: 'ecpf', gate: 'sempre', fonte: 'detran_pr', fonteCusto: 'infosimples_detran_pr', semPlaca: true, dataLista: true },
  // DF: login gov.br (mesma conta do BA), placa+renavam. R$0,28.
  // DF: o IPVA e da Secretaria de Economia (SEFAZ-DF), nao do DETRAN: o
  // /debitos volta debitos_ipva vazio (caso PQH4374, 14/out). Complemento solto
  // /sefaz/df/ipva (so renavam, sem credencial, R$0,24, ~4 s) SEMPRE que o
  // DETRAN nao trouxer IPVA. 612 "nenhum registro" = nada em aberto no
  // exercicio. anos_anteriores deu 600 na Infosimples: nao mandamos.
  DF: { path: 'detran/df/debitos', cert: 'govbr_df', gate: 'sempre', fonte: 'detran_df', fonteCusto: 'infosimples_detran_df',
    ipvaSefaz: { path: 'sefaz/df/ipva', fonteCusto: 'infosimples_sefaz_df_ipva', timeoutS: 120, semCredencial: true, soRenavam: true, sempre: true } },
  // Sem credencial (so placa + renavam). CE R$0,20; PA e AM R$0,24.
  CE: { path: 'detran/ce/multas', cert: 'nenhum', gate: 'sempre', fonte: 'detran_ce', fonteCusto: 'infosimples_detran_ce' },
  // PA: /veiculo (13/out, decisao do Cesar) no lugar do /infracoes. O /infracoes
  // dava 620 em veiculo com bloqueio administrativo ("REGISTRO DE ESTELIONATO",
  // pedido OTX9I55) e so trazia multa; o /veiculo traz multas, IPVA,
  // licenciamento, situacao e restricoes. R$0,24, ~16 s. timeoutS: pedido do
  // Cesar (600 s na Infosimples; nosso abort fica 30 s acima).
  PA: { path: 'detran/pa/veiculo', cert: 'nenhum', gate: 'sempre', fonte: 'detran_pa', fonteCusto: 'infosimples_detran_pa', timeoutS: 600 },
  AM: { path: 'detran/am/multas', cert: 'nenhum', gate: 'sempre', fonte: 'detran_am', fonteCusto: 'infosimples_detran_am' },
  // PE: e-CNPJ, placa+renavam+chassi (os tres obrigatorios). R$0,28, LENTO (~40s).
  // ES: e-CNPJ, placa+renavam. R$0,28, LENTO (~46s).
  ES: { path: 'detran/es/veiculo', cert: 'ecnpj', gate: 'sempre', fonte: 'detran_es', fonteCusto: 'infosimples_detran_es' },
  PE: { path: 'detran/pe/extrato-geral', cert: 'ecnpj', gate: 'sempre', fonte: 'detran_pe', fonteCusto: 'infosimples_detran_pe', exigeChassi: true },
  // 06/out (spike): MA (R$0,24, ~2 min) e AC (login gov.br da mesma conta do
  // BA/DF, R$0,28, ~30 s) testados com veiculo real. AL, PI e RR so pela doc
  // da Infosimples (sem renavam pra testar): formato nao reconhecido vira
  // 'indisponivel' e loga so as CHAVES da resposta.
  MA: { path: 'detran/ma/multas', cert: 'nenhum', gate: 'sempre', fonte: 'detran_ma', fonteCusto: 'infosimples_detran_ma' },
  AC: { path: 'detran/ac/veiculo', cert: 'govbr_ac', gate: 'sempre', fonte: 'detran_ac', fonteCusto: 'infosimples_detran_ac' },
  // AL (14/out, caso ORK8004): /infracoes (multas com detalhe) + complemento
  // /veiculo (licenciamento por ano, roubo/furto, restricao de venda e o total
  // de infracoes, que vira RESERVA quando o /infracoes falha: 609 frequente) +
  // /sefaz/al/ipva so quando o /veiculo diz debitos_ipva = SIM (R$0,26, ~170 s:
  // roda solto depois do bloco gravado, nao segura a tela). /veiculo R$0,24.
  AL: { path: 'detran/al/infracoes', cert: 'nenhum', gate: 'sempre', fonte: 'detran_al', fonteCusto: 'infosimples_detran_al',
    complemento: { path: 'detran/al/veiculo', fonteCusto: 'infosimples_detran_al_veiculo' }, reservaPeloComplemento: true,
    ipvaSefaz: { path: 'sefaz/al/ipva', fonteCusto: 'infosimples_sefaz_al_ipva', timeoutS: 300 } },
  PI: { path: 'detran/pi/multas', cert: 'nenhum', gate: 'sempre', fonte: 'detran_pi', fonteCusto: 'infosimples_detran_pi' },
  RR: { path: 'detran/rr/debitos', cert: 'nenhum', gate: 'sempre', fonte: 'detran_rr', fonteCusto: 'infosimples_detran_rr' },
  // RO (14/out, teste real QTF0A93): so placa + renavam, R$0,26, LENTO (~157 s:
  // timeout 300 na Infosimples). Traz multas, restricoes e situacao; nao traz
  // IPVA nem licenciamento. AP e MS ficaram fora: API pausada pela Infosimples (615).
  // RN (14/out, real RPD2B20): login gov.br do Cesar (mesma conta do BA/DF/AC;
  // exigiu autorizar o portal do DETRAN-RN uma vez), placa + renavam, R$0,28,
  // ~55 s. Multas com o valor no debito do mesmo auto, licenciamento (ano e
  // data), restricao de venda, impedimentos e situacao.
  RN: { path: 'detran/rn/veiculo', cert: 'govbr_rn', gate: 'sempre', fonte: 'detran_rn', fonteCusto: 'infosimples_detran_rn' },
  RO: { path: 'detran/ro/veiculo', cert: 'nenhum', gate: 'sempre', fonte: 'detran_ro', fonteCusto: 'infosimples_detran_ro', timeoutS: 300 },
  // RJ (21/out/2026, Cesar): so RESTRICOES, pela "DETRAN / Restricoes (Unificada)"
  // (uf=RJ + placa + renavam + chassi, sem credencial). Multas e IPVA do RJ
  // exigem o CPF/CNPJ do proprietario: fora (LGPD). Teste real LMI1G50:
  // R$0,24, LENTO (~260 s): timeout 300 na Infosimples.
  RJ: { path: 'detran/restricoes', cert: 'nenhum', gate: 'sempre', fonte: 'detran_rj', fonteCusto: 'infosimples_detran_rj_restricoes', exigeChassi: true, timeoutS: 300, paramsExtra: { uf: 'RJ' }, soRestricoes: true },
} as const
export type UfDetran = keyof typeof DETRAN_UFS

/** UF (do SENATRAN) com consulta DETRAN disponivel? Devolve a UF normalizada ou null. */
export function ufDetranSuportada(uf: string | null | undefined): UfDetran | null {
  const u = String(uf || '').trim().toUpperCase()
  return u in DETRAN_UFS ? (u as UfDetran) : null
}

/** O SENATRAN acusou multa RENAINF? (indicador na raiz ou em `restricoes`) */
/**
 * Gate do DETRAN estadual: SP sempre; as demais com multa RENAINF OU qualquer
 * restricao no registro nacional (RDW7C71, 09/out: so RENAJUD e o DETRAN-SC
 * nao era chamado). O backfill por token ignora o gate.
 */
export function passaNoGateDetran(gate: string, response: any): boolean {
  if (gate === 'sempre') return true
  return temMultaRenainf(response) || temRestricaoNacional(normalizarResposta(response))
}

export function temMultaRenainf(response: any): boolean {
  const bruto = Array.isArray(response) ? response[0] : response
  return bruto?.indicadorMultaRenainf === true || bruto?.restricoes?.indicadorMultaRenainf === true
}

/** Chassi vindo da resposta paga do SENATRAN (o DETRAN-MG exige). */
export function chassiDaResposta(response: any): string | null {
  const bruto = Array.isArray(response) ? response[0] : response
  const c = String(bruto?.chassi ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return c.length >= 11 ? c : null
}

/**
 * Placa que vai pro DETRAN: a ATUAL do registro (SENATRAN) quando ela diverge
 * da do pedido. Caso CDR2189 (08/out): o cliente digitou a placa antiga, o
 * registro ja era Mercosul (CDR2B89) e o DETRAN-SP recusou (608). Placa do
 * registro fora do formato fica de fora: vale a do pedido, como antes.
 */
export function placaParaDetran(placaPedido: string, response: any): string {
  const bruto = Array.isArray(response) ? response[0] : response
  const doRegistro = String(bruto?.placa ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const doPedido = String(placaPedido || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(doRegistro) ? doRegistro : doPedido
}

/** Tira placa, numeros longos (renavam, CPF, CNPJ, chassi) e e-mail de um texto da Infosimples. */
export function semDadoPessoal(t: string): string {
  return String(t || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '<email>')
    .replace(/\b[A-HJ-NPR-Z0-9]{17}\b/gi, (m) => (/\d/.test(m) && /[A-Z]/i.test(m) ? '<chassi>' : m))
    .replace(/[A-Z]{3}-?\d[A-Z0-9]\d{2}/gi, '<placa>')
    .replace(/\d[\d.\/-]{7,}\d/g, '<num>')
}

/**
 * Motivo da recusa (code_message + errors), saneado e curto, pra guardar no
 * custo e no log quando code != 200. null em 200.
 */
export function detalheDaRecusa(res: Pick<ResultadoDetran, 'code' | 'codeMessage' | 'erros'>): string | null {
  if (res.code === 200) return null
  const partes = [res.codeMessage, ...(res.erros || [])].map((x) => String(x || '').trim()).filter(Boolean)
  const unicas = [...new Set(partes)]
  return unicas.length ? semDadoPessoal(unicas.join(' | ')).slice(0, 500) : null
}

export interface ResultadoDetran {
  code: number
  codeMessage: string
  preco: number
  data: any | null
  /** json.errors da Infosimples (ex.: 620 "O veículo consultado está protegido..."). */
  erros?: string[]
  /** Resposta de ERRO (sem data): code, code_message, errors e o header sem
   *  parametros/token. Vai pra premium_custos.bruto (caso ORK8004, 14/out). */
  erroBruto?: Record<string, any> | null
}

/** Header da Infosimples so com o que e seguro guardar (nunca parameters/token). */
const HEADER_SEGURO = ['api_version', 'api_version_full', 'product', 'service', 'client_name', 'price', 'billable', 'requested_at', 'elapsed_time_in_milliseconds', 'remote_ip_count', 'rate_limit']
export function erroBrutoDe(json: any, httpStatus?: number): Record<string, any> {
  const h = json?.header && typeof json.header === 'object' ? json.header : {}
  const header: Record<string, any> = {}
  for (const k of HEADER_SEGURO) if (h[k] !== undefined) header[k] = h[k]
  return {
    code: json?.code ?? httpStatus ?? null,
    code_message: json?.code_message ?? null,
    errors: Array.isArray(json?.errors) ? json.errors.map((e: any) => String(e)) : [],
    header,
  }
}

/** O que vai pra premium_custos.bruto: o data no sucesso, o erro saneado na falha. */
export function brutoDoResultado(res: ResultadoDetran): any {
  return res.data ?? res.erroBruto ?? null
}

/**
 * O PROPRIETARIO bloqueou a consulta publica do veiculo no DETRAN (achado
 * MES3261, DETRAN-SC: code 620 "O veículo consultado está protegido. Entre em
 * contato com o proprietário do veículo."). Nao e falha do sistema: a resposta
 * nao muda tentando de novo, e cada tentativa e cobrada (R$ 0,28). Vira status
 * final 'protegido', sem retry. Reconhece pelo texto, entao vale pra qualquer
 * UF que responder o mesmo.
 */
export function ehVeiculoProtegido(res: Pick<ResultadoDetran, 'code' | 'codeMessage' | 'erros'>): boolean {
  if (res.code !== 620) return false
  const texto = [res.codeMessage, ...(res.erros || [])].join(' ')
  return /protegid/i.test(texto)
}

/**
 * Consulta o DETRAN de uma UF no Infosimples. Devolve o code, o preco
 * (header.price, pra gravar o custo SEMPRE) e o data[0] cru. A resposta crua
 * inteira NAO e devolvida: no SC ela traz nome de proprietario/condutor (LGPD);
 * quem chama so ve o data[0], que vai direto pro parser de whitelist. Nao lanca:
 * erro de rede vira code=0/data=null (o chamador e fail-open).
 */
/** Infosimples tem ate 300 s; nos esperamos 330 s (roda depois da entrega). */
export const INFOSIMPLES_TIMEOUT_S = 300
export const ABORT_MS = 330_000
/** Codigos que valem 1 nova tentativa: 0 = abort/rede nosso, 605/609 = erro na origem. */
export const CODIGOS_RETRY = new Set([0, 605, 609])

/**
 * 612 da Infosimples = "a consulta nao retornou dados": a fonte respondeu e
 * NAO HA nada (sem multas, debitos ou registro). Regra do Cesar (21/out/2026):
 * nao e falha, vira bloco 'ok' com listas vazias e totais zero, com a frase da
 * fonte guardada ("Fonte informou: ..."). Cobrado igual (custo registrado).
 */
export const CODIGO_SEM_DADOS = 612

/** Frase da fonte num 612 ("Seu veículo não possui multas"), sem dado pessoal. */
export function mensagemDaFonte(res: Pick<ResultadoDetran, 'codeMessage' | 'erros'>): string | null {
  // So o texto da FONTE (errors). O code_message e o da Infosimples ("A
  // consulta nao retornou dados no site ou aplicativo de origem no qual a
  // automacao..."), que nao serve pra tela.
  const partes = (res.erros || []).map((x) => String(x || '').replace(/\s+/g, ' ').trim()).filter(Boolean)
  return partes.length ? semDadoPessoal(partes[0]).slice(0, 200) : null
}

/** Bloco de multas de um 612: tudo vazio e zero, com a frase da fonte. */
export function blocoSemDados(fonte: string, mensagem: string | null) {
  return {
    ...blocoSoMultas(fonte, []),
    multas_total_centavos: 0,
    licenciamento_centavos: 0,
    ipva_total_centavos: 0,
    ipva_itens: [] as IpvaItem[],
    multas_em_recurso: [] as any[],
    autuacoes_em_andamento: 0,
    autuacoes_itens: [] as any[],
    sem_dados_fonte: true,
    ...(mensagem ? { mensagem_fonte: mensagem } : {}),
  }
}
export const ESPERA_RETRY_MS = 20_000

export async function consultarDetranInfosimples(opts: {
  uf: UfDetran; placa: string; renavam: string; chassi?: string | null; path?: string; timeoutS?: number; semCredencial?: boolean; soRenavam?: boolean; semPlaca?: boolean; dataLista?: boolean
  /** Parametros desta chamada (SEFAZ-MG: cpf ou cnpj do dono). Vao so no corpo do POST: nunca em log nem no bruto. */
  parametros?: Record<string, string>
  /** Sem comprovante guardado na Infosimples (a pagina da SEFAZ-MG mostra o dono). */
  semComprovante?: boolean
}): Promise<ResultadoDetran> {
  // semPlaca/dataLista por chamada: servico de outro orgao com a credencial da
  // UF (DER-SP: so renavam, resposta em lista).
  const cfgUf: any = { ...DETRAN_UFS[opts.uf], ...(opts.timeoutS ? { timeoutS: opts.timeoutS } : {}), ...(opts.semPlaca ? { semPlaca: true } : {}), ...(opts.dataLista ? { dataLista: true } : {}) }
  // semCredencial: servico de outro orgao (ex.: SEFAZ-DF) que nao pede login
  // nem certificado; nunca mandamos a credencial do DETRAN pra ele.
  const certUf: CertInfosimples = opts.semCredencial ? 'nenhum' : cfgUf.cert
  const cfg = infosimplesConfig(usaLoginGovbr(certUf) || certUf === 'nenhum' ? 'ecnpj' : certUf)
  if (!infosimplesConfigurado(certUf)) return { code: 0, codeMessage: `infosimples nao configurado (${certUf})`, preco: 0, data: null }
  try {
    const body = new URLSearchParams({
      token: cfg.token,
      // Tempo que a Infosimples tem pra responder. TEM que ser menor que o
      // nosso abort (ABORT_MS): antes era 600 s aqui e 120 s la, e toda UF que
      // passava de 2 min virava 'indisponivel' (incidente 01-03/out).
      timeout: String(cfgUf.timeoutS ?? INFOSIMPLES_TIMEOUT_S),
      ignore_site_receipt: opts.semComprovante ? '1' : '0',
      // Renavam com 11 digitos (o SENATRAN as vezes manda sem os zeros a esquerda).
      renavam: String(opts.renavam).padStart(11, '0'),
    })
    if (certUf === 'govbr_ba') {
      // BA: login gov.br, sem placa, chassi vazio, senha em texto puro.
      const l = loginBa()
      body.set('chassi', '')
      body.set('login_cpf', l.cpf)
      body.set('login_senha', l.senha)
    } else if (certUf === 'govbr_df' || certUf === 'govbr_ac' || certUf === 'govbr_rn') {
      // DF e AC: placa + renavam + login gov.br (mesma conta do BA), senha em texto puro.
      const l = loginBa()
      body.set('placa', opts.placa)
      body.set('login_cpf', l.cpf)
      body.set('login_senha', l.senha)
    } else if (certUf === 'nenhum') {
      if (!opts.soRenavam) body.set('placa', opts.placa)
    } else {
      const [cert, pass] = await Promise.all([
        encriptarInfosimples(cfg.pkcs12B64, cfg.encKey),
        encriptarInfosimples(cfg.pkcs12Pass, cfg.encKey),
      ])
      body.set('pkcs12_cert', cert)
      body.set('pkcs12_pass', pass)
      if (!cfgUf.semPlaca) body.set('placa', opts.placa)
    }
    if (opts.chassi) body.set('chassi', String(opts.chassi).toUpperCase())
    // Parametros fixos da UF (RJ: a consulta unificada pede uf=RJ), so no
    // servico principal dela: outro servico da UF (nada consta do RJ) nao leva.
    const servicoPrincipal = !opts.path || opts.path === DETRAN_UFS[opts.uf].path
    if (servicoPrincipal) for (const [k, v] of Object.entries((cfgUf as any).paramsExtra || {})) body.set(k, String(v))
    for (const [k, v] of Object.entries(opts.parametros || {})) body.set(k, String(v))
    const res = await fetch(`${BASE}/${opts.path || DETRAN_UFS[opts.uf].path}`, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(cfgUf.timeoutS ? (cfgUf.timeoutS + 30) * 1000 : ABORT_MS),
    })
    const json: any = await res.json().catch(() => ({}))
    const code = Number(json?.code || res.status || 0)
    let dados: any = null
    if (cfgUf.dataLista) {
      // PR: a lista inteira. 612 = "a consulta nao retornou dados" = nenhuma
      // multa no DETRAN-PR, vira lista vazia (e cobrado igual).
      dados = Array.isArray(json?.data) ? json.data : (code === 612 ? [] : null)
    } else {
      dados = Array.isArray(json?.data) ? (json.data[0] ?? null) : null
    }
    return {
      code: cfgUf.dataLista && code === 612 ? 200 : code,
      codeMessage: String(json?.code_message || ''),
      preco: Number(json?.header?.price || 0),
      data: dados,
      erros: Array.isArray(json?.errors) ? json.errors.map((e: any) => String(e)) : [],
      erroBruto: dados == null ? erroBrutoDe(json, res.status) : null,
    }
  } catch (e: any) {
    return { code: 0, codeMessage: String(e?.message || e), preco: 0, data: null, erroBruto: { code: 0, code_message: String(e?.message || e), errors: [], header: {} } }
  }
}

/** Atalho do SP (mantido pro backfill/testes). */
export function consultarDetranSp(opts: { placa: string; renavam: string }): Promise<ResultadoDetran> {
  return consultarDetranInfosimples({ uf: 'SP', ...opts })
}

// ---------- Parser (puro, testavel) ----------

// Aceita number (2970.56), string decimal com ponto ("2970.56", como o
// Infosimples manda o multas_total) e formato BR ("R$ 2.970,56"). Tirar todos os
// pontos sem olhar o formato transformava "2970.56" em 297056.
export function moeda(v: any): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  let t = String(v ?? '').replace(/[^\d,.-]/g, '')
  if (!t) return 0
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.') // BR: 2.970,56
  else if (/\.\d{3}(\.|$)/.test(t) && !/\.\d{1,2}$/.test(t)) t = t.replace(/\./g, '') // 2.970 (milhar)
  const n = Number(t)
  return Number.isFinite(n) ? n : 0
}

// "27/12/2021" -> timestamp pra ordenar. Invalida -> 0.
function tsData(br: string | null | undefined): number {
  const m = String(br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/)
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime()
  // ISO ("2026-09-15T00:00:00", DETRAN-ES)
  const i = String(br || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return i ? new Date(Number(i[1]), Number(i[2]) - 1, Number(i[3])).getTime() : 0
}

function kmNumero(s: any): number | null {
  const m = String(s ?? '').match(/[\d.]+/)
  if (!m) return null
  const n = Number(m[0].replace(/\./g, ''))
  return Number.isFinite(n) ? n : null
}

// "exercicio 2020" -> 2020.
function anoDoExercicio(s: any): number | null {
  const m = String(s ?? '').match(/(\d{4})/)
  return m ? Number(m[1]) : null
}

/**
 * So mostra restricao que de fato consta. O DETRAN manda texto livre, as vezes
 * uma lista separada por virgula que mistura negativa e positiva:
 * "Nada consta" / "Não Consta Bloqueio Judicial - Renajud" -> null;
 * "NADA CONSTA, Consta Bloqueio Judicial - Renajud" -> "Consta Bloqueio Judicial - Renajud".
 */
export function restricaoConsta(v: any): string | null {
  const partes = String(v ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^(nada|n[aã]o)\s+consta\b/i.test(p))
  return partes.length ? partes.join(', ') : null
}

/** Um exercicio de IPVA em aberto, discriminado (lista igual as multas). */
export interface IpvaItem {
  ano: number | null
  vencimento: string | null
  valor_centavos: number
  /** Cota/parcela que a fonte informou ("8", "01", "89"). So informacao: nao entra em conta nenhuma. */
  cota?: string | null
}

/**
 * Item de IPVA de qualquer UF -> {ano, vencimento, valor_centavos}. Defensivo
 * (SP manda debitos_ipva[] sem shape documentado): ano de exercicio/ano/classe/
 * descricao ou do vencimento; valor do normalizado/atual/nominal. Sem valor -> null.
 */
export function ipvaItemGenerico(x: any): IpvaItem | null {
  if (!x || typeof x !== 'object') return null
  const isoBr = (v: any) => { const i = String(v ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/); return i ? `${i[3]}/${i[2]}/${i[1]}` : null }
  const venc = [x.normalizado_vencimento, x.data_vencimento, x.vencimento].map((v) => String(v ?? '').match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? isoBr(v)).find(Boolean) || null
  const ano = [x.exercicio, x.ano, x.classe, x.descricao].map((v) => { const m = String(v ?? '').match(/(19|20)\d{2}/); return m ? Number(m[0]) : null }).find((v) => v != null)
    ?? (venc ? Number(venc.slice(6)) : null)
  const brutos = [x.normalizado_valor_atual, x.valor_atual, x.normalizado_atual, x.atual, x.normalizado_valor, x.valor, x.normalizado_valor_nominal, x.valor_nominal, x.normalizado_nominal]
  const valor = brutos.map((v) => (typeof v === 'number' ? v : moeda(v))).find((v) => v > 0) || 0
  if (!(valor > 0)) return null
  const cota = String(x.cota ?? x.parcela ?? '').trim()
  return { ano, vencimento: venc, valor_centavos: Math.round(valor * 100), ...(cota ? { cota } : {}) }
}

/**
 * Lista de IPVA sem repeticao, pra exibir e somar.
 * 1. Mesmo exercicio, mesmo vencimento e mesmo valor = o mesmo debito, mesmo com
 *    cota diferente (SP, FGP0J33 23/out/2026: debitos_ipva com cota "8" e "2",
 *    iguais em tudo; a fonte diz ipva 2610.04 e a pagina somava R$ 5.220,08).
 *    Sem vencimento nao junta: parcelas do DF vem sem data e com o mesmo valor.
 * 2. Cota unica + parcelas do mesmo ano (DF, ORB7328: cotas 01 a 06 de 493,04 e
 *    a cota 89 de 2.958,24, que e a soma delas): sao duas formas de pagar o MESMO
 *    IPVA. Fica so a cota unica (marcada como "89", ou a que soma as outras).
 */
export function normalizarIpvaItens<T extends IpvaItem>(itens: T[]): T[] {
  const vistos = new Set<string>()
  const semRepetir = itens.filter((x) => {
    if (!x.vencimento) return true
    const k = `${x.ano ?? ''}|${x.vencimento}|${x.valor_centavos}`
    if (vistos.has(k)) return false
    vistos.add(k)
    return true
  })
  const porAno = new Map<string, T[]>()
  for (const x of semRepetir) porAno.set(String(x.ano ?? ''), [...(porAno.get(String(x.ano ?? '')) || []), x])
  const fora = new Set<T>()
  for (const [ano, doAno] of porAno) {
    if (!ano || doAno.length < 3) continue
    // Cota unica marcada pela fonte (DF: "89"): as outras cotas do ano saem,
    // mesmo quando a soma nao bate (na SEFAZ o valor vem com juros por cota).
    const marcada = doAno.find((x) => /^(89|[uú]nica)$/i.test(String(x.cota ?? '')))
    if (marcada) { doAno.filter((y) => y !== marcada && y.cota).forEach((y) => fora.add(y)); continue }
    for (const unica of doAno) {
      const resto = doAno.filter((y) => y !== unica)
      const soma = resto.reduce((a, y) => a + y.valor_centavos, 0)
      if (Math.abs(soma - unica.valor_centavos) <= resto.length) { resto.forEach((y) => fora.add(y)); break }
    }
  }
  return semRepetir.filter((x) => !fora.has(x))
}

/** Total do IPVA pela fonte; se a soma da lista diverge, vale a fonte e o fato vai pro log. */
function conferirTotalIpva(fonte: string, totalFonteCentavos: number, itens: IpvaItem[]): number {
  const soma = itens.reduce((a, x) => a + x.valor_centavos, 0)
  if (itens.length && soma !== totalFonteCentavos) {
    console.warn(`[detran] ${fonte}: IPVA total da fonte ${totalFonteCentavos} difere da soma dos itens ${soma} (vale a fonte)`)
  }
  return totalFonteCentavos
}

function ordenarIpva<T extends { ano: number | null }>(l: T[]): T[] {
  return l.sort((a, b) => (b.ano ?? 0) - (a.ano ?? 0))
}

export interface DetranMulta {
  auto: string | null
  descricao: string | null
  dataInfracao: string | null
  horaInfracao: string | null
  dataVencimento: string | null
  valor: number
  local: string | null
  municipio: string | null
  orgao: string | null
}

export interface DetranParsed {
  multas: { total: number; mensagem: string | null; itens: DetranMulta[] }
  hodometro: { leituras: { data: string; km: number }[]; suspeitaAdulteracao: boolean }
  ipva: { valor: number; mensagem: string | null; temDebito: boolean; itens: IpvaItem[] }
  licenciamento: { valor: number; mensagem: string | null; ultimoExercicio: number | null; atrasado: boolean; status: string | null }
  restricoes: { financeira: string | null; judiciaria: string | null; administrativa: string | null; tributaria: string | null; furto: string | null }
  temAlgo: boolean
}

/** Algum debito de licenciamento com vencimento ja passado? (item sem data nao prova atraso) */
function debitoLicenciamentoVencido(itens: any, hoje: Date): boolean {
  if (!Array.isArray(itens)) return false
  return itens.some((x: any) => {
    const venc = x?.data_vencimento ?? x?.vencimento ?? x?.normalizado_vencimento
    const t = tsData(venc)
    return t > 0 && t < hoje.getTime()
  })
}

/**
 * Modela o data[0] do Infosimples pro relatorio. Puro (sem rede), pra testar o
 * hodometro (dedupe + ordem + suspeita de adulteracao) e o licenciamento atrasado.
 * `hoje` injetavel pra teste deterministico (aceita Date ou so o ano).
 */
export function parsearDetranSp(data: any, hoje: Date | number = new Date()): DetranParsed {
  const d = data || {}
  const agora = typeof hoje === 'number' ? new Date(hoje, 0, 1) : hoje
  const anoAtual = agora.getFullYear()

  // Multas em aberto.
  const itens: DetranMulta[] = (Array.isArray(d.debitos_multas) ? d.debitos_multas : []).map((m: any) => ({
    auto: m?.auto_infracao ?? null,
    descricao: m?.descricao ?? null,
    dataInfracao: m?.data_infracao ?? null,
    horaInfracao: m?.hora_infracao ?? null,
    dataVencimento: m?.data_vencimento ?? null,
    valor: moeda(m?.valor),
    local: m?.local ?? null,
    municipio: m?.municipio ?? null,
    orgao: m?.orgao_autuador?.nome ?? null,
  }))
  const multasTotal = moeda(d.multas_total) || itens.reduce((s, i) => s + i.valor, 0)

  // Hodometro: dedupe (data+km iguais), ordena por data crescente. Suspeita se
  // uma leitura MAIS NOVA tem km MENOR que uma anterior (odometro nao anda pra tras).
  const vistas = (Array.isArray(d.vistorias) ? d.vistorias : [])
    .map((v: any) => ({ data: String(v?.data || ''), km: kmNumero(v?.km) }))
    .filter((v: any) => v.data && v.km != null) as { data: string; km: number }[]
  const chave = new Set<string>()
  const leituras = vistas
    .filter((v) => { const k = `${v.data}|${v.km}`; if (chave.has(k)) return false; chave.add(k); return true })
    .sort((a, b) => tsData(a.data) - tsData(b.data))
  let suspeitaAdulteracao = false
  for (let i = 1; i < leituras.length; i++) {
    if (leituras[i].km < leituras[i - 1].km) { suspeitaAdulteracao = true; break }
  }

  // IPVA: mostra o que vier (sem estimar). Debito se ha itens ou valor > 0.
  const ipvaValor = moeda(d.ipva)
  const ipvaTemDebito = ipvaValor > 0 || (Array.isArray(d.debitos_ipva) && d.debitos_ipva.length > 0)

  // Licenciamento: o calendario SP vence por final de placa (jul-dez), entao
  // exercicio = ano atual - 1 NAO prova atraso (em jan-jun todo carro em dia
  // esta assim). Atrasado so com debito de licenciamento JA vencido, ou com o
  // ultimo exercicio <= ano atual - 2 (mesmo com debito zerado: pode ter ido pra
  // divida ativa). Mesma regra do SC.
  const ultimoExercicio = anoDoExercicio(d.ultimo_licenciamento)
  const licVencido = debitoLicenciamentoVencido(d.debitos_licenciamento, agora)
  const licAtrasado = ultimoExercicio != null && (licVencido || ultimoExercicio <= anoAtual - 2)

  const restricoes = {
    financeira: restricaoConsta(d.restricao_financeira),
    judiciaria: restricaoConsta(d.restricao_judiciaria),
    administrativa: restricaoConsta(d.restricao_administrativa),
    tributaria: restricaoConsta(d.restricao_tributaria),
    furto: restricaoConsta(d.bloqueio_furto),
  }

  const temAlgo = itens.length > 0 || leituras.length > 0 || ipvaTemDebito || licAtrasado
    || Object.values(restricoes).some(Boolean)

  return {
    multas: { total: multasTotal, mensagem: d.multas_mensagem ?? null, itens },
    hodometro: { leituras, suspeitaAdulteracao },
    ipva: { valor: ipvaValor, mensagem: d.ipva_mensagem ?? null, temDebito: ipvaTemDebito, itens: ordenarIpva(normalizarIpvaItens((Array.isArray(d.debitos_ipva) ? d.debitos_ipva : []).map(ipvaItemGenerico).filter(Boolean) as IpvaItem[])) },
    licenciamento: {
      valor: moeda(d.licenciamento_valor),
      mensagem: d.licenciamento_mensagem ?? null,
      ultimoExercicio,
      atrasado: licAtrasado,
      status: d.status_licenciamento ?? null,
    },
    restricoes,
    temAlgo,
  }
}

// "04/07/2022" -> "2022-07-04" (a UI do relatorio formata a partir de ISO).
function brParaIso(br: string | null | undefined): string | null {
  const m = String(br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

/**
 * Data do licenciamento no DETRAN -> ISO (licenciamento_em). Aceita "3/4/2024"
 * (MG) e texto com a data no meio ("2026 em 08/07/2026 através do CRV", ES).
 * E a data em que o veiculo foi LICENCIADO na UF (a relatorio mostra
 * "licenciado em"); nenhum endpoint traz a data do pagamento em si. SP, SC,
 * BA, GO e as demais nao informam data.
 */
export function dataLicenciamentoIso(v: any): string | null {
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (!m) return null
  const [dd, mm] = [Number(m[1]), Number(m[2])]
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return null
  return `${m[3]}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`
}

/**
 * Mapeia o DETRAN parseado pro MESMO shape que a secao "Multas e débitos" do
 * relatorio ja consome (total + breakdown + hodometro com deteccao de regressao).
 * Assim a UI existente e reusada; os campos extras do Infosimples (itens de multa,
 * licenciamento atrasado, restricoes) vao junto pra os blocos novos.
 */
export function detranParaMultas(parsed: DetranParsed) {
  return {
    status: 'ok' as const,
    fonte: 'detran_sp',
    multas_total_centavos: Math.round(parsed.multas.total * 100),
    licenciamento_centavos: Math.round(parsed.licenciamento.valor * 100),
    // Total da FONTE (ipva / normalizado_ipva), nunca a soma dos itens.
    ipva_total_centavos: conferirTotalIpva('detran_sp', Math.round(parsed.ipva.valor * 100), parsed.ipva.itens),
    // IPVA discriminado por exercicio (quando o SP manda itens).
    ipva_itens: parsed.ipva.itens,
    hodometro: parsed.hodometro.leituras.map((l) => ({ data: brParaIso(l.data), km: l.km })),
    hodometro_suspeito: parsed.hodometro.suspeitaAdulteracao,
    // Extras do Infosimples (blocos novos na secao):
    multas_itens: parsed.multas.itens,
    // Ano do ultimo licenciamento quando esta atrasado (exercicio < ano atual),
    // mesmo com debito zerado; null quando em dia.
    licenciamento_atrasado_ano: parsed.licenciamento.atrasado ? parsed.licenciamento.ultimoExercicio : null,
    // Ultimo exercicio licenciado (a UI mostra "Último: X" neutro quando nao e o ano atual e nao ha atraso).
    ultimo_licenciamento_ano: parsed.licenciamento.ultimoExercicio,
    restricoes_detran: Object.entries(parsed.restricoes)
      .filter(([, v]) => !!v)
      .map(([tipo, texto]) => ({ tipo, texto })),
  }
}

// ---------- DETRAN-SC (/detran/sc/veiculo) ----------
//
// LGPD: a resposta do SC traz nome_proprietario_atual, nome_proprietario_anterior,
// nome_principal_condutor, ultimo_processo.interessado, nomes (mascarados) no
// texto do SNG e um site_receipt com o comprovante inteiro. O parser e uma
// WHITELIST: monta o bloco so com os campos abaixo, nunca espalha o objeto cru.
// Nada disso chega no snapshot, no cache ou em log.

function dataHoraBr(s: any): { data: string | null; hora: string | null } {
  const m = String(s || '').match(/(\d{2}\/\d{2}\/\d{4})(?:\s+(\d{2}:\d{2}))?/)
  return { data: m ? m[1] : null, hora: m && m[2] ? m[2] : null }
}

/** "Registro de ... informado por B**** em 29/09/2026 às 16h08min para I**** F****" -> sem os nomes. */
export function limparTextoSng(s: any): string | null {
  let t = String(s ?? '').trim()
  if (!t) return null
  t = t.replace(/\s+para\s+.*$/i, '') // "para <comprador>" (sempre no fim)
  t = t.replace(/\s+por\s+.*?(?=\s+em\s+\d{2}\/\d{2}\/\d{4}|$)/i, '') // "por <agente>"
  t = t.replace(/\s+às\s+\d{1,2}h\d{0,2}(min)?/i, '')
  return t.trim() || null
}

function classeDoDebito(classe: string): 'ipva' | 'licenciamento' | 'seguro' | 'multa' {
  const c = classe.toLowerCase()
  if (/\bipva\b/.test(c)) return 'ipva'
  if (/licenciamento/.test(c)) return 'licenciamento'
  if (/dpvat|seguro|taxa/.test(c)) return 'seguro'
  return 'multa'
}

/**
 * Modela o data[0] do DETRAN-SC no MESMO shape normalizado do SP (a secao
 * "Multas e débitos" do relatorio consome os dois). SC nao traz vistorias/km.
 * `hoje` injetavel pra teste deterministico.
 */
export function parsearDetranSc(data: any, hoje: Date = new Date()) {
  const d = data || {}
  const veic = d.dados_do_veiculo || {}
  const debitos: any[] = Array.isArray(d.debitos?.debitos) ? d.debitos.debitos : []
  const valorDebito = (x: any) => moeda(x?.normalizado_valor_atual ?? x?.valor_atual ?? x?.normalizado_valor_nominal ?? x?.valor_nominal)
  const hojeTs = hoje.getTime()

  const porClasse = { ipva: [] as any[], licenciamento: [] as any[], seguro: [] as any[], multa: [] as any[] }
  for (const x of debitos) porClasse[classeDoDebito(String(x?.classe || ''))].push(x)
  const soma = (l: any[]) => l.reduce((acc, x) => acc + valorDebito(x), 0)

  // Multas em aberto (multas[]), com o vencimento do debito que carrega o auto.
  const multasArr: any[] = Array.isArray(d.multas) ? d.multas : []
  const itens: DetranMulta[] = multasArr.map((m: any) => {
    const { data: dataInfracao, hora } = dataHoraBr(m?.local_data_hora_multa)
    const auto = m?.num_auto ? String(m.num_auto) : null
    const deb = auto ? porClasse.multa.find((x) => String(x?.classe || '').includes(auto)) : null
    return {
      auto,
      descricao: m?.descricao ?? null,
      dataInfracao,
      horaInfracao: hora,
      dataVencimento: deb?.vencimento ?? null,
      valor: moeda(m?.valor_multa),
      local: m?.local_complemento ?? null,
      municipio: null,
      orgao: null,
    }
  })
  const multasTotal = soma(porClasse.multa) || itens.reduce((acc, i) => acc + i.valor, 0)

  // Licenciamento atrasado: so quando ha debito de licenciamento JA vencido (o
  // calendario de SC e por placa; um exercicio anterior sozinho nao prova atraso),
  // ou quando o ultimo licenciado ficou 2+ anos pra tras.
  const licenciadoAno = anoDoExercicio(veic.licenciado)
  const licVencido = porClasse.licenciamento.some((x) => { const t = tsData(x?.vencimento); return t > 0 && t < hojeTs })
  const anoAtual = hoje.getFullYear()
  const licAtrasadoAno = licenciadoAno != null && (licVencido || licenciadoAno <= anoAtual - 2) ? licenciadoAno : null
  const licVenc = porClasse.licenciamento.map((x) => x?.vencimento).filter(Boolean).sort((a: string, b: string) => tsData(a) - tsData(b))[0] || null

  const restricoes: { tipo: string; texto: string }[] = []
  const r = veic.restricoes
  for (const t of (Array.isArray(r) ? r : [r])) { const v = restricaoConsta(t); if (v) restricoes.push({ tipo: 'administrativa', texto: v }) }
  const venda = String(veic.restricao_venda ?? '').trim()
  if (venda && !/^sem\s+(gravame|restri)/i.test(venda) && restricaoConsta(venda)) restricoes.push({ tipo: 'financeira', texto: venda })
  for (const t of (Array.isArray(veic.pendencias_financeiras_sng) ? veic.pendencias_financeiras_sng : [])) {
    const v = limparTextoSng(t); if (v) restricoes.push({ tipo: ehBaixaDeGravame({ tipo: 'sng', texto: v }) ? 'baixa' : 'sng', texto: v })
  }
  const situacao = String(veic.situacao ?? '').trim()
  if (situacao && !/em\s+circula/i.test(situacao)) restricoes.push({ tipo: 'situacao', texto: situacao })
  const divida: any[] = Array.isArray(d.divida_ativa) ? d.divida_ativa : []
  if (divida.length) restricoes.push({ tipo: 'divida_ativa', texto: `Consta dívida ativa (${divida.length} ${divida.length === 1 ? 'registro' : 'registros'})` })

  // Infracoes JA notificadas/pagas (historico_infracoes_notificadas) e recursos
  // NAO entram (credenciamento SERPRO, 01/out): so infracao em aberto.

  return {
    status: 'ok' as const,
    fonte: 'detran_sc',
    multas_total_centavos: Math.round(multasTotal * 100),
    licenciamento_centavos: Math.round(soma(porClasse.licenciamento) * 100),
    licenciamento_venc: brParaIso(licVenc),
    ipva_total_centavos: Math.round(soma(porClasse.ipva) * 100),
    // IPVA discriminado: "IPVA (Cota Unica) 2026" -> ano, vencimento, valor.
    ipva_itens: ordenarIpva(porClasse.ipva.map(ipvaItemGenerico).filter(Boolean) as IpvaItem[]),
    hodometro: [] as { data: string | null; km: number }[],
    hodometro_suspeito: false,
    multas_itens: itens,
    licenciamento_atrasado_ano: licAtrasadoAno,
    ultimo_licenciamento_ano: licenciadoAno,
    restricoes_detran: restricoes,
  }
}

// ---------- DETRAN-MG (/detran/mg/multas-descritivos) ----------
//
// Whitelist igual ao SC. NUNCA grava html_url das multas,
// impedimentos_e_restricoes_url nem site_receipt: sao links temporarios do
// storage do Infosimples (e podem carregar dado pessoal).

function anoDe(s: any): number | null {
  const m = String(s ?? '').match(/(19|20)\d{2}/)
  return m ? Number(m[0]) : null
}

/**
 * Modela o data[0] do DETRAN-MG no shape normalizado. MG nao traz valor de IPVA
 * nem de licenciamento (so o ANO pago/licenciado) nem km. ROUBO/FURTO em
 * impedimentos_e_restricoes vira alerta (texto literal do DETRAN-MG, sem afirmar
 * que o carro e roubado).
 */
export function parsearDetranMg(data: any, hoje: Date = new Date()) {
  const d = data || {}
  const anoAtual = hoje.getFullYear()
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t || null }

  const multasArr: any[] = Array.isArray(d.multas) ? d.multas : []
  const itens: DetranMulta[] = multasArr.map((m: any) => ({
    auto: texto(m?.ait),
    descricao: texto(m?.descricao),
    dataInfracao: texto(m?.data),
    horaInfracao: texto(m?.hora),
    dataVencimento: null,
    valor: typeof m?.normalizado_valor === 'number' ? m.normalizado_valor : moeda(m?.valor),
    local: texto(m?.local),
    municipio: texto(m?.municipio),
    orgao: texto(m?.orgao),
  }))
  const multasTotal = itens.reduce((acc, i) => acc + i.valor, 0)

  // Licenciamento: so o ano ("VEICULO LICENCIADO PARA O ANO 2024" / data 3/4/2024).
  // Sem debito vencido conhecido, atrasado = exercicio <= ano atual - 2.
  const licAno = anoDe(d.situacao_licenciamento) ?? anoDe(d.data_licenciamento)
  const licAtrasadoAno = licAno != null && licAno <= anoAtual - 2 ? licAno : null

  const restricoes: { tipo: string; texto: string }[] = []
  const imped = texto(d.impedimentos_e_restricoes)
  const rouboFurto = !!imped && /roubo|furto/i.test(imped)
  if (imped && !rouboFurto && restricaoConsta(imped)) restricoes.push({ tipo: 'administrativa', texto: imped })
  const recuperado = texto(d.mensagem_veiculo_recuperado)
  if (recuperado) restricoes.push({ tipo: 'recuperado', texto: recuperado })

  const autuacoes: any[] = Array.isArray(d.autuacoes) ? d.autuacoes : []

  return {
    status: 'ok' as const,
    fonte: 'detran_mg',
    multas_total_centavos: Math.round(multasTotal * 100),
    licenciamento_centavos: null as number | null,
    ipva_total_centavos: null as number | null,
    ipva_pago_ano: anoDe(d.ipva_pago),
    hodometro: [] as { data: string | null; km: number }[],
    hodometro_suspeito: false,
    multas_itens: itens,
    licenciamento_atrasado_ano: licAtrasadoAno,
    ultimo_licenciamento_ano: licAno,
    licenciamento_em: dataLicenciamentoIso(d.data_licenciamento),
    restricoes_detran: restricoes,
    // Destaque vermelho no bloco. Texto fixo, factual, citando a fonte.
    alerta_roubo_furto: rouboFurto ? 'Restrição informada pelo DETRAN-MG: roubo/furto' : null,
    autuacoes_em_andamento: autuacoes.length,
    autuacoes_itens: autuacoesItens(autuacoes),
  }
}

// ---------- DETRAN-BA (/detran/ba/multas) ----------
//
// Whitelist: NUNCA grava `proprietario` (nome do dono), os PDFs
// (extrato_infracoes_pdf_url, extrato_infracoes_tramitacao_pdf_url) nem o
// site_receipt. BA nao traz IPVA, licenciamento nem km.

/**
 * Modela o data[0] do DETRAN-BA: infracoes[] casadas com infracoes_detalhes[]
 * (numero_controle = codigo_controle) pra AIT, vencimento e municipio;
 * infracoes_tramitacao[] = em andamento (contagem).
 */
export function parsearDetranBa(data: any) {
  const d = data || {}
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t || null }
  const detalhes: any[] = Array.isArray(d.infracoes_detalhes) ? d.infracoes_detalhes : []
  const porControle = new Map(detalhes.map((x: any) => [String(x?.codigo_controle ?? ''), x]))

  const infracoes: any[] = Array.isArray(d.infracoes) ? d.infracoes : []
  const itens: DetranMulta[] = infracoes.map((m: any) => {
    const det: any = porControle.get(String(m?.numero_controle ?? '')) || {}
    return {
      auto: texto(det.ait),
      descricao: texto(m?.descricao) || texto(det.descricao),
      dataInfracao: texto(m?.data) || texto(det.data_hora_infracao),
      horaInfracao: null,
      dataVencimento: texto(det.data_vencimento),
      valor: typeof m?.normalizado_valor === 'number' ? m.normalizado_valor : moeda(m?.valor),
      local: texto(m?.local) || texto(det.local),
      municipio: texto(det.municipio),
      orgao: texto(m?.orgao_autuador) || texto(det.orgao_autuador),
    }
  })
  const tramitacao: any[] = Array.isArray(d.infracoes_tramitacao) ? d.infracoes_tramitacao : []

  return {
    status: 'ok' as const,
    fonte: 'detran_ba',
    multas_total_centavos: Math.round(itens.reduce((acc, i) => acc + i.valor, 0) * 100),
    licenciamento_centavos: null as number | null,
    ipva_total_centavos: null as number | null,
    hodometro: [] as { data: string | null; km: number }[],
    hodometro_suspeito: false,
    multas_itens: itens,
    licenciamento_atrasado_ano: null as number | null,
    restricoes_detran: [] as { tipo: string; texto: string }[],
    autuacoes_em_andamento: tramitacao.length,
    autuacoes_itens: autuacoesItens(tramitacao),
  }
}

/**
 * Complemento do BA (/detran/ba/licenciamento): taxas de licenciamento e IPVA
 * em aberto. Fonte: `valores_atualizados` (um item por exercicio, valor ja
 * atualizado) e, se faltar, o "Licenciamento atual"/"IPVA atual" de
 * `licenciamento[]`. Multas ficam com o /multas (que traz o auto de cada uma).
 * Whitelist: nunca grava proprietario, html_url nem site_receipt.
 */
export interface ComplementoDetran {
  licenciamento_centavos: number | null
  licenciamento_atrasado_ano: number | null
  licenciamento_exercicios: { ano: number; centavos: number }[]
  ipva_total_centavos: number | null
  /** IPVA sem multa/juros, quando a fonte separa (RS). */
  ipva_original_centavos?: number | null
  /** Multas com juros/correcao, como o DETRAN cobra hoje (BA). */
  multas_atualizado_centavos?: number | null
  /** Total a pagar segundo o proprio DETRAN (BA). Vira o "Para regularizar". */
  total_detran_centavos?: number | null
  /** Ultimo exercicio licenciado e a data (RS /veiculo). */
  ultimo_licenciamento_ano?: number | null
  licenciamento_em?: string | null
  /** AL /veiculo: restricoes, alerta de roubo/furto, total de infracoes (reserva) e IPVA pendente (vai pra SEFAZ). */
  restricoes_detran?: { tipo: string; texto: string }[]
  alerta_roubo_furto?: string | null
  multas_reserva_centavos?: number | null
  ipva_pendente?: boolean
}

/**
 * Complemento do AL (/detran/al/veiculo, placa + renavam, R$0,24; real
 * ORK8004, 14/out): debitos_anuais[] = licenciamento+vistoria por exercicio EM
 * ABERTO; debitos_eventuais.infracoes = total das infracoes (sem detalhe);
 * debitos_ipva "SIM" sem valor (o valor vem da SEFAZ). Nunca le proprietario.
 */
export function parsearVeiculoAl(data: any, hoje: Date = new Date()): ComplementoDetran | null {
  const d = data || {}
  const deb = d.debitos && typeof d.debitos === 'object' ? d.debitos : null
  const ig = d.informacoes_gerais && typeof d.informacoes_gerais === 'object' ? d.informacoes_gerais : {}
  if (!deb && !Object.keys(ig).length) return null
  const num = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : moeda(v))
  const anuais = (Array.isArray(deb?.debitos_anuais) ? deb.debitos_anuais : [])
    .map((x: any) => ({ ano: anoDe(x?.ano), centavos: Math.round((num(x?.normalizado_licenciamento_vistoria ?? x?.licenciamento_vistoria) + num(x?.normalizado_seguro ?? x?.seguro)) * 100) }))
    .filter((x: any) => x.ano != null && x.centavos > 0)
    .sort((a: any, b: any) => a.ano - b.ano)
  const anoAtual = hoje.getFullYear()
  const primeiroAberto = anuais.length ? anuais[0].ano : null
  const ultimoLicenciado = primeiroAberto != null ? primeiroAberto - 1 : null
  const ev = deb?.debitos_eventuais && typeof deb.debitos_eventuais === 'object' ? deb.debitos_eventuais : {}
  const restricoes: { tipo: string; texto: string }[] = []
  const t = (v: any) => String(v ?? '').replace(/\s+/g, ' ').trim()
  const venda = t(ig.restricao_venda)
  if (venda && !/^sem\b/i.test(venda) && !/^n[aã]o$/i.test(venda)) restricoes.push({ tipo: 'financeira', texto: venda.slice(0, 120) })
  if (/^sim/i.test(t(ig.comunicacao_de_venda))) restricoes.push({ tipo: 'cadastro', texto: 'Comunicação de venda registrada no DETRAN-AL' })
  const roubo = t(ig.roubo_furto)
  return {
    licenciamento_centavos: anuais.reduce((a: number, x: any) => a + x.centavos, 0),
    licenciamento_atrasado_ano: primeiroAberto != null && primeiroAberto < anoAtual ? ultimoLicenciado : null,
    licenciamento_exercicios: anuais.map((x: any) => ({ ano: x.ano, centavos: x.centavos })),
    ultimo_licenciamento_ano: ultimoLicenciado,
    ipva_total_centavos: null,
    restricoes_detran: restricoes,
    alerta_roubo_furto: roubo && !/^n[aã]o$|nada consta/i.test(roubo) ? 'Restrição informada pelo DETRAN-AL: roubo/furto' : null,
    multas_reserva_centavos: Math.round(num(ev.normalizado_infracoes ?? ev.infracoes) * 100),
    ipva_pendente: /^sim/i.test(t(ev.debitos_ipva)),
  }
}

/**
 * SEFAZ-AL (/sefaz/al/ipva, R$0,26, ~170 s; real ORK8004): so o exercicio
 * atual. parcelamento[] = em aberto (valor_total com multa e juros);
 * pagamento[] = ja pago. Devolve os itens de IPVA (vazio = nada em aberto).
 */
/**
 * SEFAZ-DF (/sefaz/df/ipva, so renavam): debitos[] {ano, cota, valor_principal,
 * valor_juros, valor_multa, valor_outros, valor_total, boleto_pdf_url}. Nunca
 * le razao_social nem boleto. Sem debitos[] = nada em aberto.
 */
export function parsearIpvaSefazDf(data: any): IpvaItem[] | null {
  const lista = Array.isArray(data) ? data : data ? [data] : []
  if (!lista.length) return []
  const itens: IpvaItem[] = []
  for (const d of lista) {
    for (const x of (Array.isArray(d?.debitos) ? d.debitos : [])) {
      const v = typeof x?.normalizado_valor_total === 'number' ? x.normalizado_valor_total : moeda(x?.valor_total)
      const cota = String(x?.cota ?? '').trim()
      if (v > 0) itens.push({ ano: anoDe(x?.ano), vencimento: String(x?.vencimento || x?.data_vencimento || '').match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? null, valor_centavos: Math.round(v * 100), ...(cota ? { cota } : {}) })
    }
  }
  return ordenarIpva(normalizarIpvaItens(itens))
}

export function parsearIpvaSefazAl(data: any): IpvaItem[] | null {
  const lista = Array.isArray(data) ? data : data ? [data] : []
  if (!lista.length) return null
  const itens: IpvaItem[] = []
  for (const d of lista) {
    if (!d || typeof d !== 'object' || !('parcelamento' in d || 'ipva_total' in d)) continue
    const ano = anoDe(d.exercicio)
    for (const p of (Array.isArray(d.parcelamento) ? d.parcelamento : [])) {
      const v = typeof p?.normalizado_valor_total === 'number' ? p.normalizado_valor_total : moeda(p?.valor_total)
      if (v > 0) itens.push({ ano, vencimento: String(p?.vencimento || '').match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? null, valor_centavos: Math.round(v * 100) })
    }
  }
  return itens
}

export function parsearLicenciamentoBa(data: any, hoje: Date = new Date()): ComplementoDetran | null {
  const d = data || {}
  const atualizados: any[] = Array.isArray(d.valores_atualizados) ? d.valores_atualizados : []
  const resumo: any[] = Array.isArray(d.licenciamento) ? d.licenciamento : []
  if (!atualizados.length && !resumo.length) return null
  const valor = (x: any) => (typeof x?.normalizado_valor === 'number' ? x.normalizado_valor : moeda(x?.valor))
  const centavos = (v: number) => Math.round(v * 100)

  const exercicios = atualizados
    .filter((x) => /licenciamento/i.test(String(x?.descricao ?? '')) && valor(x) > 0)
    .map((x) => ({ ano: Number(String(x?.ano_referencia ?? '').trim()) || 0, centavos: centavos(valor(x)) }))
    .filter((x) => x.ano > 1900)
    .sort((a, b) => a.ano - b.ano)
  const ipvaAtualizados = atualizados.filter((x) => /ipva/i.test(String(x?.descricao ?? '')) && valor(x) > 0)

  const doResumo = (re: RegExp) => resumo.find((x) => re.test(String(x?.descricao ?? '')))
  let licCent = exercicios.reduce((a, x) => a + x.centavos, 0)
  if (!exercicios.length) {
    const atual = doResumo(/^licenciamento/i)
    licCent = atual ? centavos(valor(atual)) : 0
  }
  let ipvaCent = ipvaAtualizados.reduce((a, x) => a + centavos(valor(x)), 0)
  if (!ipvaAtualizados.length) {
    const ipva = doResumo(/^ipva/i)
    ipvaCent = ipva ? centavos(valor(ipva)) : 0
  }
  // Exercicio anterior ao corrente ainda em aberto = licenciamento atrasado.
  // O relatorio le licenciamento_atrasado_ano como "ultimo exercicio
  // licenciado": e o ano ANTES do primeiro em aberto.
  const atrasados = exercicios.filter((x) => x.ano < hoje.getFullYear())
  // Multas atualizadas (com juros) e o total do proprio DETRAN: o relatorio
  // nao pode somar o valor original e dizer um total menor do que o DETRAN cobra.
  const multasAtualizadas = atualizados.filter((x) => /multa/i.test(String(x?.descricao ?? '')) && valor(x) > 0)
  const totalDetran = atualizados.find((x) => /valor total/i.test(String(x?.descricao ?? '')))
  return {
    licenciamento_centavos: licCent,
    licenciamento_atrasado_ano: atrasados.length ? atrasados[0].ano - 1 : null,
    licenciamento_exercicios: exercicios,
    ipva_total_centavos: ipvaCent,
    multas_atualizado_centavos: multasAtualizadas.length ? multasAtualizadas.reduce((a, x) => a + centavos(valor(x)), 0) : null,
    total_detran_centavos: totalDetran && valor(totalDetran) > 0 ? centavos(valor(totalDetran)) : null,
  }
}

/**
 * Complemento do RS (/detran/rs/veiculo, e-CNPJ, placa + renavam, R$0,28;
 * teste IWC7G10, 09/out): IPVA por exercicio (pendente com multa e juros) e
 * licenciamento (ultimo exercicio e validade). Multas seguem do /infracoes.
 * Whitelist: nunca grava proprietario, nome em restricoes nem site_receipt.
 */
export function parsearVeiculoRs(data: any, hoje: Date = new Date()): ComplementoDetran | null {
  const d = data || {}
  const ipvas: any[] = Array.isArray(d.ipva) ? d.ipva : []
  if (!ipvas.length && d.exercicio_ultimo_licenciamento == null && !d.licenciamento_valido_ate) return null
  const centavos = (v: any) => Math.round((typeof v === 'number' ? v : moeda(v)) * 100)
  const pendentes = ipvas.filter((x) => /pendente|d[ií]vida ativa(?!.*(liquidad|conclu))/i.test(String(x?.situacao ?? '')))
  const atualizado = (x: any) => {
    const deb: any[] = Array.isArray(x?.debitos) ? x.debitos : []
    const comJuros = deb.reduce((a, y) => a + centavos(y?.valor_total_com_desconto ?? y?.valor ?? 0), 0)
    return comJuros > 0 ? comJuros : centavos(x?.valor)
  }
  const ipvaAtual = pendentes.reduce((a, x) => a + atualizado(x), 0)
  const ipvaOriginal = pendentes.reduce((a, x) => a + centavos(x?.valor), 0)

  const validoAte = tsData(d.licenciamento_valido_ate)
  const ultimo = Number(d.exercicio_ultimo_licenciamento) || null
  const vencido = validoAte > 0 && validoAte < hoje.getTime()
  return {
    licenciamento_centavos: vencido ? centavos(d.valor_licenciamento) : 0,
    licenciamento_atrasado_ano: vencido ? ultimo : null,
    licenciamento_exercicios: [],
    ultimo_licenciamento_ano: ultimo,
    licenciamento_em: dataLicenciamentoIso(d.data_ultimo_licenciamento),
    ipva_total_centavos: ipvaAtual,
    ipva_original_centavos: ipvaOriginal !== ipvaAtual ? ipvaOriginal : null,
  }
}

/** Parser do complemento por UF. */
function parsearComplemento(uf: UfDetran, data: any): ComplementoDetran | null {
  if (uf === 'BA') return parsearLicenciamentoBa(data)
  if (uf === 'RS') return parsearVeiculoRs(data)
  if (uf === 'AL') return parsearVeiculoAl(data)
  return null
}

/** Junta o complemento (licenciamento/IPVA) ao bloco de multas da UF. */
export function juntarComplemento(bloco: any, comp: ComplementoDetran | null): any {
  if (!comp) return bloco
  const out: any = {
    ...bloco,
    licenciamento_centavos: comp.licenciamento_centavos,
    licenciamento_atrasado_ano: comp.licenciamento_atrasado_ano,
    licenciamento_exercicios: comp.licenciamento_exercicios,
    ipva_total_centavos: comp.ipva_total_centavos,
    complemento_ok: true,
  }
  if (comp.ipva_original_centavos != null) out.ipva_original_centavos = comp.ipva_original_centavos
  if (comp.ultimo_licenciamento_ano != null) out.ultimo_licenciamento_ano = comp.ultimo_licenciamento_ano
  if (comp.licenciamento_em) out.licenciamento_em = comp.licenciamento_em
  // Atualizado so vale se for MAIOR que o original das multas (senao e outra coisa).
  if (comp.multas_atualizado_centavos != null && comp.multas_atualizado_centavos > (bloco?.multas_total_centavos ?? 0)) {
    out.multas_atualizado_centavos = comp.multas_atualizado_centavos
  }
  if (comp.total_detran_centavos != null) out.total_detran_centavos = comp.total_detran_centavos
  // AL: restricoes e roubo/furto do /veiculo somam as do bloco; IPVA vai pra SEFAZ.
  if (comp.restricoes_detran?.length) out.restricoes_detran = [...(bloco?.restricoes_detran || []), ...comp.restricoes_detran]
  if (comp.alerta_roubo_furto && !bloco?.alerta_roubo_furto) out.alerta_roubo_furto = comp.alerta_roubo_furto
  if (comp.ipva_pendente) out.ipva_pendente_sefaz = true
  return out
}

// ---------- DETRAN-RS (/detran/rs/infracoes) ----------
//
// Whitelist: NUNCA grava notificacao_autuacao_url, guia_pagamento_url nem
// site_receipt. RS nao traz IPVA, licenciamento nem km nesse endpoint.

/**
 * Em aberto = situacao diferente de "Paga" (vencida, a vencer, em notificacao),
 * exceto a linha sem situacao e sem valor. As pagas sao DESCARTADAS (nem contagem). O vencimento sai do
 * texto "Vencida em DD/MM/AAAA" / "Vence em DD/MM/AAAA".
 */
export function parsearDetranRs(data: any) {
  const d = data || {}
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t || null }
  const todas: any[] = Array.isArray(d.infracoes) ? d.infracoes : []
  const paga = (x: any) => /^paga$/i.test(String(x?.situacao ?? '').trim())
  // Sem situacao E com valor zero (visto no IWC7G10 real) nao e debito: seria
  // uma "multa em aberto" de R$ 0,00. E descartada.
  const valorDe = (x: any) => (typeof x?.valor_normalizado === 'number' ? x.valor_normalizado : moeda(x?.valor))
  const semNada = (x: any) => !String(x?.situacao ?? '').trim() && !(valorDe(x) > 0)
  const abertas = todas.filter((x) => !paga(x) && !semNada(x))

  const itens: DetranMulta[] = abertas.map((m: any) => ({
    auto: texto(m?.serie),
    descricao: texto(m?.descricao),
    dataInfracao: texto(m?.data),
    horaInfracao: texto(m?.hora),
    dataVencimento: (String(m?.situacao ?? '').match(/(\d{2}\/\d{2}\/\d{4})/) || [])[1] ?? null,
    valor: typeof m?.valor_normalizado === 'number' ? m.valor_normalizado : moeda(m?.valor),
    local: texto(m?.local),
    municipio: null,
    orgao: null,
  }))

  return {
    status: 'ok' as const,
    fonte: 'detran_rs',
    multas_total_centavos: Math.round(itens.reduce((acc, i) => acc + i.valor, 0) * 100),
    licenciamento_centavos: null as number | null,
    ipva_total_centavos: null as number | null,
    hodometro: [] as { data: string | null; km: number }[],
    hodometro_suspeito: false,
    multas_itens: itens,
    licenciamento_atrasado_ano: null as number | null,
    restricoes_detran: [] as { tipo: string; texto: string }[],
  }
}

// ---------- DETRAN-GO (/detran/go/debitos) ----------
//
// Whitelist: NUNCA grava boleto_pdf_url, ait_pdf_url, codigo_barras,
// responsavel_infracao nem site_receipt. GO nao traz km.

/** Grupos de infracao que contam como EM ABERTO (somam no total). */
const GO_ABERTAS = ['vencidas', 'nao_vencida', 'notificada', 'nao_notificada', 'parcelada'] as const

/**
 * Modela o data[0] do DETRAN-GO no shape normalizado.
 * - infracoes: em aberto = vencidas + nao_vencida + notificada + nao_notificada
 *   + parcelada; sob_juice = em recurso (lista a parte, nao soma); sne fica fora.
 * - debitos_veiculo[] (um por exercicio, ano = ano do data_vencimento):
 *   ipva_valor numerico = IPVA em aberto no DETRAN; "DEBITO NA SEFAZ" = IPVA em
 *   aberto na SEFAZ-GO (valor_original_ipva, sem juros), listado por ano.
 *   licenciamento numerico = debito; "PAGO" = exercicio licenciado.
 */
export function parsearDetranGo(data: any, hoje: Date = new Date()) {
  const d = data || {}
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t || null }
  const inf = d.infracoes && typeof d.infracoes === 'object' ? d.infracoes : {}
  const lista = (k: string): any[] => (Array.isArray(inf[k]) ? inf[k] : [])
  const valorDe = (m: any) => (typeof m?.valor === 'number' ? m.valor : moeda(m?.valor))
  const item = (m: any) => ({
    auto: texto(m?.ait),
    descricao: texto(m?.infracao_descricao),
    dataInfracao: texto(m?.data_infracao),
    horaInfracao: texto(m?.hora_infracao),
    dataVencimento: texto(m?.data_vencimento),
    valor: valorDe(m),
    local: texto(m?.local_infracao),
    municipio: null,
    orgao: texto(m?.orgao_atuador),
  })
  const itens = GO_ABERTAS.flatMap((k) => lista(k)).map(item)
  const emRecurso = lista('sob_juice').map(item)

  // Debitos por exercicio. "----", "PAGO", "ISENTO", "NAO SE APLICA" nao sao valor.
  const debitos: any[] = Array.isArray(d.debitos_veiculo) ? d.debitos_veiculo : []
  const ehValor = (v: any) => /\d/.test(String(v ?? '')) && moeda(v) > 0
  const anoVenc = (x: any) => anoDe(x?.data_vencimento)
  const ipvaDetranItens: IpvaItem[] = []
  let licDebito = 0
  let licVenc: string | null = null
  let licVencido = false
  let ultimoLicAno: number | null = null
  const ipvaSefaz: IpvaItem[] = []
  for (const x of debitos) {
    const ano = anoVenc(x)
    const venc = texto(x?.data_vencimento)
    if (ehValor(x?.ipva_valor)) ipvaDetranItens.push({ ano, vencimento: venc, valor_centavos: Math.round(moeda(x.ipva_valor) * 100) })
    else if (/sefaz/i.test(String(x?.ipva_valor ?? ''))) {
      ipvaSefaz.push({ ano, vencimento: venc, valor_centavos: Math.round(moeda(x?.valor_original_ipva) * 100) })
    }
    if (ehValor(x?.licenciamento)) {
      licDebito += moeda(x.licenciamento)
      if (venc && (!licVenc || tsData(venc) < tsData(licVenc))) licVenc = venc
      const t = tsData(venc)
      if (t > 0 && t < hoje.getTime()) licVencido = true
    } else if (/^pago$/i.test(String(x?.licenciamento ?? '').trim()) && ano != null) {
      ultimoLicAno = ultimoLicAno == null ? ano : Math.max(ultimoLicAno, ano)
    }
  }
  ordenarIpva(ipvaSefaz); ordenarIpva(ipvaDetranItens)
  const ipvaCentavos = [...ipvaDetranItens, ...ipvaSefaz].reduce((a, x) => a + x.valor_centavos, 0)

  const restricoes: { tipo: string; texto: string }[] = []
  const conta = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
  const divida: any[] = Array.isArray(d.divida_ativa) ? d.divida_ativa : []
  if (divida.length) restricoes.push({ tipo: 'divida_ativa', texto: `Consta dívida ativa (${conta(divida.length, 'registro', 'registros')})` })
  const outros: any[] = Array.isArray(d.outros_debitos) ? d.outros_debitos : []
  if (outros.length) restricoes.push({ tipo: 'outros_debitos', texto: `Consta(m) outros débitos no DETRAN-GO (${conta(outros.length, 'registro', 'registros')})` })
  const licNotif: any[] = Array.isArray(d.licenciamento_notificado) ? d.licenciamento_notificado : []
  if (licNotif.length) restricoes.push({ tipo: 'licenciamento_notificado', texto: `Licenciamento notificado pelo DETRAN-GO (${conta(licNotif.length, 'registro', 'registros')})` })

  return {
    status: 'ok' as const,
    fonte: 'detran_go',
    multas_total_centavos: Math.round(itens.reduce((acc, i) => acc + i.valor, 0) * 100),
    licenciamento_centavos: Math.round(licDebito * 100),
    licenciamento_venc: brParaIso(licVenc),
    ipva_total_centavos: ipvaCentavos,
    // IPVA em aberto no DETRAN, por exercicio.
    ipva_itens: ipvaDetranItens,
    // IPVA em aberto na SEFAZ-GO por exercicio (valor original, sem juros).
    ipva_sefaz: ipvaSefaz,
    hodometro: [] as { data: string | null; km: number }[],
    hodometro_suspeito: false,
    multas_itens: itens,
    multas_em_recurso: emRecurso,
    licenciamento_atrasado_ano: licVencido ? ultimoLicAno : null,
    ultimo_licenciamento_ano: ultimoLicAno,
    restricoes_detran: restricoes,
  }
}

// ---------- DETRAN-PR (/detran/pr/multas-descritivos) ----------
//
// data[] = uma multa por item (NAO data[0]). Whitelist: NUNCA grava html_url,
// guia_pagamento_url, codigo_barras, numero_documento_rec nem site_receipt.
// PR nao traz IPVA, licenciamento nem km nesse endpoint.

/** "12h08" -> "12:08" (a UI corta em 5 caracteres e ignora "00:00"). */
function horaHhMm(s: any): string | null {
  const m = String(s ?? '').match(/(\d{1,2})\s*[h:]\s*(\d{2})/i)
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null
}

/**
 * Em aberto = tipo diferente de "multa-paga" (soma no total). As pagas sao
 * DESCARTADAS: nao sao exibidas, guardadas nem contadas (credenciamento SERPRO).
 */
export function parsearDetranPr(lista: any) {
  const todas: any[] = Array.isArray(lista) ? lista.filter((x) => x && typeof x === 'object') : []
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t || null }
  const paga = (x: any) => /paga/i.test(String(x?.tipo ?? ''))
  const abertas = todas.filter((x) => !paga(x))

  const itens: DetranMulta[] = abertas.map((m: any) => ({
    auto: texto(m?.ait) || texto(m?.auto),
    // "60412 - Executar ..." -> sem o codigo do enquadramento na frente.
    descricao: texto(String(m?.descricao ?? '').replace(/^\s*\d+\s*-\s*/, '')),
    dataInfracao: texto(m?.data),
    horaInfracao: horaHhMm(m?.hora),
    dataVencimento: texto(m?.vencimento),
    valor: typeof m?.normalizado_valor === 'number' ? m.normalizado_valor : moeda(m?.valor),
    local: texto(m?.local),
    municipio: null,
    orgao: texto(m?.orgao),
  }))

  return {
    status: 'ok' as const,
    fonte: 'detran_pr',
    multas_total_centavos: Math.round(itens.reduce((acc, i) => acc + i.valor, 0) * 100),
    licenciamento_centavos: null as number | null,
    ipva_total_centavos: null as number | null,
    hodometro: [] as { data: string | null; km: number }[],
    hodometro_suspeito: false,
    multas_itens: itens,
    licenciamento_atrasado_ano: null as number | null,
    restricoes_detran: [] as { tipo: string; texto: string }[],
  }
}

// ---------- DETRAN-DF (/detran/df/debitos) ----------
//
// Whitelist: NUNCA grava responsavel_infracao, codigo_renainf, os dados do
// veiculo (so o ano do ultimo licenciamento e a situacao) nem site_receipt.

/**
 * data[0].debitos: infracoes_veiculo[] (em aberto; valor_corrigido no total),
 * licenciamentos[]/total_licenciamento, ipva[]; DPVAT, utilizacao anual,
 * servicos do DETRAN e parcelamento viram "outros debitos" com o valor.
 */
export function parsearDetranDf(data: any, hoje: Date = new Date()) {
  const d = data || {}
  const deb = d.debitos && typeof d.debitos === 'object' ? d.debitos : {}
  const veic = d.veiculo && typeof d.veiculo === 'object' ? d.veiculo : {}
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t || null }
  const num = (v: any) => (typeof v === 'number' ? (Number.isFinite(v) ? v : 0) : moeda(v))

  const infr: any[] = Array.isArray(deb.infracoes_veiculo) ? deb.infracoes_veiculo : []
  const itens = infr.map((m: any) => {
    const corrigido = num(m?.valor_corrigido)
    return {
      auto: texto(m?.numero_auto),
      descricao: texto(m?.desc_infracao),
      dataInfracao: texto(m?.data_infracao),
      horaInfracao: horaHhMm(m?.hora_infracao),
      dataVencimento: texto(m?.data_vencimento),
      valor: corrigido > 0 ? corrigido : num(m?.valor),
      local: texto(m?.local_multa),
      municipio: null,
      orgao: texto(m?.orgao_autuador),
    }
  })

  // IPVA por exercicio. Cota unica + parcelas do mesmo ano viram so a cota
  // unica (ORB7328: a soma das duas formas dobrava o IPVA 2026).
  const ipvaItens = ordenarIpva(normalizarIpvaItens((Array.isArray(deb.ipva) ? deb.ipva : []).map(ipvaItemGenerico).filter(Boolean) as IpvaItem[]))

  // Licenciamento: total_licenciamento (ou soma dos itens). Atrasado com
  // debito ja vencido, ou com o ultimo licenciado 2+ anos pra tras.
  const licArr: any[] = Array.isArray(deb.licenciamentos) ? deb.licenciamentos : []
  const licItens = licArr.map(ipvaItemGenerico).filter(Boolean) as IpvaItem[]
  const licTotal = num(deb.total_licenciamento) || licItens.reduce((a, x) => a + x.valor_centavos, 0) / 100
  const licVencs = licItens.map((x) => x.vencimento).filter(Boolean) as string[]
  const licVenc = licVencs.sort((a, b) => tsData(a) - tsData(b))[0] || null
  const licVencido = licVencs.some((v) => { const t = tsData(v); return t > 0 && t < hoje.getTime() })
  const ultimoLicAno = anoDe(veic.ano_ultimo_licenciamento)
  const anoAtual = hoje.getFullYear()
  const licAtrasadoAno = ultimoLicAno != null && (licVencido || ultimoLicAno <= anoAtual - 2) ? ultimoLicAno : null

  const restricoes: { tipo: string; texto: string }[] = []
  const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const outros: [string, any][] = [
    ['DPVAT em aberto', deb.total_dpvat],
    ['Taxa de utilização anual em aberto', deb.total_utilizacao_anual],
    ['Serviços do DETRAN-DF em aberto', deb.total_servicos_detran],
    ['Parcelamento em aberto no DETRAN-DF', deb.total_devido_parcelamento],
  ]
  for (const [rotulo, v] of outros) { const n = num(v); if (n > 0) restricoes.push({ tipo: 'outros_debitos', texto: `${rotulo}: ${brl(n)}` }) }
  const situacao = texto(veic.desc_situacao)
  if (situacao && !/em\s+circula/i.test(situacao)) restricoes.push({ tipo: 'situacao', texto: situacao })

  return {
    status: 'ok' as const,
    fonte: 'detran_df',
    multas_total_centavos: Math.round(itens.reduce((acc, i) => acc + i.valor, 0) * 100),
    licenciamento_centavos: Math.round(licTotal * 100),
    licenciamento_venc: brParaIso(licVenc),
    ipva_total_centavos: ipvaItens.reduce((a, x) => a + x.valor_centavos, 0),
    ipva_itens: ipvaItens,
    hodometro: [] as { data: string | null; km: number }[],
    hodometro_suspeito: false,
    multas_itens: itens,
    licenciamento_atrasado_ano: licAtrasadoAno,
    ultimo_licenciamento_ano: ultimoLicAno,
    restricoes_detran: restricoes,
  }
}

// ---------- Multa generica (CE, PA, AM) ----------
//
// Shape defensivo: PA e AM vieram sem item no teste. Pega o campo pelo nome
// que aparecer (whitelist: so texto/valor, nunca objeto cru, PDF, Pix ou boleto).

const primeiro = (m: any, ks: string[]) => ks.map((k) => m?.[k]).find((v) => v != null && String(v).trim() !== '' && String(v).trim() !== '--')

export function multaGenerica(m: any) {
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t && t !== '--' ? t : null }
  const dataBruta = String(primeiro(m, ['data_infracao', 'data', 'data_hora_infracao', 'data_hora', 'datahora']) ?? '')
  const { data: dataInfracao, hora: horaBr } = dataHoraBr(dataBruta)
  // "02/11/2025 0913" (DETRAN-ES): hora sem os dois pontos
  const hhmm = dataBruta.match(/\d{2}\/\d{2}\/\d{4}\s+(\d{2})(\d{2})\b/)
  const hora = horaBr || (hhmm && Number(hhmm[1]) < 24 && Number(hhmm[2]) < 60 ? `${hhmm[1]}:${hhmm[2]}` : null)
  const vencBruto = String(primeiro(m, ['data_vencimento', 'vencimento', 'vencimento_penalidade', 'vencimento_boleto']) ?? '')
  const valorBruto = primeiro(m, ['normalizado_valor', 'valor_normalizado', 'normalizado_valor_atual', 'valor_corrigido', 'valor_atual', 'valor', 'normalizado_valor_original', 'valor_original'])
  return {
    auto: texto(primeiro(m, ['ait', 'auto', 'auto_infracao', 'numero_auto', 'numero_ait', 'serie', 'infracao_numero', 'numero_autuacao'])),
    descricao: texto(primeiro(m, ['descricao', 'dados_infracao', 'infracao_descricao', 'desc_infracao', 'descricao_infracao', 'infracao', 'enquadramento', 'detalhes'])),
    dataInfracao,
    horaInfracao: horaHhMm(primeiro(m, ['hora_infracao', 'hora'])) || hora,
    dataVencimento: vencBruto.match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? null,
    valor: typeof valorBruto === 'number' ? valorBruto : moeda(valorBruto),
    local: texto(primeiro(m, ['local', 'local_infracao', 'local_multa'])),
    municipio: texto(primeiro(m, ['municipio', 'municipio_infracao'])),
    orgao: texto(primeiro(m, ['orgao', 'orgao_autuador', 'orgao_atuador', 'autuador'])),
  }
}

/** Autuacao em andamento (ainda sem multa/valor), so os campos da whitelist. */
export interface DetranAutuacao {
  ait: string | null
  codigo: string | null
  descricao: string | null
  data: string | null
  hora: string | null
  local: string | null
  municipio: string | null
  orgao: string | null
  situacao: string | null
  /** Prazo para apresentar defesa previa (data_defesa no DETRAN-MG). */
  prazo_defesa: string | null
  /** Prazo de recurso, quando a fonte manda uma data. */
  prazo_recurso: string | null
  /**
   * Valor previsto da infracao, se a fonte manda (o DETRAN-MG manda, ex.:
   * 130,16). Guardado, nao exibido: autuacao ainda nao e multa cobrada.
   */
  valor_previsto: number | null
}

/**
 * Autuacoes em andamento (Cesar, 19/out/2026): antes so a contagem ia pro
 * relatorio ("1 autuacao em andamento"). Whitelist: o que e, quando, onde,
 * orgao, situacao e prazo de defesa. NUNCA html_url, placa, marca/cor nem dado
 * de pessoa (o item e montado campo a campo, nada do objeto cru passa).
 */
export function autuacaoGenerica(m: any): DetranAutuacao {
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t && t !== '--' ? t.slice(0, 200) : null }
  const dataBruta = String(primeiro(m, ['data_infracao', 'data', 'data_hora_infracao', 'data_hora', 'datahora']) ?? '')
  const { data, hora } = dataHoraBr(dataBruta)
  const prazo = String(primeiro(m, ['data_defesa', 'data_limite_defesa', 'prazo_defesa', 'prazo_defesa_previa']) ?? '')
  const recurso = String(primeiro(m, ['data_limite_recurso', 'prazo_recurso']) ?? '')
  const valorBruto = primeiro(m, ['normalizado_valor', 'valor_normalizado', 'valor'])
  const valor = typeof valorBruto === 'number' ? valorBruto : moeda(valorBruto)
  return {
    ait: texto(primeiro(m, ['ait', 'auto', 'auto_infracao', 'numero_auto', 'numero_ait', 'numero_autuacao', 'infracao_numero'])),
    codigo: texto(primeiro(m, ['codigo', 'codigo_infracao', 'cod_infracao', 'enquadramento'])),
    descricao: texto(primeiro(m, ['descricao', 'descricao_infracao', 'infracao_descricao', 'desc_infracao', 'dados_infracao', 'infracao'])),
    data: data || texto(dataBruta.match(/\d{2}\/\d{2}\/\d{4}/)?.[0]),
    hora: horaHhMm(primeiro(m, ['hora_infracao', 'hora'])) || hora,
    local: texto(primeiro(m, ['local', 'local_infracao'])),
    municipio: texto(primeiro(m, ['municipio', 'municipio_infracao'])),
    orgao: texto(primeiro(m, ['orgao', 'orgao_autuador', 'orgao_atuador', 'autuador'])),
    // processamento NAO: no MG e um numero interno ("11019992"), nao situacao.
    situacao: texto(primeiro(m, ['situacao', 'status'])),
    prazo_defesa: prazo.match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? null,
    prazo_recurso: recurso.match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? null,
    valor_previsto: valor > 0 ? valor : null,
  }
}

/** Lista de autuacoes com algum detalhe util (linha vazia ou "nada consta" sai). */
export function autuacoesItens(lista: any[]): DetranAutuacao[] {
  return (Array.isArray(lista) ? lista : [])
    .filter((x) => x && typeof x === 'object')
    .map(autuacaoGenerica)
    .filter((a) => (a.descricao && !/^\s*nenhum|nada\s+consta/i.test(a.descricao)) || a.ait || a.codigo || a.data)
}

function blocoSoMultas(fonte: string, itens: ReturnType<typeof multaGenerica>[], extra: Record<string, any> = {}) {
  return {
    status: 'ok' as const,
    fonte,
    multas_total_centavos: Math.round(itens.reduce((acc, i) => acc + i.valor, 0) * 100),
    licenciamento_centavos: null as number | null,
    ipva_total_centavos: null as number | null,
    hodometro: [] as { data: string | null; km: number }[],
    hodometro_suspeito: false,
    multas_itens: itens,
    licenciamento_atrasado_ano: null as number | null,
    restricoes_detran: [] as { tipo: string; texto: string }[],
    ...extra,
  }
}

const listaDe = (v: any): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])

/**
 * Regra do Cesar (14/out): multa ja paga, quitada, cancelada (ou recurso
 * deferido, que cancela a multa) NAO aparece. Olha o status/situacao do item.
 * "A PAGAR" e "Pagamento pendente" seguem (nao casam \bpag[ao]\b).
 */
export const SITUACAO_ENCERRADA = /\bpag[ao]\b|quitad|cancelad|\bdeferid|baixad|arquivad|prescrit/i
export function emAberto(lista: any[]): any[] {
  return lista.filter((m) => !SITUACAO_ENCERRADA.test(String(m?.status ?? m?.situacao ?? m?.situacao_multa ?? '')))
}

/** DETRAN-CE (/detran/ce/multas): total = soma de normalizado_valor (com juros). Sem codigo_pix, boleto nem site_receipt. */
export function parsearDetranCe(data: any) {
  const d = data || {}
  const itens = emAberto(listaDe(d.multas)).map(multaGenerica)
  const judice = emAberto(listaDe(d.multas_judice)).map(multaGenerica)
  return blocoSoMultas('detran_ce', itens, { multas_em_recurso: judice })
}

/** Tipo da restricao do DETRAN pelo texto (rotulo no relatorio: rotuloRestricao). */
export function tipoRestricaoTexto(t: string): string {
  // Baixa (quitacao) do gravame antes de /aliena|financ/: "Baixa de Alienação"
  // nao e restricao financeira (MES7B45, 21/out/2026).
  if (ehBaixaDeGravame({ texto: t })) return 'baixa'
  if (/furto|roubo/i.test(t)) return 'furto'
  if (/judic/i.test(t)) return 'judiciaria'
  if (/aliena|financ|arrend|reserva\s+de\s+dom/i.test(t)) return 'financeira'
  if (/tribut/i.test(t)) return 'tributaria'
  if (/administr/i.test(t)) return 'administrativa'
  return 'restricao'
}

/** "01/11/202202:40" (sem espaco, como o DETRAN-PA manda) ou "01/11/2022 02:40". */
function dataHoraColada(s: any): { data: string | null; hora: string | null } {
  const m = String(s ?? '').match(/(\d{2}\/\d{2}\/\d{4})\s*(\d{2}:\d{2})?/)
  return { data: m ? m[1] : null, hora: m && m[2] ? m[2] : null }
}

/**
 * DETRAN-PA (/detran/pa/veiculo): infracoes[] (auto, orgao, municipio, local,
 * data_hora, normalizado_valor; status so filtra as pagas), IPVA em aberto
 * (normalizado_valor_ipva, sem exercicio), ano e situacao do licenciamento,
 * situacao do veiculo (ex. "REGISTRO DE ESTELIONATO NA BASE DETRAN") e
 * restricoes[]. Nunca le nome, numero_motor nem site_receipt. pontos_gravidade
 * fica de fora (CAMPOS_MULTA_PERMITIDOS, decisao do Cesar de 01/out). Formato nao
 * reconhecido -> null (vira 'indisponivel' e so as chaves vao pro log).
 */
export function parsearDetranPa(data: any) {
  const d = data || {}
  if (!('infracoes' in d) && !('situacao' in d) && !('valor_ipva' in d) && !('normalizado_valor_ipva' in d)) return null
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t && t !== '--' ? t : null }
  const emAberto = listaDe(d.infracoes).filter((m) => !/\bpago\b|quitad|cancelad/i.test(String(m.status || '')))
  const itens = emAberto.map((m) => {
    const { data: dataInfracao, hora } = dataHoraColada(m.data_hora ?? m.data_infracao)
    const valor = typeof m.normalizado_valor === 'number' ? m.normalizado_valor : moeda(m.valor)
    return {
      auto: texto(m.auto_infracao ?? m.auto),
      orgao: texto(m.orgao_autuador ?? m.orgao),
      municipio: texto(m.municipio),
      descricao: texto(m.descricao),
      local: texto(m.local),
      dataInfracao,
      horaInfracao: hora,
      dataVencimento: null as string | null,
      valor,
    }
  })
  const ipva = typeof d.normalizado_valor_ipva === 'number' ? d.normalizado_valor_ipva : moeda(d.valor_ipva)
  const ipvaCent = Math.round((ipva || 0) * 100)
  const licAno = anoDe(d.ano_licenciamento)
  const atrasado = /atrasad|vencid|pendente/i.test(String(d.situacao_licenciamento || ''))
  const restricoes: { tipo: string; texto: string }[] = []
  const situacao = texto(d.situacao)
  if (situacao && !/^(normal|regular|em circula[cç][aã]o|ativo|nada consta)$/i.test(situacao)) {
    restricoes.push({ tipo: 'situacao', texto: situacao.slice(0, 120) })
  }
  for (const r of (Array.isArray(d.restricoes) ? d.restricoes : [])) {
    const t = texto(r)
    if (t && !/^(nada consta|nenhuma?|sem restri[cç][aã]o)/i.test(t)) restricoes.push({ tipo: tipoRestricaoTexto(t), texto: t.slice(0, 120) })
  }
  const seguro = texto(d.seguro)
  if (seguro && !/pago|isent|nada consta/i.test(seguro) && moeda(seguro) > 0) {
    restricoes.push({ tipo: 'outros_debitos', texto: `Seguro obrigatório em aberto: ${brlTexto(moeda(seguro))}` })
  }
  return {
    ...blocoSoMultas('detran_pa', itens),
    ipva_total_centavos: ipvaCent,
    ipva_itens: ipvaCent > 0 ? [{ ano: null, vencimento: null, valor_centavos: ipvaCent }] as IpvaItem[] : [] as IpvaItem[],
    ultimo_licenciamento_ano: licAno,
    licenciamento_atrasado_ano: atrasado ? licAno : null,
    licenciamento_em: dataLicenciamentoIso(d.data_licenciamento),
    alerta_roubo_furto: situacao && /furto|roubo/i.test(situacao) ? 'Restrição informada pelo DETRAN-PA: roubo/furto' : null,
    restricoes_detran: restricoes,
  }
}

/**
 * DETRAN-AM (/detran/am/multas): o total de multas sai de debitos (DETRAN-AM +
 * outras UFs + locais) quando maior que a soma dos itens; IPVA de
 * normalizado_ipva; seguro e taxas viram outros debitos. Nunca grava `dados`
 * (proprietario/veiculo) nem boleto_pdf_url.
 */
export function parsearDetranAm(data: any) {
  const d = data || {}
  const deb = d.debitos && typeof d.debitos === 'object' ? d.debitos : {}
  const n = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : moeda(v))
  const itens = emAberto(listaDe(d.multas)).map(multaGenerica)
  const somaItens = itens.reduce((acc, i) => acc + i.valor, 0)
  const somaDeb = n(deb.normalizado_multas_detran_am) + n(deb.normalizado_multas_outras_ufs) + n(deb.normalizado_multas_locais)
  const ipva = n(deb.normalizado_ipva)
  const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const restricoes: { tipo: string; texto: string }[] = []
  const seguro = n(deb.normalizado_seguro_obrigatorio)
  if (seguro > 0) restricoes.push({ tipo: 'outros_debitos', texto: `Seguro obrigatório em aberto: ${brl(seguro)}` })
  const taxas = n(deb.normalizado_taxas_detran_am)
  if (taxas > 0) restricoes.push({ tipo: 'outros_debitos', texto: `Taxas do DETRAN-AM em aberto: ${brl(taxas)}` })
  return {
    ...blocoSoMultas('detran_am', itens),
    multas_total_centavos: Math.round(Math.max(somaItens, somaDeb) * 100),
    ipva_total_centavos: Math.round(ipva * 100),
    restricoes_detran: restricoes,
  }
}

// ---------- MA, AC, AL, PI, RR (06/out) ----------
//
// MA e AC testados com veiculo real (os dois sem multa); AL, PI e RR so pela
// doc. Formato que o parser nao reconhece devolve null: vira 'indisponivel' e
// so as chaves da resposta vao pro log (completarDetran), nunca valor nem nome.

/** Item "Nenhuma multa em aberto..." (so descricao): nao e multa. */
const ehLinhaDeNadaConsta = (x: any) => {
  if (!x || typeof x !== 'object') return true
  const ks = Object.keys(x).filter((k) => x[k] != null && String(x[k]).trim() !== '')
  return ks.every((k) => k === 'descricao') && /^\s*nenhum/i.test(String(x.descricao || ''))
}
const listagemDe = (v: any): any[] => emAberto(listaDe(Array.isArray(v) ? v : v?.listagem).filter((x) => !ehLinhaDeNadaConsta(x)))
const brlTexto = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// The fine comes as one line ("25/12/2018-UF:PA-204270-RV1835636 -7455-0-
// DESCRIPTION Renainf: 3736940912 Em Aberto") and the place as text ("AV X N 1
// Em BELEM no dia 25/12/2018 02:46"). The debts list repeats each fine with
// interest ("<same line> Venc. 20/02/2020") and brings the licensing years
// ("LICENCIAMENTO DO VEICULO 2024"). Case of 2026-12-05.
const RE_AUTO_MA = /^(\d{2}\/\d{2}\/\d{4})-UF:[A-Z]{2}-\d+-([A-Z0-9]+)\s*-\d{3,5}-\d-/
const RE_LOCAL_MA = /^(.*?)\s+Em\s+(.+?)\s+no dia\s+(\d{2}\/\d{2}\/\d{4})(?:\s+(\d{2}:\d{2}))?\s*$/i
const RE_LICENCIAMENTO_MA = /^LICENCIAMENTO DO VE[IÍ]CULO\s+(\d{4})\b/i
const linhaMa = (v: any) => String(v ?? '').replace(/\s+/g, ' ').trim()

function multaDetranMa(p: any) {
  const base = multaGenerica(p)
  const auto = RE_AUTO_MA.exec(linhaMa(p?.numero_auto))
  const lugar = RE_LOCAL_MA.exec(linhaMa(p?.local_complemento))
  return {
    ...base,
    auto: auto ? auto[2] : base.auto,
    dataInfracao: base.dataInfracao || auto?.[1] || lugar?.[3] || null,
    horaInfracao: base.horaInfracao || lugar?.[4] || null,
    local: base.local || (lugar ? lugar[1].trim() : null),
    municipio: base.municipio || (lugar ? lugar[2].trim() : null),
  }
}

/** "20/02/2020" already passed (the due date is that whole day)? */
function vencimentoPassou(br: string | null | undefined, agora = new Date()): boolean | null {
  const m = String(br ?? '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return null
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 23, 59, 59) < agora
}

/**
 * DETRAN-MA (/detran/ma/multas): penalidades = multas em aberto; infracoes_atuacao
 * = autuacoes em andamento; ipva por exercicio. Debitos: the line of a listed
 * fine is that fine with interest (multas_atualizado_centavos and its due date,
 * never a second debt); licensing years go to the licensing fields; the rest is
 * outros debitos. NUNCA le dados_veiculo: informacao_financeira_sng e
 * impedimentos trazem nome de pessoa em texto livre (LGPD).
 */
export function parsearDetranMa(data: any) {
  const d = data || {}
  if (!('penalidades' in d) && !('debitos' in d)) return null
  const penalidades = listagemDe(d.penalidades)
  const itens = penalidades.map(multaDetranMa)
  const autuacoesLista = listagemDe(d.infracoes_atuacao)
  const autuacoes = autuacoesLista.length
  const ipvaItens = ordenarIpva(listagemDe(d.ipva).map(ipvaItemGenerico).filter(Boolean) as IpvaItem[])
  const restricoes: { tipo: string; texto: string }[] = []
  const prefixos = penalidades.map((p) => RE_AUTO_MA.exec(linhaMa(p?.numero_auto))?.[0] ?? null)
  let atualizado = 0
  const exercicios: { ano: number; centavos: number; vencimento: string | null }[] = []
  for (const x of listagemDe(d.debitos)) {
    const desc = linhaMa(x.descricao) || 'Débito no DETRAN-MA'
    const item = ipvaItemGenerico(x)
    const v = item?.valor_centavos || 0
    if (!(v > 0)) continue
    const i = prefixos.findIndex((pre) => pre != null && desc.startsWith(pre))
    if (i >= 0) {
      atualizado += v
      if (!itens[i].dataVencimento && item?.vencimento) itens[i] = { ...itens[i], dataVencimento: item.vencimento }
      continue
    }
    const lic = RE_LICENCIAMENTO_MA.exec(desc)
    if (lic) {
      exercicios.push({ ano: Number(lic[1]), centavos: v, vencimento: item?.vencimento ?? null })
      continue
    }
    restricoes.push({ tipo: 'outros_debitos', texto: `${desc.slice(0, 80)}: ${brlTexto(v / 100)}` })
  }
  exercicios.sort((a, b) => a.ano - b.ano)
  const agora = new Date()
  const atrasado = exercicios.some((x) => vencimentoPassou(x.vencimento, agora) ?? x.ano < agora.getFullYear())
  // The report reads licenciamento_atrasado_ano as the last licensed year: the
  // year before the first one still open.
  const ultimoLicenciado = exercicios.length ? exercicios[0].ano - 1 : null
  return {
    ...blocoSoMultas('detran_ma', itens),
    ipva_total_centavos: ipvaItens.reduce((a, x) => a + x.valor_centavos, 0),
    ipva_itens: ipvaItens,
    autuacoes_em_andamento: autuacoes,
    autuacoes_itens: autuacoesItens(autuacoesLista),
    restricoes_detran: restricoes,
    ...(atualizado > 0 ? { multas_atualizado_centavos: atualizado } : {}),
    ...(exercicios.length ? {
      licenciamento_centavos: exercicios.reduce((a, x) => a + x.centavos, 0),
      licenciamento_exercicios: exercicios.map(({ ano, centavos }) => ({ ano, centavos })),
      licenciamento_atrasado_ano: atrasado ? ultimoLicenciado : null,
      ultimo_licenciamento_ano: ultimoLicenciado,
    } : {}),
  }
}

/**
 * DETRAN-AC (/detran/ac/veiculo, login gov.br): infracoes {vencidas, a_vencer}
 * = multas em aberto; sub_judice = em recurso; notificacao_autuacao = autuacoes
 * em andamento. IPVA e licenciamento por exercicio; restricoes e roubo/furto do
 * cadastro. Sem proprietario no retorno.
 */
export function parsearDetranAc(data: any, hoje: Date = new Date()) {
  const d = data || {}
  if (!('infracoes' in d) && !('ipva' in d) && !('licenciamento' in d)) return null
  const inf = d.infracoes && typeof d.infracoes === 'object' && !Array.isArray(d.infracoes) ? d.infracoes : {}
  const itens = [...listagemDe(inf.vencidas), ...listagemDe(inf.a_vencer), ...listagemDe(inf.parceladas)].map(multaGenerica)
  const recurso = listagemDe(inf.sub_judice).map(multaGenerica)
  const ipvaItens = ordenarIpva(listagemDe(d.ipva).map(ipvaItemGenerico).filter(Boolean) as IpvaItem[])
  const licItens = listagemDe(d.licenciamento).map(ipvaItemGenerico).filter(Boolean) as IpvaItem[]
  const ultimoLicAno = anoDe(d.ano_ultimo_licenciamento)
  const restricoes: { tipo: string; texto: string }[] = []
  for (const r of (Array.isArray(d.restricoes) ? d.restricoes : [])) {
    const t = String(r ?? '').replace(/\s+/g, ' ').trim()
    if (t && !/^nada\s+consta$/i.test(t)) restricoes.push({ tipo: 'restricao', texto: t.slice(0, 120) })
  }
  const roubo = String(d.roubo_furto ?? '').trim()
  return {
    ...blocoSoMultas('detran_ac', itens, { multas_em_recurso: recurso }),
    licenciamento_centavos: licItens.reduce((a, x) => a + x.valor_centavos, 0),
    ipva_total_centavos: ipvaItens.reduce((a, x) => a + x.valor_centavos, 0),
    ipva_itens: ipvaItens,
    ultimo_licenciamento_ano: ultimoLicAno,
    licenciamento_atrasado_ano: ultimoLicAno != null && ultimoLicAno <= hoje.getFullYear() - 2 ? ultimoLicAno : null,
    autuacoes_em_andamento: listagemDe(inf.notificacao_autuacao).length,
    autuacoes_itens: autuacoesItens(listagemDe(inf.notificacao_autuacao)),
    alerta_roubo_furto: roubo && !/nada\s+consta/i.test(roubo) ? 'Restrição informada pelo DETRAN-AC: roubo/furto' : null,
    restricoes_detran: restricoes,
  }
}

/** DETRAN-AL (/detran/al/infracoes): infracoes[] + normalizado_total. So pela doc. */
export function parsearDetranAl(data: any) {
  const d = data || {}
  if (!('infracoes' in d) && !('normalizado_total' in d) && !('total' in d)) return null
  const itens = listagemDe(d.infracoes).map(multaGenerica)
  const soma = itens.reduce((a, i) => a + i.valor, 0)
  const total = typeof d.normalizado_total === 'number' ? d.normalizado_total : moeda(d.total)
  return { ...blocoSoMultas('detran_al', itens), multas_total_centavos: Math.round(Math.max(soma, total || 0) * 100) }
}

/** DETRAN-PI (/detran/pi/multas): multas[] (status, valor_normalizado, vencimento). So pela doc. */
export function parsearDetranPi(data: any) {
  const d = data || {}
  if (!('multas' in d)) return null
  const emAberto = listagemDe(d.multas).filter((m) => !/\bpag[ao]\b|quitad/i.test(String(m.status || '')))
  return blocoSoMultas('detran_pi', emAberto.map(multaGenerica))
}

/** DETRAN-RR (/detran/rr/debitos): infracoes {detalhes_infracoes[], valor_normalizado}. So pela doc. */
/**
 * DETRAN-RO (/detran/ro/veiculo; real QTF0A93, 14/out, sem multa):
 * debitos_veiculo {multas[], total_multas, normalizado_total_multas},
 * restricoes[], status ("Em Circulação"), situacao. Itens de multa pelo shape
 * generico (sem exemplo com multa ainda); pagas/canceladas fora. Nunca le
 * chassi nem dados do dono. Formato desconhecido -> null.
 */
/** Aviso do bloco do RJ (texto da pagina e do resumo). */
export const AVISO_DEBITOS_RJ = 'Multas e IPVA do RJ não estão disponíveis: o estado exige o documento do proprietário para essa consulta.'
/** Aviso do RJ depois que as multas vieram pelo nada consta (com o documento do dono): o IPVA segue de fora. */
export const AVISO_IPVA_RJ = 'IPVA do RJ não está disponível nesta consulta.'

/**
 * DETRAN-RJ pela consulta unificada de restricoes (real LMI1G50, 21/out/2026):
 * data[0] = {existe_restricao, placa, renavam, chassi, restricoes: string[],
 * normalizado_*, site_receipt}. So as restricoes entram (whitelist: nunca
 * site_receipt nem dado de proprietario, que esta resposta nem traz). Multas,
 * IPVA e licenciamento NAO vem: ficam null com debitos_indisponiveis (nao zero:
 * zero diria "nada a quitar", o que nao sabemos).
 */
export function parsearDetranRj(data: any) {
  const d = data || {}
  if (!('restricoes' in d) && !('existe_restricao' in d)) return null
  const restricoes: { tipo: string; texto: string }[] = []
  for (const r of (Array.isArray(d.restricoes) ? d.restricoes : [])) {
    const t = String(typeof r === 'string' ? r : (r?.descricao ?? r?.restricao ?? '')).replace(/\s+/g, ' ').trim()
    if (t && !/^(nada consta|nenhuma?|sem restri|n[aã]o (possui|h[aá]))/i.test(t)) restricoes.push({ tipo: tipoRestricaoTexto(t), texto: t.slice(0, 120) })
  }
  const roubo = restricoes.some((r) => r.tipo === 'furto')
  return {
    status: 'ok' as const,
    fonte: 'detran_rj',
    multas_total_centavos: null as number | null,
    licenciamento_centavos: null as number | null,
    ipva_total_centavos: null as number | null,
    hodometro: [] as { data: string | null; km: number }[],
    hodometro_suspeito: false,
    multas_itens: [] as DetranMulta[],
    licenciamento_atrasado_ano: null as number | null,
    restricoes_detran: restricoes,
    alerta_roubo_furto: roubo ? 'Restrição informada pelo DETRAN-RJ: roubo/furto' : null,
    debitos_indisponiveis: true,
    aviso_debitos: AVISO_DEBITOS_RJ,
  }
}

export function parsearDetranRo(data: any) {
  const d = data || {}
  if (!('debitos_veiculo' in d) && !('restricoes' in d) && !('status' in d)) return null
  const deb = d.debitos_veiculo && typeof d.debitos_veiculo === 'object' ? d.debitos_veiculo : {}
  const itens = listagemDe(deb.multas).map(multaGenerica)
  const soma = itens.reduce((a, i) => a + i.valor, 0)
  const total = typeof deb.normalizado_total_multas === 'number' ? deb.normalizado_total_multas : moeda(deb.total_multas)
  const restricoes: { tipo: string; texto: string }[] = []
  for (const r of (Array.isArray(d.restricoes) ? d.restricoes : [])) {
    const t = String(typeof r === 'string' ? r : (r?.descricao ?? r?.restricao ?? r?.tipo ?? '')).replace(/\s+/g, ' ').trim()
    if (t && !/^(nada consta|nenhuma?|sem restri)/i.test(t)) restricoes.push({ tipo: tipoRestricaoTexto(t), texto: t.slice(0, 120) })
  }
  const st = [d.status, d.situacao].map((x) => String(x ?? '').replace(/\s+/g, ' ').trim()).find((x) => x && !/em\s+circula/i.test(x))
  if (st) restricoes.push({ tipo: 'situacao', texto: st.slice(0, 120) })
  const roubo = restricoes.some((r) => r.tipo === 'furto')
  return {
    ...blocoSoMultas('detran_ro', itens),
    multas_total_centavos: Math.round(Math.max(soma, total || 0) * 100),
    restricoes_detran: restricoes,
    alerta_roubo_furto: roubo ? 'Restrição informada pelo DETRAN-RO: roubo/furto' : null,
  }
}

/**
 * DETRAN-RN (/detran/rn/veiculo; real RPD2B20, 14/out). multas[] {numero_autuacao,
 * descricao, local, data, hora, usuario}: o valor vem do debito cuja classe e
 * o numero do auto (valor_atual, com juros; vencimento). infracoes[] =
 * autuacoes em andamento. valor_ipva, valor_dpvat, valor_taxas_detran,
 * vencimento_licenciamento ("2026 em 09/10/2026,..."), restricao, impedimentos[],
 * situacao. Nunca le proprietario, usuario nem outorgante.
 */
export function parsearDetranRn(data: any, hoje: Date = new Date()) {
  const d = data || {}
  if (!('multas' in d) && !('debitos' in d) && !('situacao' in d)) return null
  const t = (v: any) => String(v ?? '').replace(/\s+/g, ' ').trim()
  const soAlnum = (v: any) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const debitos = listaDe(d.debitos)
  const num = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : moeda(v))
  const debDoAuto = new Map<string, any>()
  for (const x of debitos) debDoAuto.set(soAlnum(x.classe), x)
  const usados = new Set<string>()
  const itens = emAberto(listaDe(d.multas)).map((m) => {
    const it = multaGenerica({ ...m, usuario: undefined })
    const deb = debDoAuto.get(soAlnum(m.numero_autuacao ?? m.numero_auto))
    if (deb) {
      usados.add(soAlnum(deb.classe))
      const v = num(deb.valor_atual ?? deb.valor_nominal)
      if (v > 0) it.valor = v
      if (!it.dataVencimento) it.dataVencimento = String(deb.vencimento || '').match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? null
    }
    return it
  })
  // Debitos que nao sao multa (IPVA/licenciamento/taxas) pela classe.
  let ipvaDeb = 0; let licDeb = 0; let outros = 0
  const ipvaItens: IpvaItem[] = []
  for (const x of debitos) {
    if (usados.has(soAlnum(x.classe))) continue
    const c = classeDoDebito(String(x.classe ?? ''))
    const v = num(x.valor_atual ?? x.valor_nominal)
    if (c === 'ipva') { ipvaDeb += v; const it = ipvaItemGenerico({ ...x, descricao: x.classe }); if (it) ipvaItens.push(it) }
    else if (c === 'licenciamento') licDeb += v
    else if (c === 'seguro') outros += v
  }
  const soma = itens.reduce((a, i) => a + i.valor, 0)
  const totalMultas = Math.max(soma, num(d.valor_multas))
  const ipva = Math.max(ipvaDeb, num(d.valor_ipva))
  outros += num(d.valor_dpvat) + num(d.valor_taxas_detran)
  const venc = t(d.vencimento_licenciamento)
  const licAno = anoDe(venc)
  const restricoes: { tipo: string; texto: string }[] = []
  if (outros > 0) restricoes.push({ tipo: 'outros_debitos', texto: `Seguro/taxas em aberto no DETRAN-RN: ${brlTexto(outros)}` })
  const venda = t(d.restricao)
  if (venda && !/^sem\b|nada consta|^n[aã]o/i.test(venda)) restricoes.push({ tipo: 'financeira', texto: venda.slice(0, 120) })
  for (const im of listaDe(d.impedimentos)) {
    if (/baixad|encerrad|cancelad|liberad/i.test(t(im.situacao))) continue
    const txt = [t(im.impedimento), t(im.motivo)].filter(Boolean).join(': ')
    if (txt) restricoes.push({ tipo: tipoRestricaoTexto(txt), texto: txt.slice(0, 120) })
  }
  const sit = t(d.situacao)
  if (sit && !/em\s+circula/i.test(sit)) restricoes.push({ tipo: 'situacao', texto: sit.slice(0, 120) })
  return {
    ...blocoSoMultas('detran_rn', itens, { multas_em_recurso: emAberto(listaDe(d.recursos)).map(multaGenerica) }),
    multas_total_centavos: Math.round(totalMultas * 100),
    ipva_total_centavos: Math.round(ipva * 100),
    ipva_itens: ordenarIpva(ipvaItens),
    licenciamento_centavos: Math.round(licDeb * 100),
    ultimo_licenciamento_ano: licAno,
    licenciamento_em: dataLicenciamentoIso(venc),
    licenciamento_atrasado_ano: licAno != null && licAno <= hoje.getFullYear() - 2 ? licAno : null,
    autuacoes_em_andamento: emAberto(listaDe(d.infracoes)).length,
    autuacoes_itens: autuacoesItens(emAberto(listaDe(d.infracoes))),
    alerta_roubo_furto: restricoes.some((r) => r.tipo === 'furto') ? 'Restrição informada pelo DETRAN-RN: roubo/furto' : null,
    restricoes_detran: restricoes,
  }
}

export function parsearDetranRr(data: any) {
  const d = data || {}
  if (!('infracoes' in d) && !('debitos' in d)) return null
  const inf = d.infracoes && typeof d.infracoes === 'object' && !Array.isArray(d.infracoes) ? d.infracoes : {}
  const itens = listagemDe(Array.isArray(d.infracoes) ? d.infracoes : inf.detalhes_infracoes).map(multaGenerica)
  const soma = itens.reduce((a, i) => a + i.valor, 0)
  const total = typeof inf.valor_normalizado === 'number' ? inf.valor_normalizado : moeda(inf.valor)
  const roubo = String(d.roubo_furto ?? '').trim()
  return {
    ...blocoSoMultas('detran_rr', itens),
    multas_total_centavos: Math.round(Math.max(soma, total || 0) * 100),
    ultimo_licenciamento_ano: anoDe(d.ano_ultimo_licenciamento),
    alerta_roubo_furto: roubo && !/nada\s+consta/i.test(roubo) ? 'Restrição informada pelo DETRAN-RR: roubo/furto' : null,
  }
}

/** So as CHAVES de uma resposta (sem valores): pro log de formato desconhecido. */
export function estruturaChaves(o: any, prof = 0): any {
  if (prof > 3) return '…'
  if (Array.isArray(o)) return o.length ? [estruturaChaves(o[0], prof + 1)] : []
  if (o && typeof o === 'object') return Object.fromEntries(Object.keys(o).map((k) => [k, estruturaChaves(o[k], prof + 1)]))
  return typeof o
}

// ---------- DETRAN-PE (/detran/pe/extrato-geral) ----------
//
// debitos.{ipva, licenciamento, multas, dpvat, autuacoes_tramitacao} vem como
// texto ("NADA CONSTA" quando limpo). Sem exemplo com debito ainda: lista ou
// objeto vira itens (multaGenerica); texto com valor vira valor; texto sem
// valor vira nota em restricoes. Quando algo nao e "NADA CONSTA", a resposta
// (sem URLs) vai pro log pra ajustar o parser.

const nadaConsta = (v: any) => v == null || /^\s*(nada\s+consta|n[aã]o)?\s*$/i.test(String(v)) || /^\s*nada\s+consta\b/i.test(String(v))

/** Copia sem URLs nem site_receipt (pro log). */
export function semUrls(o: any): any {
  if (Array.isArray(o)) return o.map(semUrls)
  if (o && typeof o === 'object') {
    const r: any = {}
    for (const [k, v] of Object.entries(o)) {
      if (/url|receipt|pdf|boleto|pix|codigo_barras|proprietario|cpf|cnpj|nome|aquisicao|condutor|interessado/i.test(k)) continue
      r[k] = typeof v === 'string' && /^https?:\/\//i.test(v) ? '[url]' : semUrls(v)
    }
    return r
  }
  return o
}

export function parsearDetranPe(data: any, log: (msg: string) => void = (m) => console.warn(m)) {
  const d = data || {}
  const deb = d.debitos && typeof d.debitos === 'object' ? d.debitos : {}
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t || null }
  const restricoes: { tipo: string; texto: string }[] = []
  let estranho = false

  // Valor de um campo-texto: numero/"R$ 1.234,56" -> reais; senao nota.
  const valorOuNota = (v: any, rotulo: string): number => {
    if (nadaConsta(v)) return 0
    estranho = true
    if (typeof v === 'number') return v
    if (typeof v === 'string') {
      const n = /\d/.test(v) ? moeda(v) : 0
      if (n > 0) return n
      const t = texto(v); if (t) restricoes.push({ tipo: 'outros_debitos', texto: `${rotulo}: ${t}` })
      return 0
    }
    if (v && typeof v === 'object') {
      const n = typeof v.normalizado_valor === 'number' ? v.normalizado_valor : moeda(v.valor ?? v.total)
      if (n > 0) return n
    }
    restricoes.push({ tipo: 'outros_debitos', texto: `${rotulo}: consta no DETRAN-PE` })
    return 0
  }

  // Multas: lista/objeto -> itens; texto -> valor ou nota.
  let itens: ReturnType<typeof multaGenerica>[] = []
  let multasTexto = 0
  const m = deb.multas
  if (Array.isArray(m)) { estranho = true; itens = listaDe(m).map(multaGenerica) }
  else if (m && typeof m === 'object') {
    estranho = true
    const lista = listaDe(m.multas ?? m.itens ?? m.infracoes)
    itens = (lista.length ? lista : [m]).map(multaGenerica)
  } else multasTexto = valorOuNota(m, 'Multas')
  const somaItens = itens.reduce((a, i) => a + i.valor, 0)

  const ipva = valorOuNota(deb.ipva, 'IPVA')
  const lic = valorOuNota(deb.licenciamento, 'Licenciamento')
  const dpvat = valorOuNota(deb.dpvat, 'DPVAT')
  const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  if (dpvat > 0) restricoes.push({ tipo: 'outros_debitos', texto: `DPVAT em aberto: ${brl(dpvat)}` })
  const autu = deb.autuacoes_tramitacao
  const autuacoes = Array.isArray(autu) ? autu.length : (nadaConsta(autu) ? 0 : 1)
  if (autuacoes) estranho = true

  if (!nadaConsta(d.baixa_gravame)) { const t = texto(d.baixa_gravame); if (t) restricoes.push({ tipo: 'financeira', texto: `Gravame: ${t}` }) }
  if (/^\s*sim\s*$/i.test(String(d.restricoes_gerais ?? ''))) restricoes.push({
    // "SIM" reflete o cadastro (ex.: alienacao fiduciaria no SENATRAN do
    // RZJ5F09), nao uma restricao administrativa: texto neutro.
    tipo: 'cadastro', texto: 'Consta restrição no cadastro do DETRAN-PE (pode ser alienação/financiamento; veja as restrições acima)',
  })
  else if (!nadaConsta(d.restricoes_gerais) && !/^\s*n[aã]o\s*$/i.test(String(d.restricoes_gerais))) {
    const t = texto(d.restricoes_gerais); if (t) restricoes.push({ tipo: 'administrativa', texto: t })
  }

  if (estranho) log('[infosimples] DETRAN-PE com debito (ajustar parser): ' + JSON.stringify(semUrls(d)))

  return {
    ...blocoSoMultas('detran_pe', itens),
    multas_total_centavos: Math.round(Math.max(somaItens, multasTexto) * 100),
    ipva_total_centavos: Math.round(ipva * 100),
    licenciamento_centavos: Math.round(lic * 100),
    restricoes_detran: restricoes,
    autuacoes_em_andamento: autuacoes,
    autuacoes_itens: Array.isArray(autu) ? autuacoesItens(autu) : [],
  }
}

// ---------- DETRAN-ES (/detran/es/veiculo) ----------
//
// LGPD: a resposta traz `proprietario` e `proprietario_anterior` (NOMES),
// data_aquisicao e site_receipt. Whitelist: nada disso sai daqui, nem pro log
// (semUrls corta). multas/infracoes/debitos/recursos vieram vazios no teste:
// parser defensivo + log sem PII quando vier algo.

export function parsearDetranEs(data: any, hoje: Date = new Date(), log: (msg: string) => void = (m) => console.warn(m)) {
  const d = data || {}
  const texto = (v: any) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t || null }
  const nao = (v: any) => { const t = String(v ?? '').trim(); return !t || /^(n[aã]o|nenhum|nada\s+consta|sem\s+gravame|sem\s+restri)/i.test(t) }

  const multas = emAberto(listaDe(d.multas))
  const infracoes = emAberto(listaDe(d.infracoes))
  const debitos = listaDe(d.debitos)
  // Recurso deferido/encerrado (ex.: "Processo Deferido", 2020) nao esta em recurso.
  const recursos = emAberto(listaDe(d.recursos)).filter((r) => !/indeferid|julgad|encerrad|conclu/i.test(String(r?.situacao ?? '')))

  // debitos[]: classifica pelo texto (IPVA, licenciamento, seguro/taxa, resto = multa).
  // O ES manda o valor em normalizado_atual (com juros) / normalizado_corrigido.
  const rotuloDeb = (x: any) => String(x?.classe ?? x?.descricao ?? x?.tipo ?? x?.debito ?? '')
  const valorDeb = (x: any) => { const v = primeiro(x, ['normalizado_valor', 'normalizado_valor_atual', 'normalizado_atual', 'valor_atual', 'atual', 'normalizado_corrigido', 'valor_total', 'valor']); return typeof v === 'number' ? v : moeda(v) }
  // O item de multas[] do ES nao traz valor: o valor vem no debito cuja
  // descricao e o numero do auto (caso PVT3J49: "PRF-000100-J004903355-7463/00").
  const soAlnum = (t: any) => String(t ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const valorDoAuto = new Map<string, number>()
  for (const x of debitos) if (classeDoDebito(rotuloDeb(x)) === 'multa') valorDoAuto.set(soAlnum(rotuloDeb(x)), valorDeb(x))
  const comValor = (m: any) => {
    const it = multaGenerica(m)
    if (!(it.valor > 0)) { const v = valorDoAuto.get(soAlnum(it.auto)); if (v && v > 0) it.valor = v }
    return it
  }
  // multas[] = em aberto. infracoes[] so entra como item se multas[] vier vazio
  // (sem exemplo: evita somar a mesma multa duas vezes).
  const itens = (multas.length ? multas : infracoes).map(comValor)
  const emRecurso = recursos.map(comValor)
  let ipva = 0; let lic = 0; let outros = 0; let multaDeb = 0
  const ipvaItens: IpvaItem[] = []
  let licVencido = false
  for (const x of debitos) {
    const c = classeDoDebito(rotuloDeb(x)); const v = valorDeb(x)
    if (c === 'ipva') { ipva += v; const it = ipvaItemGenerico(x); if (it) ipvaItens.push(it) }
    else if (c === 'licenciamento') {
      lic += v
      const t = tsData(String(primeiro(x, ['data_vencimento', 'vencimento']) ?? ''))
      if (t > 0 && t < hoje.getTime()) licVencido = true
    } else if (c === 'seguro') outros += v
    else multaDeb += v
  }
  const somaItens = itens.reduce((a, i) => a + i.valor, 0)

  const restricoes: { tipo: string; texto: string }[] = []
  const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  if (outros > 0) restricoes.push({ tipo: 'outros_debitos', texto: `Taxas/seguro em aberto no DETRAN-ES: ${brl(outros)}` })
  if (!nao(d.gravame)) restricoes.push({ tipo: 'financeira', texto: texto(d.gravame)! })
  if (!nao(d.restricoes) && texto(d.restricoes) !== texto(d.gravame)) restricoes.push({ tipo: 'administrativa', texto: texto(d.restricoes)! })
  if (!nao(d.impedimentos)) restricoes.push({ tipo: 'administrativa', texto: texto(d.impedimentos)! })
  if (!nao(d.averbacao_judicial)) restricoes.push({ tipo: 'judiciaria', texto: `Averbação judicial: ${texto(d.averbacao_judicial)}` })
  if (!nao(d.indicativo_clonagem)) restricoes.push({ tipo: 'clonagem', texto: `Indicativo de clonagem no DETRAN-ES: ${texto(d.indicativo_clonagem)}` })
  const situacao = texto(d.situacao)
  if (situacao && !/em\s+circula/i.test(situacao)) restricoes.push({ tipo: 'situacao', texto: situacao })

  const ultimoLicAno = anoDe(d.ano_ultimo_licenciamento)
  const licAtrasadoAno = ultimoLicAno != null && (licVencido || ultimoLicAno <= hoje.getFullYear() - 2) ? ultimoLicAno : null

  if (multas.length || infracoes.length || debitos.length || recursos.length || restricoes.length) {
    log('[infosimples] DETRAN-ES com debito (ajustar parser): ' + JSON.stringify(semUrls({
      multas, infracoes, debitos, recursos, gravame: d.gravame, restricoes: d.restricoes, impedimentos: d.impedimentos,
      averbacao_judicial: d.averbacao_judicial, indicativo_clonagem: d.indicativo_clonagem, situacao: d.situacao,
    })))
  }

  return {
    ...blocoSoMultas('detran_es', itens, { multas_em_recurso: emRecurso }),
    multas_total_centavos: Math.round(Math.max(somaItens, multaDeb) * 100),
    ipva_total_centavos: Math.round(ipva * 100),
    ipva_itens: ordenarIpva(ipvaItens),
    licenciamento_centavos: Math.round(lic * 100),
    licenciamento_atrasado_ano: licAtrasadoAno,
    ultimo_licenciamento_ano: ultimoLicAno,
    // "2026 em 08/07/2026 através do Registro de Veículo (CRV)": a data do CRLV.
    licenciamento_em: dataLicenciamentoIso(d.ultimo_crlv),
    restricoes_detran: restricoes,
    autuacoes_em_andamento: multas.length ? infracoes.length : 0,
    autuacoes_itens: multas.length ? autuacoesItens(infracoes) : [],
  }
}

// ---------- Trava do login gov.br (BA e DF, mesma conta) ----------
//
// 608 = "Usuário e/ou senha inválidos": cada tentativa conta como senha errada
// na conta gov.br do Cesar, e repetir pode BLOQUEAR a conta. No primeiro 608
// (BA OU DF, a conta e a mesma) as duas UFs param de chamar neste processo (ate restart/deploy, que e quando alguem
// corrigiu a env) e manda alerta. Sem retry automatico.
let loginBaTravadoEm: string | null = null
export function loginBaTravado(): string | null { return loginBaTravadoEm }
export function destravarLoginBa(): void { loginBaTravadoEm = null }
/** Pro modo testar do backfill: mesma trava + alerta. */
export function travarLoginBaPublico(motivo: string): void { void travarLoginBa(motivo) }

async function travarLoginBa(motivo: string): Promise<void> {
  loginBaTravadoEm = new Date().toISOString()
  console.error('[infosimples] DETRAN BA/DF: login gov.br recusado (608); BA e DF travados ate restart.', motivo)
  try {
    await sendErrorEmail({
      endpoint: '/premium/detran-ba',
      errorMessage: `DETRAN BA/DF: login gov.br recusado (608: ${motivo}). As consultas BA e DF foram TRAVADAS neste container pra nao bloquear a conta gov.br. Confira NUXT_INFOSIMPLES_BA_CPF/SENHA no Coolify e faça redeploy.`,
      paraTambem: ['cesarcbhering@gmail.com'],
    })
  } catch { /* sem e-mail (teste/dev): o log acima fica */ }
}

// ---------- Custo por pedido (pro fin somar no P&L) ----------

/** Grava o custo de UMA chamada (sucesso ou erro). Fail-open: nunca derruba nada. */
// ---------- Bruto saneado (premium_custos.bruto, 14/out) ----------
//
// Aprovado pelo Lead/Cesar (caso PVT3J49: sem o bruto nao dava pra ver o que o
// DETRAN devolveu). Grava o data da resposta do Infosimples junto do custo, SEM
// dado pessoal: chave proibida sai inteira (proprietario, nomes, CPF/CNPJ,
// condutor/infrator, contrato/credor/SNG, endereco/contato, login) e tambem
// receipts, URLs, Pix e boleto. Dados do veiculo (placa, renavam, chassi,
// multas, debitos) ficam. Nunca em multas_consultas (freios do worker gov.br).
const CHAVE_PROIBIDA_BRUTO = /nome|propriet|cpf|cnpj|documento|condutor|infrator|responsavel|possuidor|arrendat|comprador|vendedor|outorg|credor|agente_financeiro|financeira|contrato|sng|endereco|logradouro|bairro|cep|telefone|celular|email|login|senha|receipt|url|pix|boleto|codigo_barras|linha_digitavel|qr_?code/i
export const TETO_BRUTO_BYTES = 256 * 1024

export function sanearBruto(o: any, prof = 0): any {
  if (prof > 10) return '…'
  if (Array.isArray(o)) return o.map((x) => sanearBruto(x, prof + 1))
  if (o && typeof o === 'object') {
    const out: Record<string, any> = {}
    for (const [k, v] of Object.entries(o)) {
      if (CHAVE_PROIBIDA_BRUTO.test(k)) continue
      out[k] = sanearBruto(v, prof + 1)
    }
    return out
  }
  return o
}

/** Bruto pronto pra coluna: saneado e no teto de tamanho (senao so as chaves). */
export function brutoParaGravar(data: any): any {
  if (data == null) return null
  const limpo = sanearBruto(data)
  const tam = JSON.stringify(limpo).length
  return tam <= TETO_BRUTO_BYTES ? limpo : { truncado: true, bytes: tam, chaves: estruturaChaves(limpo) }
}

export async function registrarCusto(
  supabase: any,
  opts: { pedidoId: string | null; fonte: string; preco: number; code: number; detalhe?: string | null; bruto?: any },
): Promise<void> {
  try {
    const linha: any = { pedido_id: opts.pedidoId, fonte: opts.fonte, preco: opts.preco || 0, code: opts.code ?? null }
    if (opts.detalhe) linha.detalhe = opts.detalhe
    const bruto = brutoParaGravar(opts.bruto)
    if (bruto != null) linha.bruto = bruto
    let r = await supabase.from('premium_custos').insert(linha)
    // Coluna `bruto`/`detalhe` ainda nao existe no banco (migration pendente):
    // grava sem ela. O custo nunca pode se perder por causa do diagnostico.
    if (r?.error && 'bruto' in linha) {
      delete linha.bruto
      r = await supabase.from('premium_custos').insert(linha)
    }
    if (r?.error && linha.detalhe) {
      delete linha.detalhe
      await supabase.from('premium_custos').insert(linha)
    }
  } catch (e: any) {
    console.warn('[infosimples] registrar custo falhou:', e?.message || e)
  }
}

// ---------- Orquestracao pos-entrega ----------

export type ResultadoCompletarDetran =
  | { ok: true; code: number; preco: number; multasCentavos: number; temAlgo: boolean }
  | { ok: false; pulado?: string; code?: number; preco?: number; motivo?: string }

// ---------- Saneador final (credenciamento SERPRO/Credencia, 01/out) ----------
//
// O que a Politica de Privacidade promete: da infracao em aberto do veiculo so
// saem numero do auto, data, hora, local, municipio/UF, orgao autuador, descricao, valor e
// vencimento. Nada do condutor infrator nem do proprietario, nada de pontuacao
// nem de medicao de equipamento (velocidade, etilometro), e infracao ja paga e
// descartada (nem contagem). Os parsers ja montam assim; este filtro e a
// garantia final, por LISTA DE PERMISSAO, no que vai pro snapshot.
export const CAMPOS_MULTA_PERMITIDOS = ['auto', 'descricao', 'dataInfracao', 'horaInfracao', 'local', 'municipio', 'uf', 'orgao', 'valor', 'dataVencimento'] as const

export function sanearMultaItem(m: any): Record<string, any> | null {
  if (!m || typeof m !== 'object') return null
  const out: Record<string, any> = {}
  for (const k of CAMPOS_MULTA_PERMITIDOS) if (m[k] !== undefined) out[k] = m[k]
  return out
}

/** Bloco DETRAN pronto pro snapshot: itens e recursos so com os campos permitidos, sem historico de pagas. */
export function sanearBlocoMultas<T extends Record<string, any>>(bloco: T): T {
  if (!bloco || typeof bloco !== 'object') return bloco
  const b: any = { ...bloco }
  if (Array.isArray(b.multas_itens)) b.multas_itens = b.multas_itens.map(sanearMultaItem).filter(Boolean)
  // Recurso so aparece com descricao e valor (14/out: item so com o auto, todo o
  // resto nulo, nao diz nada pra quem compra).
  if (Array.isArray(b.multas_em_recurso)) b.multas_em_recurso = b.multas_em_recurso.map(sanearMultaItem).filter((m: any) => m && m.descricao && Number(m.valor) > 0)
  delete b.historico_infracoes
  return b
}

/** data[0] do Infosimples -> bloco normalizado da UF (o que vai pro snapshot). */
export function blocoDetranDaUf(uf: UfDetran, data: any) {
  return sanearBlocoMultas(blocoDetranDaUfBruto(uf, data))
}

function blocoDetranDaUfBruto(uf: UfDetran, data: any) {
  if (uf === 'SC') return parsearDetranSc(data)
  if (uf === 'MG') return parsearDetranMg(data)
  if (uf === 'BA') return parsearDetranBa(data)
  if (uf === 'RS') return parsearDetranRs(data)
  if (uf === 'GO') return parsearDetranGo(data)
  if (uf === 'PR') return parsearDetranPr(data)
  if (uf === 'DF') return parsearDetranDf(data)
  if (uf === 'CE') return parsearDetranCe(data)
  if (uf === 'PA') return parsearDetranPa(data)
  if (uf === 'AM') return parsearDetranAm(data)
  if (uf === 'PE') return parsearDetranPe(data)
  if (uf === 'ES') return parsearDetranEs(data)
  if (uf === 'MA') return parsearDetranMa(data)
  if (uf === 'AC') return parsearDetranAc(data)
  if (uf === 'AL') return parsearDetranAl(data)
  if (uf === 'PI') return parsearDetranPi(data)
  if (uf === 'RR') return parsearDetranRr(data)
  if (uf === 'RO') return parsearDetranRo(data)
  if (uf === 'RN') return parsearDetranRn(data)
  if (uf === 'RJ') return parsearDetranRj(data)
  return detranParaMultas(parsearDetranSp(data))
}

/**
 * Nucleo awaitable: consulta o DETRAN da UF do veiculo e grava o bloco no
 * snapshot. Gated: SO veiculo registrado numa UF de DETRAN_UFS (UF do SENATRAN);
 * SP sempre, as demais so com multa RENAINF. 1 chamada por pedido (cache:
 * nao chama se o snapshot ja tem o bloco da fonte). O custo (header.price) e
 * gravado em TODA chamada, ate em erro. Usado pelo pos-entrega (fire-and-forget)
 * e pelo backfill admin (em serie).
 */
export async function completarDetran(
  supabase: any,
  pedido: { id: string; placa: string },
  ctx: { response: any; ignorarGate?: boolean; semRetry?: boolean; esperaRetryMs?: number; refazer?: boolean; ultimaTentativa?: boolean },
): Promise<ResultadoCompletarDetran> {
  const ufBruta = ufDaResposta(ctx.response)
  const uf = ufDetranSuportada(ufBruta)
  if (!uf) return { ok: false, pulado: `uf ${ufBruta || '?'} (so ${Object.keys(DETRAN_UFS).join('/')})` }
  const cfgUf = DETRAN_UFS[uf]
  if (!ctx.ignorarGate && !passaNoGateDetran(cfgUf.gate, ctx.response)) {
    return { ok: false, pulado: `${uf} so com RENAINF ou restricao` }
  }
  const renavam = renavamDaResposta(ctx.response)
  const chassi = chassiDaResposta(ctx.response)
  // A tela do relatorio pago ESPERA este bloco (ate ~2,5 min) quando o gate
  // vale. Todo caminho que nao vai trazer o bloco grava multas.status =
  // 'indisponivel' (sem `fonte`: o backfill por token sobrescreve depois), pra
  // a tela soltar o relatorio na hora em vez de esperar o limite.
  let indisponivel: string | null = null
  if (!renavam) indisponivel = 'sem renavam'
  else if ((cfgUf as any).exigeChassi && !chassi) indisponivel = 'sem chassi'
  else if (!infosimplesConfigurado(cfgUf.cert)) indisponivel = `infosimples nao configurado (${cfgUf.cert})`
  else if (usaLoginGovbr(cfgUf.cert) && loginBaTravado()) indisponivel = 'login gov.br travado (608)'

  if (indisponivel) {
    // NAO chama (nao custa).
    logIndisponivel(pedido.id, uf, null, indisponivel, 0)
    await marcarIndisponivel(supabase, pedido.id, uf)
    return { ok: false, pulado: indisponivel }
  }
  const snap = await lerSnapshot(supabase, pedido.id)
  if (!snap) return { ok: false, pulado: 'sem snapshot' }
  // `multas.fonte` marca que ja consultamos o Infosimples dessa UF (o
  // snapshot.multas antigo do gov.br nao tem fonte e e sobrescrito).
  // Excecao: bloco preenchido A MANO (preenchido_manual_em) e trocado pelo dado
  // oficial quando a consulta roda.
  const multasAtual = (snap as any).multas
  // refazer (backfill admin por token): reconsulta mesmo com o bloco da fonte,
  // pra corrigir bloco gravado por parser antigo (ex.: PVT3J49, ES, 14/out).
  if (multasAtual?.fonte === cfgUf.fonte && !multasAtual?.preenchido_manual_em && !ctx.refazer) {
    // Bloco de multas ja existe, mas sem o complemento (pedido de antes dele):
    // roda SO o complemento e junta. Multas nao sao consultadas de novo.
    // Bloco corrigido a mao (backfill_manual, ex.: JPQ6371) nunca e mexido.
    if ((cfgUf as any).complemento && multasAtual.status === 'ok' && !multasAtual.complemento_ok && !multasAtual.backfill_manual) {
      const comp = await buscarComplemento(supabase, pedido.id, uf, { placa: placaParaDetran(pedido.placa, ctx.response), renavam: renavam! })
      if (!comp) return { ok: false, pulado: 'complemento indisponivel' }
      const atual = (await lerSnapshot(supabase, pedido.id)) || snap
      const novo = juntarComplemento((atual as any).multas, comp)
      const { error } = await supabase.from('pedidos_premium').update({ relatorio_snapshot: { ...atual, multas: novo } }).eq('id', pedido.id)
      if (error) return { ok: false, motivo: 'update: ' + error.message }
      return { ok: true, code: 200, preco: 0, multasCentavos: novo.multas_total_centavos ?? 0, temAlgo: true }
    }
    // Consulta com o documento do dono que ficou esperando (chamada cortada no
    // meio, ou o documento que chegou depois): a fila do DETRAN retoma, solto.
    const comDocumento = consultaComDocumentoDaUf(uf)
    if (comDocumento && aguardaComDocumento(comDocumento, multasAtual)) void emVoo(comDocumento.nome, () => completarComDocumentoDoDono(supabase, pedido.id, comDocumento))
    return { ok: false, pulado: `ja tem ${cfgUf.fonte}` }
  }

  const placa = placaParaDetran(pedido.placa, ctx.response)
  // Cache de 24 h por placa (Relatorio 2.0): a mesma placa consultada de novo
  // no dia reusa o bloco ja montado, sem nova chamada paga. So entra no cache
  // bloco completo (status ok, com o detalhe das multas); indisponivel,
  // protegido e a reserva sem detalhe nunca. refazer (backfill) ignora o cache.
  const fonteCacheMultas = `multas_${uf.toLowerCase()}`
  const chaveCache = chaveDePlaca(placa)
  const hit = ctx.refazer ? null : await lerFonteCache<any>(supabase, fonteCacheMultas, chaveCache)
  if (hit?.status === 'ok' && hit.payload?.status === 'ok') {
    console.log(`[detran] cache uf=${uf} consultado_em=${hit.consultadoEm} pedido=${String(pedido.id).slice(0, 8)}`)
    return await gravarBlocoDetran(supabase, pedido, uf, cfgUf, snap, { ...hit.payload, consultadoEm: hit.consultadoEm }, { code: 200, preco: 0, placa, renavam: renavam!, cacheHit: true })
  }
  const params = { uf, placa, renavam: renavam!, chassi: (cfgUf as any).exigeChassi ? chassi : null }
  const t0 = Date.now()
  let res = await consultarDetranInfosimples(params)
  // Custo SEMPRE (ate em erro de parametro o Infosimples cobra).
  await registrarCusto(supabase, { pedidoId: pedido.id, fonte: cfgUf.fonteCusto, preco: res.preco, code: res.code, detalhe: detalheDaRecusa(res), bruto: brutoDoResultado(res) })
  if (usaLoginGovbr(cfgUf.cert) && res.code === 608) await travarLoginBa(res.codeMessage)
  // Proprietario bloqueou a consulta: status final, sem retry (cobra a cada vez).
  // Grava com `fonte`, entao backfill e reprocesso pulam este pedido depois.
  if (ehVeiculoProtegido(res)) {
    console.warn(`[detran] protegido uf=${uf} code=620 ms=${Date.now() - t0} pedido=${String(pedido.id).slice(0, 8)}`)
    await marcarProtegido(supabase, pedido.id, uf, cfgUf.fonte)
    return { ok: false, code: res.code, preco: res.preco, motivo: 'protegido pelo proprietario' }
  }
  // 1 nova tentativa pra timeout/rede (0) e erro na origem (605/609).
  if (CODIGOS_RETRY.has(res.code) && !ctx.semRetry) {
    console.warn(`[detran] retry uf=${uf} code=${res.code} ms=${Date.now() - t0} pedido=${String(pedido.id).slice(0, 8)}`)
    await esperarMs(ctx.esperaRetryMs ?? ESPERA_RETRY_MS)
    res = await consultarDetranInfosimples(params)
    await registrarCusto(supabase, { pedidoId: pedido.id, fonte: cfgUf.fonteCusto, preco: res.preco, code: res.code, detalhe: detalheDaRecusa(res), bruto: brutoDoResultado(res) })
  }

  let multas: any = null
  let cacheavel = false
  if (res.code === CODIGO_SEM_DADOS) {
    // 612: nada consta na fonte (nao e falha). Bloco ok vazio + complemento.
    multas = blocoSemDados(cfgUf.fonte, mensagemDaFonte(res))
    cacheavel = true
    if ((cfgUf as any).complemento) {
      multas = juntarComplemento(multas, await buscarComplemento(supabase, pedido.id, uf, { placa: placaParaDetran(pedido.placa, ctx.response), renavam: renavam! }))
    }
  } else if ((res.code !== 200 || !res.data) && uf === 'SP' && dispararPlanoBSp(res.code, ctx.ultimaTentativa)) {
    logIndisponivel(pedido.id, uf, res.code, detalheDaRecusa(res) || 'sem data', Date.now() - t0)
    // Plano B do SP (SEFAZ + DER, Cesar 11/nov/2026). Sem as duas partes:
    // indisponivel como antes, e a fila tenta de novo (so a parte que falhou paga).
    const pb = await consultarPlanoBSp(supabase, pedido.id, { placa, renavam: renavam! })
    if (!pb.bloco) {
      await marcarIndisponivel(supabase, pedido.id, uf)
      return { ok: false, code: pb.code, preco: res.preco, motivo: `detran ${res.code}; plano B ${pb.motivo}`.slice(0, 300) }
    }
    console.warn(`[detran] plano-b sefaz+der uf=SP code=${res.code} pedido=${String(pedido.id).slice(0, 8)}`)
    // Nao vai pro cache multas_sp: o proximo pedido da placa tenta o DETRAN de novo.
    multas = pb.bloco
  } else if (res.code !== 200 || !res.data) {
    logIndisponivel(pedido.id, uf, res.code, detalheDaRecusa(res) || 'sem data', Date.now() - t0)
    // Reserva (AL): o /infracoes falhou (609 frequente), mas o /veiculo traz o
    // total das infracoes, o licenciamento e as restricoes. Bloco sem o
    // detalhe de cada multa (multas_sem_detalhe) em vez de "indisponivel".
    const comp = (cfgUf as any).reservaPeloComplemento
      ? await buscarComplemento(supabase, pedido.id, uf, { placa: placaParaDetran(pedido.placa, ctx.response), renavam: renavam! })
      : null
    if (!comp || comp.multas_reserva_centavos == null) {
      await marcarIndisponivel(supabase, pedido.id, uf)
      return { ok: false, code: res.code, preco: res.preco, motivo: res.codeMessage || 'sem data' }
    }
    multas = juntarComplemento({ ...blocoSoMultas(cfgUf.fonte, []), multas_total_centavos: comp.multas_reserva_centavos, multas_sem_detalhe: true }, comp)
    console.warn(`[detran] reserva pelo complemento uf=${uf} code=${res.code} pedido=${String(pedido.id).slice(0, 8)}`)
  } else {
    multas = blocoDetranDaUf(uf, res.data)
    cacheavel = !!multas
    if (multas && (cfgUf as any).complemento) {
      multas = juntarComplemento(multas, await buscarComplemento(supabase, pedido.id, uf, { placa: placaParaDetran(pedido.placa, ctx.response), renavam: renavam! }))
    }
  }
  if (!multas) {
    // Formato que o parser nao reconhece (UF integrada so pela doc): nada de
    // valor inventado. Loga so a estrutura (chaves), sem valores nem nomes.
    console.warn(`[detran] formato-desconhecido uf=${uf} pedido=${String(pedido.id).slice(0, 8)} chaves=${JSON.stringify(estruturaChaves(res.data)).slice(0, 1500)}`)
    await marcarIndisponivel(supabase, pedido.id, uf)
    return { ok: false, code: res.code, preco: res.preco, motivo: 'formato desconhecido' }
  }
  multas = { ...multas, consultadoEm: new Date().toISOString() }
  // Complemento que falhou (complemento_ok falso) deixa o bloco incompleto: nao cacheia.
  if (cacheavel && multas.status === 'ok' && !multas.multas_sem_detalhe && (!(cfgUf as any).complemento || multas.complemento_ok)) {
    const { consultadoEm: _c, ...payload } = multas
    await gravarFonteCache(supabase, fonteCacheMultas, chaveCache, payload, 'ok')
  }
  return await gravarBlocoDetran(supabase, pedido, uf, cfgUf, snap, multas, { code: res.code, preco: res.preco, placa, renavam: renavam! })
}

/** Grava o bloco do DETRAN no snapshot (consulta nova ou cache) e solta o IPVA na SEFAZ quando falta. */
async function gravarBlocoDetran(supabase: any, pedido: any, uf: UfDetran, cfgUf: any, snap: any, multas: any,
  o: { code: number; preco: number; placa: string; renavam: string; cacheHit?: boolean }) {
  const res = { code: o.code, preco: o.preco }
  const { placa } = o
  const renavam = o.renavam
  // hodometro/restricoes podem faltar (plano B do SP nao traz: nao inventa lista vazia).
  const temAlgo = (multas.multas_itens?.length ?? 0) > 0 || (multas.hodometro?.length ?? 0) > 0 || (multas.restricoes_detran?.length ?? 0) > 0
    || !!multas.alerta_roubo_furto
    || (multas.ipva_total_centavos ?? 0) > 0 || (multas.licenciamento_centavos ?? 0) > 0 || multas.licenciamento_atrasado_ano != null
  // Grava no MESMO campo que a secao "Multas e débitos" consome (reuso da UI).
  // Rele o snapshot ANTES de gravar: a chamada pode levar ate 2 min e o recall
  // pode ter gravado no meio; espalhar o snapshot velho apagaria o recall.
  const atual = (await lerSnapshot(supabase, pedido.id)) || snap
  // Bloco preenchido a mao com MAIS multas que o oficial: fica o manual (so
  // troca se o oficial vier igual ou mais completo).
  const manual = (atual as any).multas
  if (manual?.preenchido_manual_em && (manual.multas_itens?.length || 0) > multas.multas_itens.length) {
    return { ok: false, code: res.code, preco: res.preco, motivo: 'manual mais completo, mantido' }
  }
  if ((cfgUf as any).ipvaSefaz?.sempre && !((multas.ipva_total_centavos ?? 0) > 0)) multas.ipva_pendente_sefaz = true
  // Consulta com o documento do dono (MG: IPVA na SEFAZ-MG; RJ: multas no nada
  // consta). Quem decide se chama (plano, cache da placa, documento) e
  // completarComDocumentoDoDono, solto logo abaixo.
  const comDocumento = consultaComDocumentoDaUf(uf)
  if (comDocumento?.precisa(multas)) {
    multas[comDocumento.marcas.pendente] = true
    multas[comDocumento.marcas.pendenteEm] = new Date().toISOString()
  }
  const { error } = await supabase
    .from('pedidos_premium')
    .update({ relatorio_snapshot: { ...atual, multas } })
    .eq('id', pedido.id)
  if (error) return { ok: false, code: res.code, preco: res.preco, motivo: 'update: ' + error.message }
  // IPVA na SEFAZ (AL): so com debito de IPVA apontado; (DF): sempre que o
  // DETRAN nao trouxe IPVA. LENTO no AL (~170 s): roda
  // solto depois do bloco gravado e atualiza so os campos do IPVA.
  if (multas.ipva_pendente_sefaz && (cfgUf as any).ipvaSefaz) {
    void emVoo('sefaz-ipva', () => completarIpvaSefaz(supabase, pedido.id, uf, { placa, renavam: renavam! }))
  }
  if (comDocumento && multas[comDocumento.marcas.pendente]) void emVoo(comDocumento.nome, () => completarComDocumentoDoDono(supabase, pedido.id, comDocumento))
  return { ok: true, code: res.code, preco: res.preco, multasCentavos: multas.multas_total_centavos, temAlgo, ...(o.cacheHit ? { cacheHit: true } : {}) }
}

const esperarMs = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * IPVA na SEFAZ da UF (hoje so AL), depois do bloco gravado. Grava o custo
 * sempre; atualiza so ipva_itens/ipva_total_centavos no bloco. Falha: o bloco
 * fica com ipva_sefaz_indisponivel (a tela diz que o valor nao veio). Nunca lanca.
 * MG (pela SEFAZ-MG, com o documento do dono) fica em completarComDocumentoDoDono.
 */
export async function completarIpvaSefaz(supabase: any, pedidoId: string, uf: UfDetran, params: { placa: string; renavam: string }): Promise<boolean> {
  const sef: any = (DETRAN_UFS[uf] as any).ipvaSefaz
  if (!sef) return false
  try {
    // Cache de 24 h por placa (mesma regra do bloco do DETRAN): so resultado
    // completo (200 com itens parseados, ou 612 = nada em aberto); falha nunca.
    const fonteCacheIpva = `ipva_sefaz_${uf.toLowerCase()}`
    const chaveCache = chaveDePlaca(params.placa)
    const hit = await lerFonteCache<{ itens: any[] }>(supabase, fonteCacheIpva, chaveCache)
    let itens: any[] | null = null
    let res: any = { code: 0 }
    if (hit?.status === 'ok' && Array.isArray(hit.payload?.itens)) {
      itens = hit.payload.itens
      console.log(`[detran] cache sefaz-ipva uf=${uf} consultado_em=${hit.consultadoEm} pedido=${String(pedidoId).slice(0, 8)}`)
    } else {
      res = await consultarDetranInfosimples({ uf, placa: params.placa, renavam: params.renavam, path: sef.path, timeoutS: sef.timeoutS, semCredencial: !!sef.semCredencial, soRenavam: !!sef.soRenavam })
      await registrarCusto(supabase, { pedidoId, fonte: sef.fonteCusto, preco: res.preco, code: res.code, detalhe: detalheDaRecusa(res), bruto: brutoDoResultado(res) })
      // 612 "nenhum registro encontrado" = nada em aberto na SEFAZ (cobrado igual).
      const parser = uf === 'DF' ? parsearIpvaSefazDf : parsearIpvaSefazAl
      itens = res.code === CODIGO_SEM_DADOS ? [] : res.code === 200 ? parser(res.data) : null
      if (itens) await gravarFonteCache(supabase, fonteCacheIpva, chaveCache, { itens }, 'ok')
    }
    const atual = await lerSnapshot(supabase, pedidoId)
    const m = (atual as any)?.multas
    if (!atual || !m) return false
    const novo: any = { ...m }
    delete novo.ipva_pendente_sefaz
    if (itens) {
      novo.ipva_itens = itens
      novo.ipva_total_centavos = itens.reduce((a, x) => a + x.valor_centavos, 0)
      novo.ipva_fonte = `sefaz_${uf.toLowerCase()}`
      delete novo.ipva_sefaz_indisponivel
    } else {
      novo.ipva_sefaz_indisponivel = true
      logIndisponivel(pedidoId, `${uf}-sefaz-ipva`, res.code, detalheDaRecusa(res) || 'sem data', 0)
    }
    const { error } = await supabase.from('pedidos_premium').update({ relatorio_snapshot: { ...atual, multas: novo } }).eq('id', pedidoId)
    return !error && !!itens
  } catch (e: any) {
    console.warn('[infosimples] sefaz ipva falhou:', e?.message || e)
    return false
  }
}

// ---------- Consultas com o documento do dono (Cesar, 18/11/2026) ----------
//
// Duas fontes pedem o CPF ou CNPJ do dono, alem do renavam:
//  - SEFAZ-MG (/sefaz/mg/debitos-ipva): o valor do IPVA em atraso, que o
//    DETRAN-MG nao traz (so o ANO do ultimo IPVA pago);
//  - DETRAN-RJ (/detran/rj/nada-consta): as multas, que a consulta de
//    restricoes do RJ nao traz.
// Cada uma custa R$0,24 e so roda na Completa. O documento vem da resposta da
// base parceira 2 (historico veicular), que so existe na tabela restrita
// parceiro_historico_chamadas: e lido no servidor na hora da chamada e nunca
// vai pro snapshot, pro fonte_cache, pro premium_custos (detalhe e bruto), pro
// log nem pro JSON do relatorio, e o nome do dono tambem nao.
//
// O bloco do DETRAN e a resposta da parceira chegam em momentos diferentes
// (pos-entrega solto ou fila). Quem chega por ultimo dispara: a gravacao do
// bloco do DETRAN marca a consulta como pendente; sem documento ainda, o bloco
// fica marcado "sem documento" e a resposta da parceira que chegar depois
// dispara; o job do DETRAN na fila retoma o que ficou esperando. Uma chamada
// so por pedido: lock por pedido no banco e o estado do bloco relido com o lock.

const semAcentoMaiusculo = (s: any) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
const soAlfanumerico = (v: any) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')

export interface DocumentoDono { tipo: 'cpf' | 'cnpj'; numero: string }

function cpfValido(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false
  for (const n of [9, 10]) {
    let s = 0
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i)
    if (((s * 10) % 11) % 10 !== Number(d[n])) return false
  }
  return true
}

function cnpjValido(d: string): boolean {
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false
  for (const n of [12, 13]) {
    let s = 0
    for (let i = 0; i < n; i++) s += Number(d[i]) * (((n - 1 - i) % 8) + 2)
    const r = s % 11
    if ((r < 2 ? 0 : 11 - r) !== Number(d[n])) return false
  }
  return true
}

/** Dono atual na resposta da base parceira 2: o documento completo (ou null) e os nomes, estes so pra tirar de texto de erro. */
export interface DonoAtual { doc: DocumentoDono | null; nomes: string[] }

function donoAtualDaResposta(bruto: any, chassiVeiculo?: string | null): DonoAtual | null {
  const d = bruto && typeof bruto === 'object' && bruto.dados && typeof bruto.dados === 'object' ? bruto.dados : null
  if (!d) return null
  // Resposta de OUTRO chassi: o dono e outra pessoa (mesma regra de historicoDoVeiculo).
  const deles = soAlfanumerico(d.chassi ?? d.veiculo?.chassi)
  const nosso = soAlfanumerico(chassiVeiculo)
  if (deles.length === 17 && nosso.length === 17 && deles !== nosso) return null
  const atual = d.proprietarios?.proprietario_atual
  if (!atual || typeof atual !== 'object') return null
  const nomes = [atual.nome, atual.razao_social].filter((x: any) => typeof x === 'string' && x.trim().length >= 3).map((x: string) => x.trim())
  // So o documentoOriginal (o `documento` vem mascarado). Mascara (* ou X) = sem documento.
  const original = atual.documentoOriginal
  if (typeof original !== 'string' || /[*xX]/.test(original)) return { doc: null, nomes }
  const n = original.replace(/[\s./-]/g, '')
  const doc: DocumentoDono | null = /^\d{11}$/.test(n) && cpfValido(n) ? { tipo: 'cpf', numero: n }
    : /^\d{14}$/.test(n) && cnpjValido(n) ? { tipo: 'cnpj', numero: n } : null
  return { doc, nomes }
}

/** CPF (11 digitos) ou CNPJ (14) completo e valido do dono atual; mascarado, ausente ou de outro chassi = null. */
export function documentoDoDonoAtual(bruto: any, chassiVeiculo?: string | null): DocumentoDono | null {
  return donoAtualDaResposta(bruto, chassiVeiculo)?.doc ?? null
}

/**
 * Dono atual do veiculo do pedido, lido da resposta PAGA da base parceira 2 na
 * tabela restrita: a do proprio pedido; sem ela, e SO se o pedido foi servido
 * pelo cache da parceira (linha cache_hit, sem chamada propria), a mais
 * recente da mesma placa dentro da validade desse cache. Pedido com chamada
 * propria ainda em voo espera a resposta dele (revisao do PR #762). Resposta
 * de outro chassi = null. Sai daqui so pro corpo da chamada.
 */
export async function documentoDoDono(supabase: any, pedido: { id: string; placa: string }, chassi: string | null): Promise<DonoAtual | null> {
  const tabela = 'parceiro_historico_chamadas'
  const { data: proprio } = await supabase.from(tabela).select('resposta_bruta')
    .eq('pedido_id', pedido.id).eq('cobrada', true).order('criado_em', { ascending: false }).limit(1).maybeSingle()
  if (proprio) return donoAtualDaResposta(proprio.resposta_bruta, chassi)
  const { data: doCache } = await supabase.from(tabela).select('id')
    .eq('pedido_id', pedido.id).eq('cache_hit', true).limit(1).maybeSingle()
  if (!doCache) return null
  const placa = chaveDePlaca(pedido.placa)
  if (!placa) return null
  const desde = new Date(Date.now() - ttlDaFonte(FONTE_CACHE_HISTORICO)).toISOString()
  const { data: daPlaca } = await supabase.from(tabela).select('resposta_bruta')
    .eq('placa', placa).eq('cobrada', true).gte('criado_em', desde).order('criado_em', { ascending: false }).limit(1).maybeSingle()
  return daPlaca ? donoAtualDaResposta(daPlaca.resposta_bruta, chassi) : null
}

/** Texto sem o documento do dono, com ou sem pontuacao. */
function semDocumentoNoTexto(texto: string, dono: DonoAtual | null): string {
  return dono?.doc ? String(texto).replace(new RegExp(dono.doc.numero.split('').join('[\\s./-]*'), 'g'), '<doc>') : String(texto)
}

/** Texto de erro sem o documento e sem o nome do dono, alem do que semDadoPessoal ja tira. */
function semDono(texto: string, dono: DonoAtual | null): string {
  let s = semDocumentoNoTexto(String(texto || ''), dono)
  for (const nome of dono?.nomes || []) {
    const alvo = semAcentoMaiusculo(nome).replace(/\s+/g, ' ').trim()
    const t = semAcentoMaiusculo(s).replace(/\s+/g, ' ')
    if (alvo && t.includes(alvo)) s = t.split(alvo).join('<nome>')
  }
  return semDadoPessoal(s)
}

/** Erro pro premium_custos.bruto: code, mensagens sem o dono e o header seguro (nunca os parametros). */
function brutoDeErroComDocumento(res: ResultadoDetran, dono: DonoAtual | null): any {
  const e: any = res.erroBruto || {}
  const limpo = (t: any) => semDono(String(t ?? ''), dono).slice(0, 300)
  return {
    code: e.code ?? res.code,
    code_message: limpo(e.code_message ?? res.codeMessage),
    errors: (Array.isArray(e.errors) ? e.errors : res.erros || []).map(limpo),
    header: e.header && typeof e.header === 'object' ? e.header : {},
  }
}

/** Formato que o parser nao conhece: so os NOMES das chaves (sem valores), pra ajustar o parser. */
function brutoFormatoDesconhecido(data: any): any {
  const { identificacao: _i, tipo_identificacao: _t, nome_razao_social: _n, ...resto } = data || {}
  return { formato_desconhecido: true, chaves: estruturaChaves(resto) }
}

/** Uma fonte consultada com o documento do dono (config por UF em CONSULTAS_COM_DOCUMENTO). */
export interface ConsultaComDocumento {
  /** Nome curto: lock por pedido e tarefa solta. */
  nome: string
  /** Rotulo dos logs de indisponivel. */
  rotulo: string
  uf: UfDetran
  path: string
  fonteCusto: string
  timeoutS: number
  /** fonte_cache por placa (24 h), so com os itens limpos. */
  fonteCache: string
  /**
   * Marcas no bloco: chamada pendente (a tela espera) com a hora em que foi
   * marcada (vence em 15 min), sem documento (a resposta da parceira dispara
   * de novo) e falha (de vez).
   */
  marcas: { pendente: string; pendenteEm: string; semDocumento: string; indisponivel: string }
  /** Gatilho, so pelo bloco do DETRAN (sem olhar as marcas). */
  precisa: (bloco: any) => boolean
  /**
   * O que a resposta vale para o bloco: os itens limpos (lista vazia = nada em
   * aberto) ou null (indisponivel; num 200, formato desconhecido). Cada fonte
   * decide o 612 (MG: com sinal de atraso no DETRAN, indisponivel).
   */
  itens: (res: ResultadoDetran, bloco: any) => any[] | null
  /** Itens -> campos gravados no bloco. */
  campos: (itens: any[]) => Record<string, any>
  /** data[0] de um 200 -> premium_custos.bruto, so com o que serve. */
  bruto: (data: any, dono: DonoAtual | null) => any
}

/** O bloco espera esta consulta: chamada marcada como pendente ou documento do dono que ainda nao veio. */
export function aguardaComDocumento(c: ConsultaComDocumento, bloco: any): boolean {
  return c.precisa(bloco) && (bloco[c.marcas.pendente] === true || bloco[c.marcas.semDocumento] === true)
}

/** Lease do lock por pedido: cobre a chamada (timeout + o nosso abort) e as gravacoes. */
export const LOCK_DOCUMENTO_S = 240
let esperaLockDocumentoMs = 3000
/** So pra testes: intervalo entre as olhadas de quem espera o lock. */
export function _definirEsperaLockDocumento(ms: number): void { esperaLockDocumentoMs = ms }

export type ResultadoComDocumento =
  | { feito: 'ok'; cache: boolean }
  | { feito: 'sem_documento' }
  | { feito: 'indisponivel'; code: number }
  | { feito: 'pulado'; motivo: string }

async function lerPedidoComDocumento(supabase: any, pedidoId: string): Promise<{ relatorio_snapshot: any; plano: string | null; placa: string } | null> {
  const { data } = await supabase.from('pedidos_premium').select('relatorio_snapshot,plano,placa').eq('id', pedidoId).maybeSingle()
  return data?.relatorio_snapshot && typeof data.relatorio_snapshot === 'object' ? data : null
}

/** Grava campos no bloco do DETRAN da UF, sem as marcas (rele o snapshot antes: outra fonte pode ter gravado no meio). */
async function gravarNoBlocoComDocumento(supabase: any, pedidoId: string, c: ConsultaComDocumento, campos: Record<string, any>): Promise<boolean> {
  const atual = await lerSnapshot(supabase, pedidoId)
  const m = (atual as any)?.multas
  if (!atual || !m || m.fonte !== DETRAN_UFS[c.uf].fonte) return false
  const novo: any = { ...m }
  for (const k of Object.values(c.marcas)) delete novo[k]
  Object.assign(novo, campos)
  const { error } = await supabase.from('pedidos_premium').update({ relatorio_snapshot: { ...atual, multas: novo } }).eq('id', pedidoId)
  return !error
}

/** job_lock_pegar (lease no banco). Lanca quando o banco nao responde. */
async function pegarLockComDocumento(supabase: any, nome: string, dono: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('job_lock_pegar', { p_nome: nome, p_dono: dono, p_segundos: LOCK_DOCUMENTO_S })
  if (error) throw new Error(error.message)
  return data === true
}

/** Solta o lock no fim (vence o lease agora), pra quem esta esperando reavaliar na hora. */
async function soltarLockComDocumento(supabase: any, nome: string, dono: string): Promise<void> {
  try {
    await supabase.from('job_lock').update({ ate: new Date(Date.now() - 1000).toISOString() }).eq('nome', nome).eq('dono', dono)
  } catch { /* o lease vence sozinho */ }
}

/**
 * Executa a consulta com o documento do dono de UM pedido. Chamada pela
 * gravacao do bloco do DETRAN, pela resposta da base parceira 2 e pelo job do
 * DETRAN na fila; so age com o bloco esperando (aguardaComDocumento). Com o
 * lock do pedido (quem nao pega espera e reavalia): fora da Completa so tira a
 * marca; cache da placa (24 h) sem chamada; sem documento completo do dono,
 * marca "sem documento" e indisponivel, sem chamada; com ele, UMA chamada
 * (custo sempre, bruto limpo) e os itens no bloco (o que a resposta vale e da
 * fonte: c.itens). Falha da fonte: indisponivel de vez. Nunca lanca.
 */
export async function completarComDocumentoDoDono(
  supabase: any,
  pedidoId: string,
  c: ConsultaComDocumento,
  deps: { esperar?: (ms: number) => Promise<void>; donoLock?: string } = {},
): Promise<ResultadoComDocumento> {
  const ref = String(pedidoId).slice(0, 8)
  const nomeLock = `${c.nome}:${pedidoId}`
  const donoLock = deps.donoLock ?? `${process.pid}:${Math.random().toString(36).slice(2, 10)}`
  const esperar = deps.esperar ?? esperarMs
  let comLock = false
  try {
    // Olhada sem lock: so bloco esperando esta consulta segue.
    let p = await lerPedidoComDocumento(supabase, pedidoId)
    if (!p || !aguardaComDocumento(c, p.relatorio_snapshot.multas)) return { feito: 'pulado', motivo: 'nada esperando' }
    // Outra execucao com o lock (o outro gatilho): espera ela terminar e reavalia.
    const voltas = Math.ceil((LOCK_DOCUMENTO_S * 1000) / Math.max(1, esperaLockDocumentoMs)) + 1
    for (let i = 0; i < voltas; i++) {
      comLock = await pegarLockComDocumento(supabase, nomeLock, donoLock)
      if (comLock) break
      await esperar(esperaLockDocumentoMs)
      p = await lerPedidoComDocumento(supabase, pedidoId)
      if (!p || !aguardaComDocumento(c, p.relatorio_snapshot.multas)) return { feito: 'pulado', motivo: 'feito por outra execucao' }
    }
    if (!comLock) return { feito: 'pulado', motivo: 'lock ocupado' }

    // Estado de agora, com o lock.
    p = await lerPedidoComDocumento(supabase, pedidoId)
    const snap = p?.relatorio_snapshot
    if (!p || !aguardaComDocumento(c, snap.multas)) return { feito: 'pulado', motivo: 'nada esperando' }
    if (!fonteNoPlano('historico_veicular', p.plano)) {
      await gravarNoBlocoComDocumento(supabase, pedidoId, c, {})
      return { feito: 'pulado', motivo: 'fora do plano' }
    }
    const response = snap.consulta?.response
    const renavam = renavamDaResposta(response)
    const placa = placaParaDetran(p.placa, response)
    if (!renavam || !infosimplesConfigurado('nenhum')) {
      await gravarNoBlocoComDocumento(supabase, pedidoId, c, { [c.marcas.indisponivel]: true })
      logIndisponivel(pedidoId, c.rotulo, null, !renavam ? 'sem renavam' : 'infosimples nao configurado', 0)
      return { feito: 'indisponivel', code: 0 }
    }

    // Cache de 24 h por placa, so com os itens limpos: dispensa o documento.
    const chaveCache = chaveDePlaca(placa)
    const hit = await lerFonteCache<{ itens: any[] }>(supabase, c.fonteCache, chaveCache)
    if (hit?.status === 'ok' && Array.isArray(hit.payload?.itens)) {
      console.log(`[detran] cache ${c.rotulo} consultado_em=${hit.consultadoEm} pedido=${ref}`)
      await gravarNoBlocoComDocumento(supabase, pedidoId, c, c.campos(hit.payload.itens))
      return { feito: 'ok', cache: true }
    }

    // Documento do dono: so da resposta da parceira deste veiculo.
    const dono = snap.historicoVeicular?.status === 'divergente' ? null : await documentoDoDono(supabase, { id: pedidoId, placa: p.placa }, chassiDaResposta(response))
    if (!dono?.doc) {
      await gravarNoBlocoComDocumento(supabase, pedidoId, c, { [c.marcas.indisponivel]: true, [c.marcas.semDocumento]: true })
      console.warn(`[detran] ${c.rotulo} sem documento completo do dono, sem chamada pedido=${ref}`)
      return { feito: 'sem_documento' }
    }
    // Veio da espera do documento, ou de uma marca vencida (retomada): a tela volta a esperar a consulta.
    if (!pendenteAtivo(snap.multas, c.marcas.pendente)) {
      await gravarNoBlocoComDocumento(supabase, pedidoId, c, { [c.marcas.pendente]: true, [c.marcas.pendenteEm]: new Date().toISOString() })
    }

    const res = await consultarDetranInfosimples({
      uf: c.uf, placa, renavam, path: c.path, timeoutS: c.timeoutS, semCredencial: true, soRenavam: true, semComprovante: true,
      parametros: { [dono.doc.tipo]: dono.doc.numero },
    })
    // Cobrado igual em qualquer codigo (custo logo abaixo).
    const itens = c.itens(res, snap.multas)
    const dados = res.code === 200 && res.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : null
    const detalhe = res.code === 200 ? null : (semDono(detalheDaRecusa(res) || '', dono) || null)
    const bruto = dados ? (itens ? c.bruto(dados, dono) : brutoFormatoDesconhecido(dados)) : brutoDeErroComDocumento(res, dono)
    await registrarCusto(supabase, { pedidoId, fonte: c.fonteCusto, preco: res.preco, code: res.code, detalhe, bruto })
    if (itens) {
      await gravarFonteCache(supabase, c.fonteCache, chaveCache, { itens }, 'ok')
      await gravarNoBlocoComDocumento(supabase, pedidoId, c, c.campos(itens))
      return { feito: 'ok', cache: false }
    }
    await gravarNoBlocoComDocumento(supabase, pedidoId, c, { [c.marcas.indisponivel]: true })
    logIndisponivel(pedidoId, c.rotulo, res.code, detalhe || 'sem data', 0)
    return { feito: 'indisponivel', code: res.code }
  } catch (e: any) {
    console.warn(`[infosimples] ${c.rotulo} falhou:`, semDadoPessoal(String(e?.message || e)).slice(0, 200))
    return { feito: 'pulado', motivo: 'erro' }
  } finally {
    if (comLock) await soltarLockComDocumento(supabase, nomeLock, donoLock)
  }
}

// ----- SEFAZ-MG: IPVA em atraso no DETRAN-MG -----

/** Restricao do DETRAN que fala em debito de IPVA ("VEICULO AUTUADO POR DEBITO DE IPVA"). Isencao nao conta. */
export function restricaoDeDebitoIpva(texto: any): boolean {
  const t = semAcentoMaiusculo(texto)
  return /\bIPVA\b/.test(t) && /DEBITO|ATRAS|DIVIDA|PENDENC|INADIMPL|EM ABERTO/.test(t)
}

/** Ano e mes no fuso de Brasilia (o servidor roda em UTC). */
function anoMesBrasilia(d: Date): { ano: number; mes: number } {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: 'numeric' }).formatToParts(d)
  const parte = (tipo: string) => Number(partes.find((x) => x.type === tipo)?.value)
  return { ano: parte('year'), mes: parte('month') }
}

/**
 * IPVA em atraso pelo bloco do DETRAN-MG (ano e mes de Brasilia): o ultimo
 * ano pago (ipva_pago_ano) e anterior ao ano corrente, ou ha restricao de
 * debito de IPVA. De janeiro a marco o IPVA do ano ainda esta no prazo (cota
 * unica e parcelas vencem nesses meses): so conta o pago antes do ano passado
 * (revisao do PR #762). Sem ano pago e sem restricao, nao ha sinal de atraso.
 */
export function ipvaMgAtrasado(bloco: any, hoje: Date = new Date()): boolean {
  const agora = anoMesBrasilia(hoje)
  const limite = agora.mes <= 3 ? agora.ano - 1 : agora.ano
  const ano = Number(bloco?.ipva_pago_ano)
  if (bloco?.ipva_pago_ano != null && Number.isInteger(ano) && ano > 1900 && ano < limite) return true
  return (Array.isArray(bloco?.restricoes_detran) ? bloco.restricoes_detran : []).some((r: any) => restricaoDeDebitoIpva(r?.texto))
}

/**
 * Gatilho da SEFAZ-MG: bloco do DETRAN-MG pronto (status ok, nao preenchido a
 * mao), IPVA em atraso e nenhum valor de IPVA (nem do DETRAN nem da SEFAZ).
 */
export function precisaIpvaSefazMg(bloco: any, hoje: Date = new Date()): boolean {
  if (!bloco || typeof bloco !== 'object') return false
  if (bloco.fonte !== DETRAN_UFS.MG.fonte || bloco.status !== 'ok') return false
  if (bloco.backfill_manual || bloco.preenchido_manual_em || bloco.ipva_fonte) return false
  if (Number(bloco.ipva_total_centavos) > 0) return false
  if (Array.isArray(bloco.ipva_itens) && bloco.ipva_itens.some((x: any) => Number(x?.valor_centavos) > 0)) return false
  return ipvaMgAtrasado(bloco, hoje)
}

/**
 * SEFAZ-MG: debitos_adm (fase administrativa) e debitos_divida_ativa
 * (inscritos), cada um {exercicio, valor, normalizado_valor}. Um IpvaItem por
 * debito, sem vencimento (a fonte nao traz). O mesmo exercicio com o mesmo
 * valor nas DUAS listas e o mesmo debito: conta uma vez, como divida ativa.
 * Nunca le identificacao, tipo_identificacao nem nome_razao_social. Listas
 * vazias = nada em aberto; sem as listas = formato desconhecido (null).
 */
export function parsearIpvaSefazMg(data: any): (IpvaItem & { divida_ativa?: true })[] | null {
  const d = Array.isArray(data) ? data[0] : data
  if (!d || typeof d !== 'object') return null
  if (!Array.isArray(d.debitos_adm) && !Array.isArray(d.debitos_divida_ativa)) return null
  const valor = (v: any) => (typeof v === 'number' ? (Number.isFinite(v) ? v : 0) : moeda(v))
  const item = (x: any): IpvaItem | null => {
    const v = valor(x?.normalizado_valor ?? x?.valor)
    return v > 0 ? { ano: anoDe(x?.exercicio), vencimento: null, valor_centavos: Math.round(v * 100) } : null
  }
  const doTipo = (v: any) => listaDe(v).map(item).filter((x): x is IpvaItem => !!x)
  const chave = (x: IpvaItem) => `${x.ano ?? ''}|${x.valor_centavos}`
  const ativa = doTipo(d.debitos_divida_ativa).map((x) => ({ ...x, divida_ativa: true as const }))
  const repetidos = new Map<string, number>()
  for (const x of ativa) repetidos.set(chave(x), (repetidos.get(chave(x)) ?? 0) + 1)
  const adm = doTipo(d.debitos_adm).filter((x) => {
    const n = repetidos.get(chave(x)) ?? 0
    if (n > 0) repetidos.set(chave(x), n - 1)
    return n === 0
  })
  return ordenarIpva<IpvaItem & { divida_ativa?: true }>([...adm, ...ativa])
}

/**
 * O que a resposta da SEFAZ-MG vale para o bloco: os itens (lista vazia = nada
 * em aberto) ou null (indisponivel). O 612 ("a consulta nao retornou dados")
 * so vale como nada em aberto SEM sinal de atraso no DETRAN-MG. Com o DETRAN
 * apontando atraso, o mais provavel e o documento nao bater com o renavam (o
 * dono trocou): indisponivel, nunca "nada a pagar" (Lead, 18/11/2026). Pelo
 * gatilho, a chamada so sai com sinal de atraso.
 */
export function itensSefazMg(res: ResultadoDetran, bloco: any): (IpvaItem & { divida_ativa?: true })[] | null {
  if (res.code === CODIGO_SEM_DADOS) return ipvaMgAtrasado(bloco) ? null : []
  return res.code === 200 ? parsearIpvaSefazMg(res.data) : null
}

/** premium_custos.bruto da SEFAZ-MG: so os debitos (exercicio e valor). Nunca nome_razao_social, identificacao nem tipo_identificacao. */
export function brutoSefazMg(data: any): any {
  const lista = (v: any) => listaDe(v).map((x: any) => ({
    exercicio: x.exercicio == null ? null : String(x.exercicio).slice(0, 20),
    valor: x.valor == null ? null : String(x.valor).slice(0, 40),
    normalizado_valor: typeof x.normalizado_valor === 'number' ? x.normalizado_valor : null,
  }))
  return { debitos_adm: lista(data?.debitos_adm), debitos_divida_ativa: lista(data?.debitos_divida_ativa) }
}

const camposIpvaSefazMg = (itens: IpvaItem[]) => ({
  ipva_itens: itens,
  ipva_total_centavos: itens.reduce((a, x) => a + x.valor_centavos, 0),
  ipva_fonte: 'sefaz_mg',
})

// ----- DETRAN-RJ: multas pelo nada consta -----

/** Gatilho do nada consta: bloco do DETRAN-RJ pronto (nao preenchido a mao), com os debitos ainda nao consultados. */
export function precisaNadaConstaRj(bloco: any): boolean {
  if (!bloco || typeof bloco !== 'object') return false
  if (bloco.fonte !== DETRAN_UFS.RJ.fonte || bloco.status !== 'ok') return false
  if (bloco.backfill_manual || bloco.preenchido_manual_em || bloco.multas_fonte) return false
  return bloco.debitos_indisponiveis === true
}

/**
 * Paga, quitada, cancelada (e afins) sai (regra do Cesar, 14/out, como a
 * SITUACAO_ENCERRADA). "NAO PAGO" e em aberto; recurso INdeferido tambem (so o
 * deferido encerra: o \b no DEFERID, revisao 3 do PR #762).
 */
const ENCERRADA_RJ = /\bPAG[AO]S?\b|QUITAD|CANCELAD|\bDEFERID|BAIXAD|ARQUIVAD|PRESCRIT/
function multaRjEncerrada(x: any): boolean {
  return [x?.status_de_pagamento, x?.situacao].some((v) => ENCERRADA_RJ.test(semAcentoMaiusculo(v).replace(/\bNAO\s+PAG[AO]S?\b/g, ' ')))
}

/** Uma multa do nada consta no formato do relatorio (o mesmo do multaGenerica), so com os campos permitidos. */
function multaNadaConstaRj(x: any): DetranMulta {
  const texto = (v: any) => { const t = typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim() : ''; return t && t !== '--' ? t.slice(0, 200) : null }
  const isoBr = (v: any) => { const i = String(v ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/); return i ? `${i[3]}/${i[2]}/${i[1]}` : null }
  const { data, hora } = dataHoraBr(x.data_infracao)
  // O valor a pagar hoje; sem ele, o original.
  const valor = [x.normalizado_valor_a_ser_pago, x.valor_a_ser_pago, x.normalizado_valor_original, x.valor_original]
    .map((v) => (typeof v === 'number' ? (Number.isFinite(v) ? v : 0) : moeda(v))).find((v) => v > 0) ?? 0
  return {
    auto: texto(x.auto_de_infracao) ?? texto(x.auto_de_renainf),
    descricao: texto(x.descricao) ?? texto(x.enquadramento_da_infracao),
    dataInfracao: data ?? isoBr(x.normalizado_data_infracao),
    horaInfracao: horaHhMm(x.hora) ?? hora,
    dataVencimento: null,
    valor,
    local: texto(x.local_da_infracao),
    municipio: null,
    orgao: texto(x.orgao_emissor),
  }
}

/**
 * DETRAN-RJ nada consta (/detran/rj/nada-consta): multas[] {auto_de_infracao,
 * descricao, data_infracao, hora, local_da_infracao, orgao_emissor,
 * valor_a_ser_pago, valor_original, situacao, status_de_pagamento, ...}. So
 * as nao pagas, no formato do relatorio; a mesma multa listada duas vezes
 * (mesmo auto) entra uma vez. Nunca le agente_emissor. Lista vazia = nenhuma
 * multa em aberto; sem a lista = formato desconhecido (null). A fonte devolve
 * so as 5 primeiras paginas.
 */
export function parsearNadaConstaRj(data: any): DetranMulta[] | null {
  const d = Array.isArray(data) ? data[0] : data
  if (!d || typeof d !== 'object' || !Array.isArray(d.multas)) return null
  const vistos = new Set<string>()
  const itens: DetranMulta[] = []
  for (const x of listaDe(d.multas)) {
    if (multaRjEncerrada(x)) continue
    const m = multaNadaConstaRj(x)
    const auto = soAlfanumerico(m.auto)
    if (auto && vistos.has(auto)) continue
    if (auto) vistos.add(auto)
    itens.push(m)
  }
  return itens
}

/**
 * O que a resposta do nada consta vale para o bloco: 612 = nenhuma multa; 200 =
 * as nao pagas; o resto, indisponivel. Chamada real de 18/11/2026: com um
 * documento que nao e do dono, a fonte devolve 608 ("Este CPF/CNPJ nao
 * corresponde ao do proprietario registrado no cadastro do Detran-RJ"), nao
 * 612. Dono trocado fica indisponivel, e o 612 segue valendo nenhuma multa.
 */
export function itensNadaConstaRj(res: ResultadoDetran): DetranMulta[] | null {
  if (res.code === CODIGO_SEM_DADOS) return []
  return res.code === 200 ? parsearNadaConstaRj(res.data) : null
}

const CAMPOS_BRUTO_NADA_CONSTA_RJ = [
  'auto_de_infracao', 'auto_de_renainf', 'descricao', 'enquadramento_da_infracao', 'data_infracao', 'normalizado_data_infracao', 'hora',
  'local_da_infracao', 'orgao_emissor', 'valor_original', 'normalizado_valor_original', 'valor_a_ser_pago', 'normalizado_valor_a_ser_pago',
  'situacao', 'status_de_pagamento', 'data_pagamento_com_desconto', 'normalizado_data_pagamento_com_desconto',
] as const

/** premium_custos.bruto do nada consta: as multas (pagas inclusive), campo a campo, sem o agente e sem o documento. */
export function brutoNadaConstaRj(data: any, dono: DonoAtual | null = null): any {
  const valor = (v: any) => (typeof v === 'number' ? v : typeof v === 'string' ? semDocumentoNoTexto(v, dono).slice(0, 200) : null)
  return { multas: listaDe(data?.multas).map((x: any) => Object.fromEntries(CAMPOS_BRUTO_NADA_CONSTA_RJ.filter((k) => x[k] !== undefined).map((k) => [k, valor(x[k])]))) }
}

/** Multas do nada consta no bloco do RJ. O IPVA segue desconhecido: debitos_indisponiveis fica, so o aviso muda. */
const camposNadaConstaRj = (itens: DetranMulta[]) => ({
  multas_itens: itens,
  multas_total_centavos: Math.round(itens.reduce((a, m) => a + (m.valor > 0 ? m.valor : 0), 0) * 100),
  multas_fonte: 'detran_rj_nada_consta',
  debitos_indisponiveis: true,
  aviso_debitos: AVISO_IPVA_RJ,
})

/** As consultas com o documento do dono, por UF do veiculo. */
export const CONSULTAS_COM_DOCUMENTO = {
  MG: {
    nome: 'ipva-sefaz-mg', rotulo: 'MG-sefaz-ipva', uf: 'MG', path: 'sefaz/mg/debitos-ipva', fonteCusto: 'infosimples_sefaz_mg_ipva', timeoutS: 120,
    fonteCache: 'ipva_sefaz_mg',
    marcas: { pendente: 'ipva_pendente_sefaz', pendenteEm: 'ipva_pendente_sefaz_em', semDocumento: 'ipva_sefaz_sem_documento', indisponivel: 'ipva_sefaz_indisponivel' },
    precisa: (bloco: any) => precisaIpvaSefazMg(bloco),
    itens: itensSefazMg,
    campos: camposIpvaSefazMg,
    bruto: (data: any) => brutoSefazMg(data),
  },
  RJ: {
    nome: 'nada-consta-rj', rotulo: 'RJ-nada-consta', uf: 'RJ', path: 'detran/rj/nada-consta', fonteCusto: 'infosimples_detran_rj_nada_consta', timeoutS: 120,
    fonteCache: 'nada_consta_rj',
    marcas: { pendente: 'nada_consta_pendente', pendenteEm: 'nada_consta_pendente_em', semDocumento: 'nada_consta_sem_documento', indisponivel: 'nada_consta_indisponivel' },
    precisa: precisaNadaConstaRj,
    itens: (res: ResultadoDetran) => itensNadaConstaRj(res),
    campos: camposNadaConstaRj,
    bruto: brutoNadaConstaRj,
  },
} satisfies Record<string, ConsultaComDocumento>

/** Consulta com o documento do dono da UF do veiculo, ou null. */
export function consultaComDocumentoDaUf(uf: string | null | undefined): ConsultaComDocumento | null {
  const u = String(uf || '').trim().toUpperCase()
  return u in CONSULTAS_COM_DOCUMENTO ? (CONSULTAS_COM_DOCUMENTO as Record<string, ConsultaComDocumento>)[u]! : null
}

/** IPVA em atraso no DETRAN-MG pela SEFAZ-MG (ver completarComDocumentoDoDono). */
export function completarIpvaSefazMg(supabase: any, pedidoId: string, deps?: Parameters<typeof completarComDocumentoDoDono>[3]) {
  return completarComDocumentoDoDono(supabase, pedidoId, CONSULTAS_COM_DOCUMENTO.MG, deps)
}

/** Multas do DETRAN-RJ pelo nada consta (ver completarComDocumentoDoDono). */
export function completarNadaConstaRj(supabase: any, pedidoId: string, deps?: Parameters<typeof completarComDocumentoDoDono>[3]) {
  return completarComDocumentoDoDono(supabase, pedidoId, CONSULTAS_COM_DOCUMENTO.RJ, deps)
}

/** Consulta com documento do bloco do DETRAN, pela UF da fonte (detran_mg, detran_rj), ou null. */
function consultaComDocumentoDoBloco(m: any): ConsultaComDocumento | null {
  return consultaComDocumentoDaUf(/^detran_([a-z]{2})$/.exec(String(m?.fonte || ''))?.[1])
}

/** A consulta com documento do bloco ficou pendente alem de 15 min (a chamada se perdeu): pode ser retomada. */
export function consultaComDocumentoVencida(m: any, agora = Date.now()): boolean {
  const c = consultaComDocumentoDoBloco(m)
  return !!c && pendenteVencido(m, c.marcas.pendente, agora)
}

/** Retoma a consulta com documento do bloco (lock por pedido: uma chamada so). Nunca lanca. */
export async function retomarConsultaComDocumento(supabase: any, pedidoId: string, m: any): Promise<ResultadoComDocumento | null> {
  const c = consultaComDocumentoDoBloco(m)
  return c ? completarComDocumentoDoDono(supabase, pedidoId, c) : null
}

/** Resposta da base parceira 2 gravada: roda a consulta com documento da UF do veiculo, se houver. Nunca lanca. */
export async function completarComDocumentoDaUf(supabase: any, pedidoId: string, uf: string | null | undefined): Promise<ResultadoComDocumento | null> {
  const c = consultaComDocumentoDaUf(uf)
  return c ? completarComDocumentoDoDono(supabase, pedidoId, c) : null
}

/**
 * Chamada do complemento da UF (hoje so BA: licenciamento e IPVA). Grava o
 * custo sempre. Fail-open: qualquer erro devolve null e o bloco de multas
 * segue como estava.
 */
async function buscarComplemento(
  supabase: any,
  pedidoId: string,
  uf: UfDetran,
  params: { placa: string; renavam: string },
): Promise<ComplementoDetran | null> {
  const comp: any = (DETRAN_UFS[uf] as any).complemento
  if (!comp) return null
  if (usaLoginGovbr(DETRAN_UFS[uf].cert) && loginBaTravado()) return null
  try {
    const res = await consultarDetranInfosimples({ uf, placa: params.placa, renavam: params.renavam, path: comp.path })
    await registrarCusto(supabase, { pedidoId, fonte: comp.fonteCusto, preco: res.preco, code: res.code, detalhe: detalheDaRecusa(res), bruto: brutoDoResultado(res) })
    if (usaLoginGovbr(DETRAN_UFS[uf].cert) && res.code === 608) { await travarLoginBa(res.codeMessage); return null }
    // 612 no complemento: nada em aberto (licenciamento e IPVA zerados).
    if (res.code === CODIGO_SEM_DADOS) {
      return { licenciamento_centavos: 0, licenciamento_atrasado_ano: null, licenciamento_exercicios: [], ipva_total_centavos: 0, restricoes_detran: [] }
    }
    if (res.code !== 200 || !res.data) {
      logIndisponivel(pedidoId, `${uf}-complemento`, res.code, detalheDaRecusa(res) || 'sem data', 0)
      return null
    }
    return parsearComplemento(uf, res.data)
  } catch (e: any) {
    console.warn('[infosimples] complemento falhou:', e?.message || e)
    return null
  }
}

// ---------- DETRAN-SP: plano B pela SEFAZ-SP + DER-SP (Cesar, 11/nov/2026) ----------
//
// Quando o detran/sp/debitos falha (608 "servico nao disponivel para este
// veiculo" e os demais 6xx de origem; na ULTIMA tentativa da fila, qualquer
// erro), o bloco de multas sai de duas consultas com o MESMO e-CNPJ do
// DETRAN-SP:
// - sefaz/sp/debitos-veiculo (placa + renavam): IPVA (exercicio atual, nao
//   inscritos e inscritos em divida ativa), licenciamentos e multas em aberto;
// - der/sp/multas (so renavam, resposta em lista): multas em rodovias
//   estaduais. 612 ("Nao existem autuacoes...") = nenhuma, resultado valido.
// O bloco e o mesmo do DETRAN-SP (fonte detran_sp, status ok) com
// origem 'sefaz_der'. SEM hodometro e SEM restricoes: esses servicos nao
// trazem, e lista vazia pareceria "nada consta". Custo de cada chamada em
// premium_custos (prefixo infosimples_, entra no P&L). Cada parte vai pro cache
// de 24 h por placa so quando completa: na retentativa da fila so a parte que
// falhou e paga de novo. 618/609 da SEFAZ = falha, a fila tenta de novo.
// Teste real 11/nov: SEFAZ 618 na 1a e 200 na 2a; DER 612. Login gov.br deu
// 609 nos dois: so certificado.

export const PLANO_B_SP = {
  sefaz: { path: 'sefaz/sp/debitos-veiculo', fonteCusto: 'infosimples_sefaz_sp_debitos', cache: 'plano_b_sefaz_sp' },
  der: { path: 'der/sp/multas', fonteCusto: 'infosimples_der_sp_multas', cache: 'plano_b_der_sp' },
} as const

/**
 * Erros que NAO sao da origem: conta (601 token, 602 servico, 603 saldo) e
 * validacao do proprio Infosimples antes de ir ao site (604, 606, 607
 * parametro invalido). A SEFAZ e o DER falhariam igual.
 */
const CODIGOS_FORA_DA_ORIGEM = new Set([601, 602, 603, 604, 606, 607])

/** O erro do DETRAN-SP justifica o plano B? 6xx de origem sempre; qualquer erro na ultima tentativa da fila. */
export function dispararPlanoBSp(code: number, ultimaTentativa = false): boolean {
  if (code === 200 || code === CODIGO_SEM_DADOS || code === 620) return false
  if (ultimaTentativa) return true
  return code >= 600 && code < 700 && !CODIGOS_FORA_DA_ORIGEM.has(code)
}

const numeroOuMoeda = (v: any): number => (typeof v === 'number' ? (Number.isFinite(v) ? v : 0) : moeda(v))

export interface ParteSefazSp {
  multas_itens: ReturnType<typeof multaGenerica>[]
  multas_total_centavos: number
  ipva_itens: IpvaItem[]
  ipva_total_centavos: number
  ipva_divida_ativa: boolean
  licenciamento_centavos: number
  licenciamento_exercicios: { ano: number; centavos: number }[]
}

/**
 * data[0] do sefaz/sp/debitos-veiculo -> parte do bloco. Whitelist: nada de
 * comunicacao_venda, boleto, URL nem dado de pessoa. IPVA: nao inscritos +
 * inscritos em divida ativa (um por exercicio) + o saldo do exercicio atual
 * (ipva.saldo_devido) quando ele ainda nao esta na lista.
 */
export function parsearSefazSp(data: any): ParteSefazSp {
  const d = data || {}
  const nao = listaDe(d.ipva_nao_inscritos).map(ipvaItemGenerico).filter(Boolean) as IpvaItem[]
  const inscritos = listaDe(d.ipva_inscritos).map(ipvaItemGenerico).filter(Boolean) as IpvaItem[]
  const itens: (IpvaItem & { divida_ativa?: boolean })[] = [...nao, ...inscritos.map((x) => ({ ...x, divida_ativa: true }))]
  const ip = d.ipva && typeof d.ipva === 'object' ? d.ipva : null
  const saldo = ip ? numeroOuMoeda(ip.normalizado_saldo_devido ?? ip.saldo_devido) : 0
  const competencia = ip ? anoDe(ip.competencia) : null
  if (saldo > 0 && !itens.some((x) => x.ano != null && x.ano === competencia)) {
    itens.push({ ano: competencia, vencimento: null, valor_centavos: Math.round(saldo * 100) })
  }
  const ipvaItens = ordenarIpva(normalizarIpvaItens(itens))
  const lic = listaDe(d.licenciamentos)
    .map((x) => ({ ano: anoDe(x.exercicio ?? x.ano), centavos: Math.round(numeroOuMoeda(x.normalizado_valor ?? x.valor) * 100) }))
    .filter((x) => x.centavos > 0)
  const m = d.multas && typeof d.multas === 'object' && !Array.isArray(d.multas) ? d.multas : {}
  const multas = emAberto(listaDe(Array.isArray(d.multas) ? d.multas : m.lista)).map(multaGenerica)
  const totalFonte = numeroOuMoeda(m.normalizado_valor ?? m.valor)
  const somaItens = multas.reduce((a, x) => a + (x.valor > 0 ? x.valor : 0), 0)
  return {
    multas_itens: multas,
    // Total da fonte quando ela informa; senao a soma dos itens.
    multas_total_centavos: Math.round((totalFonte > 0 ? totalFonte : somaItens) * 100),
    ipva_itens: ipvaItens,
    ipva_total_centavos: ipvaItens.reduce((a, x) => a + x.valor_centavos, 0),
    ipva_divida_ativa: d.ipva_divida_ativa === true || inscritos.length > 0,
    licenciamento_centavos: lic.reduce((a, x) => a + x.centavos, 0),
    licenciamento_exercicios: lic.filter((x) => x.ano != null) as { ano: number; centavos: number }[],
  }
}

export interface ParteDerSp {
  multas_itens: ReturnType<typeof multaGenerica>[]
  autuacoes_itens: DetranAutuacao[]
}

/**
 * Lista do der/sp/multas -> multas em aberto (com valor) e autuacoes em
 * andamento (sem valor ainda). Defensivo: pela doc publica cada item e uma
 * autuacao; se vier um envelope com a lista dentro, abre. Pagas/canceladas
 * saem (emAberto). Whitelist campo a campo: nada de embarcador, equipamento,
 * pontuacao, velocidade medida nem URL.
 */
export function parsearDerSp(lista: any): ParteDerSp {
  const base = Array.isArray(lista) ? lista : lista && typeof lista === 'object' ? [lista] : []
  const brutos = base.flatMap((x: any) => {
    const dentro = ['multas', 'autuacoes', 'infracoes', 'lista'].map((k) => x?.[k]).find(Array.isArray)
    return dentro ? listaDe(dentro) : listaDe([x])
  })
  const texto = (v: any) => { const t = typeof v === 'object' ? '' : String(v ?? '').replace(/\s+/g, ' ').trim(); return t && t !== '--' ? t.slice(0, 200) : null }
  const multas: ReturnType<typeof multaGenerica>[] = []
  const autuacoes: DetranAutuacao[] = []
  for (const b of emAberto(brutos)) {
    const m = multaGenerica(b)
    const rodovia = texto(b.local_rodovia ?? b.rodovia)
    const km = texto(b.local_km ?? b.km)
    if (!m.local && rodovia) m.local = `${rodovia}${km ? `, km ${km}` : ''}`
    if (!m.municipio) m.municipio = texto(b.local_municipio)
    if (!m.orgao || /^\[object/.test(m.orgao)) m.orgao = texto(b.orgao_autuador?.nome ?? b.agente_autuador) || 'DER-SP'
    if (m.valor > 0) { multas.push(m); continue }
    const a = autuacaoGenerica(b)
    if (!a.local && m.local) a.local = m.local
    if (!a.orgao || /^\[object/.test(a.orgao)) a.orgao = m.orgao
    if (a.descricao || a.ait || a.data) autuacoes.push(a)
  }
  return { multas_itens: multas, autuacoes_itens: autuacoes }
}

const autoNormalizado = (a: any) => String(a ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')

/**
 * Bloco de multas do DETRAN-SP montado pela SEFAZ + DER. Multa do DER que a
 * SEFAZ ja lista (mesmo auto) entra uma vez so. Sem hodometro nem restricoes.
 */
export function montarBlocoPlanoBSp(sef: ParteSefazSp, der: ParteDerSp) {
  const autos = new Set(sef.multas_itens.map((m) => autoNormalizado(m.auto)).filter(Boolean))
  const derNovas = der.multas_itens.filter((m) => !autos.has(autoNormalizado(m.auto)) || !autoNormalizado(m.auto))
  const derCentavos = Math.round(derNovas.reduce((a, m) => a + m.valor, 0) * 100)
  return sanearBlocoMultas({
    status: 'ok' as const,
    fonte: DETRAN_UFS.SP.fonte,
    uf: 'SP',
    origem: 'sefaz_der' as const,
    multas_total_centavos: sef.multas_total_centavos + derCentavos,
    multas_itens: [...sef.multas_itens, ...derNovas],
    autuacoes_itens: der.autuacoes_itens,
    autuacoes_em_andamento: der.autuacoes_itens.length,
    ipva_total_centavos: sef.ipva_total_centavos,
    ipva_itens: sef.ipva_itens,
    ...(sef.ipva_divida_ativa ? { ipva_divida_ativa: true } : {}),
    licenciamento_centavos: sef.licenciamento_centavos,
    licenciamento_exercicios: sef.licenciamento_exercicios,
    licenciamento_atrasado_ano: null as number | null,
  })
}

type ParteDoPlanoB<T> = { ok: true; parte: T } | { ok: false; code: number; motivo: string }

async function parteDoPlanoB<T>(
  supabase: any, pedidoId: string, qual: keyof typeof PLANO_B_SP, params: { placa: string; renavam: string },
  parsear: (res: ResultadoDetran) => T | null,
): Promise<ParteDoPlanoB<T>> {
  const cfg = PLANO_B_SP[qual]
  const chave = chaveDePlaca(params.placa)
  const hit = await lerFonteCache<T>(supabase, cfg.cache, chave)
  if (hit?.status === 'ok' && hit.payload) return { ok: true, parte: hit.payload }
  const res = await consultarDetranInfosimples({
    uf: 'SP', placa: params.placa, renavam: params.renavam, path: cfg.path,
    ...(qual === 'der' ? { semPlaca: true, dataLista: true } : {}),
  })
  // comunicacao_venda pode trazer comprador: fora do bruto.
  const bruto = res.code !== 200 && res.code !== CODIGO_SEM_DADOS
    ? (res.erroBruto ?? { code: res.code, code_message: res.codeMessage, errors: res.erros || [] })
    : res.data && !Array.isArray(res.data) ? (({ comunicacao_venda: _cv, ...r }) => r)(res.data) : res.data
  await registrarCusto(supabase, { pedidoId, fonte: cfg.fonteCusto, preco: res.preco, code: res.code, detalhe: detalheDaRecusa(res), bruto })
  const parte = parsear(res)
  if (!parte) {
    logIndisponivel(pedidoId, `SP-${qual}`, res.code, detalheDaRecusa(res) || 'sem data', 0)
    return { ok: false, code: res.code, motivo: `${qual} ${res.code}: ${detalheDaRecusa(res) || 'sem data'}`.slice(0, 200) }
  }
  await gravarFonteCache(supabase, cfg.cache, chave, parte, 'ok')
  return { ok: true, parte }
}

/**
 * Plano B do DETRAN-SP: SEFAZ e DER (em paralelo), bloco so com as DUAS
 * completas. Nao grava nada: devolve o bloco pro completarDetran. Nunca lanca.
 */
export async function consultarPlanoBSp(
  supabase: any, pedidoId: string, params: { placa: string; renavam: string },
): Promise<{ bloco: ReturnType<typeof montarBlocoPlanoBSp> } | { bloco: null; code: number; motivo: string }> {
  try {
    const [sef, der] = await Promise.all([
      parteDoPlanoB<ParteSefazSp>(supabase, pedidoId, 'sefaz', params, (r) =>
        r.code === CODIGO_SEM_DADOS ? parsearSefazSp({}) : r.code === 200 && r.data ? parsearSefazSp(r.data) : null),
      // dataLista: o 612 ja volta como 200 com lista vazia (nenhuma autuacao).
      parteDoPlanoB<ParteDerSp>(supabase, pedidoId, 'der', params, (r) =>
        r.code === 200 && Array.isArray(r.data) ? parsearDerSp(r.data) : null),
    ])
    if (!sef.ok) return { bloco: null, code: sef.code, motivo: sef.motivo }
    if (!der.ok) return { bloco: null, code: der.code, motivo: der.motivo }
    return { bloco: montarBlocoPlanoBSp(sef.parte, der.parte) }
  } catch (e: any) {
    return { bloco: null, code: 0, motivo: String(e?.message || e).slice(0, 200) }
  }
}

/** Log sem PII de UF indisponivel: so UF, codigo, motivo, tempo e o comeco do id. */
export function logIndisponivel(pedidoId: string, uf: string, code: number | null, motivo: string, ms: number): void {
  const m = semDadoPessoal(String(motivo || '')).slice(0, 300)
  console.warn(`[detran] indisponivel uf=${uf} code=${code ?? '-'} ms=${ms} motivo=${m} pedido=${String(pedidoId).slice(0, 8)}`)
}

async function lerSnapshot(supabase: any, pedidoId: string): Promise<Record<string, any> | null> {
  const { data } = await supabase
    .from('pedidos_premium')
    .select('relatorio_snapshot')
    .eq('id', pedidoId)
    .maybeSingle()
  const snap = data?.relatorio_snapshot
  return snap && typeof snap === 'object' ? snap : null
}

/** multas = {status:'indisponivel'} no snapshot. Nunca pisa num bloco pronto. Fail-open. */
export async function marcarIndisponivel(supabase: any, pedidoId: string, uf: string): Promise<void> {
  try {
    const snap = await lerSnapshot(supabase, pedidoId)
    if (!snap) return
    const atual = (snap as any).multas
    if (atual && (atual.status === 'ok' || atual.status === 'sem_debito')) return
    await supabase
      .from('pedidos_premium')
      .update({ relatorio_snapshot: { ...snap, multas: { status: 'indisponivel', uf } } })
      .eq('id', pedidoId)
  } catch (e: any) {
    console.warn('[infosimples] marcar indisponivel falhou:', e?.message || e)
  }
}

/** Bloco final multas = {status:'protegido'}: proprietario bloqueou a consulta. Nunca pisa num bloco pronto. */
export function blocoProtegido(uf: string, fonte: string) {
  return { status: 'protegido', uf, fonte }
}
export async function marcarProtegido(supabase: any, pedidoId: string, uf: string, fonte: string): Promise<void> {
  try {
    const snap = await lerSnapshot(supabase, pedidoId)
    if (!snap) return
    const atual = (snap as any).multas
    if (atual && (atual.status === 'ok' || atual.status === 'sem_debito')) return
    await supabase
      .from('pedidos_premium')
      .update({ relatorio_snapshot: { ...snap, multas: blocoProtegido(uf, fonte) } })
      .eq('id', pedidoId)
  } catch (e: any) {
    console.warn('[infosimples] marcar protegido falhou:', e?.message || e)
  }
}

/**
 * Pos-entrega: dispara completarDetran sem segurar a entrega. Fail-open:
 * timeout/erro nao derruba o relatorio, so nao grava o bloco.
 */
export function completarDetranDepois(
  supabase: any,
  pedido: { id: string; placa: string },
  ctx: { consultaId: string | null; response: any; semRetry?: boolean },
): void {
  void emVoo('detran', () => completarDetran(supabase, pedido, ctx).catch(async (e: any) => {
    console.warn('[infosimples] completar detran falhou:', e?.message || e)
    // A tela espera o bloco: solta ela com "indisponivel" em vez do limite.
    const uf = ufDetranSuportada(ufDaResposta(ctx.response))
    if (uf) await marcarIndisponivel(supabase, pedido.id, uf)
  }))
}
