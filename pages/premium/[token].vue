<script setup lang="ts">
import { anteriorATabelaFipe, MENSAGEM_FIPE_ANTERIOR } from '~/shared/fipe-cobertura'
import { textoUrf } from '~/shared/urf-receita'
import { trackOrderCreatedOpenAI, marcarPedidoDoAparelho, pedidoDoAparelho, compraContaNoRelatorio } from '~/composables/useAnalytics'
import { cardRecallAssociado } from '~/shared/recall-associado'
import { recallDetailsLabel, RECALL_DESCRIPTION_LABEL } from '~/shared/recall-details'
import { BASE_LEILAO_TEXTO } from '~/shared/base-leilao'
import { PROTEGIDO_STATUS, PROTEGIDO_EXPLICA, PROTEGIDO_ORIENTA } from '~/shared/detran-protegido'
import { faixaLicenciamento } from '~/shared/licenciamento-faixa'
import { textoHodometro } from '~/shared/hodometro-texto'
import { efeitoRestricao, textoEfeito } from '~/shared/restricao-efeito'
import { dadosDe } from '~/shared/dados-de'
import { resumoQuitar, procedenciaDebitos, procedenciaKm, ufDoBlocoDetran, statusBaseNacional, ehPlanoBSefazDer, NOTA_PLANO_B_SP } from '~/shared/detran-quitar'
import { ufRenainfForaDoDetran, textoMultasRenainfForaDoDetran, EXPLICA_RENAINF_FORA_DO_DETRAN, esconderMultasQueFalharam } from '~/shared/renainf-detran'
import { inicioTardioDoHistorico } from '~/shared/historico-fipe'
import { metaCupomRecompra, linkWhatsappRecompra, pctDoCupom } from '~/shared/cupom-recompra-texto'
import { codigoFipeDoRelatorio } from '~/shared/codigo-fipe'
import { codigoDaTabela, tabelaDoSegmento } from '~/shared/tabela-fipe'
import { versoesParaExibir, opcoesDePortas } from '~/shared/versao-fipe'
import { fipeEIncerta } from '~/shared/fipe-incerta'
import { opcoesDeCambio } from '~/shared/cambio-nome'
import { linhaRecallGrade } from '~/shared/recall-grade'
// Relatorio veicular (superficie PAGA — o token da URL e a credencial).
//
// Antes era marcacao crua com os dados do jeito que a API devolve. Agora segue
// a linguagem do .agents/DESIGN-hp.md, a mesma da home: canvas branco, tinta
// near-black, um acento azul, 4px no interativo e 16px no container, hairline
// no lugar de sombra pesada.
//
// A pagina cobre tres momentos bem diferentes:
//   1. entregue                -> o relatorio inteiro
//   2. aguardando_pagamento    -> retomada do Pix (a pessoa voltou pra concluir)
//   3. pago/consultando/erro   -> estados de transicao e falha
//
// O corte por plano acontece no servidor: o que a basica nao comprou nem chega
// aqui. A tela so esconde os blocos que ficariam vazios.
import { PLANOS, precoBRL } from '~/shared/planos'
import { abPrecoLigadoPorEnv, precoDoPlano, resolverBracoComPedido, type BracoPreco } from '~/shared/ab-preco'
import { ROTULO_RESTRICAO, explicaRestricao, filtrarItensRestricao, ehEstoqueRenave, RENAVE_EXPLICACAO, ehRenajud, RENAJUD_EXPLICACAO, PARECER_SO_RENAVE, itemInformativo, itensQueRestringem, itemAnotacao, anotacoesDoCadastro, TITULO_ANOTACOES, fraseParecerAnotacoes } from '~/shared/restricoes'
import { fotoRefsDaPassagem, urlFotoLote, altFotoLote, fotosPendentes, midiasDaPassagem } from '~/shared/foto-lote'
import { loteProvavelParaTela } from '~/shared/lote-provavel'
import { resumoSoPossivel, parecerComPossivel, cartaoSoPossivel, estadoCartaoLeilao, PARECER_SO_POSSIVEL_TITULO } from '~/shared/leilao-copy'
import { detalhesLegiveis, explicaGravidade, comAcentos, semValorEmReais, fonteExibicaoLeilao, historicoNaTela, comitenteExibicao, fraseComitente, tipoComitente, paginaPublicaLeilao, AVISO_PAGINA_PUBLICA, passagemCertezaPorIdentificador, ligadoPeloMotor, confirmadoPeloConjunto, EXPLICA_CONJUNTO, leiloeiroValido, textoCasaLeilao, textoDataLeilao } from '~/shared/leilao-exibicao'
import { ehNotificacao, notificacaoCoberta, eventoNotificadoCoberto, tituloNotificacao, camposNotificacao, contarPassagens, linhaNotificacao, GRAVIDADE_NOTIFICADO, EXPLICA_NOTIFICACAO } from '~/shared/leilao-notificacao'
import { montarChecklist } from '~/shared/checklist-compra'
import { FONTE_PARCEIRA, rotuloIndicadorLeilao, linhasBasesSemRegistro, PASSAGEM_PARCEIRA } from '~/shared/fonte-parceira'
import { sinistroPeloDetran, sinistroNaRestricaoNacional, cartaoSinistro } from '~/shared/sinistro-detran'
import { custo12Meses, combustivelPraConta, licenciamentoDaUf, KM_ANO_PADRAO } from '~/shared/custo-12-meses'
import { PRECO_COMBUSTIVEL_UF, SEMANA_ANP } from '~/shared/dados/combustivel-uf'
import { aliquotaIpvaDoVeiculo, veiculoIpvaDoRegistro } from '~/shared/ipva-uf'
import { variacaoFipe, fipeNoMes, mesDoRotulo } from '~/shared/fipe-variacao'
import { componenteEua, type RecallEuaTela } from '~/shared/recall-eua'
import { agruparEpisodios, tudoEncerrado, plural, type EtapaEpisodio } from '~/shared/episodios-roubo'
import { montarLinhaDoTempo } from '~/shared/linha-do-tempo'
import { restricoesDetranParaTela, ROTULO_GRAVAME_BAIXADO, textoBaixaGravame, textoDivergenciaBaixa, fraseParecerBaixa } from '~/shared/restricao-detran-classe'
import { textoPrecoVsFipe, textoStatusRevenda, type RevendaFrota } from '~/shared/revenda-frota'
import { textoAlerta, textoJudicial, textoIntervalo, dataBR as dataBRIso } from '~/shared/leilao-relatorio2'
import { rouboFurtoPeloDetran } from '~/shared/roubo-detran'
import { telaDonos, telaUso, telaSinistro, tituloPassagemParceira, DICA_SINISTRO_HISTORICO } from '~/shared/historico-veicular'
import { linhaEsperaFonte } from '~/shared/fontes-relatorio'

const route = useRoute()
const token = route.params.token as string
const { isCapacitor } = useAppMode()
useHead({ title: 'Relatório Veicular', meta: [{ name: 'robots', content: 'noindex,nofollow' }] })

// ?o=email (link do e-mail de entrega) vai junto so pra marcar a origem da
// abertura no servidor (relatorio_aberturas).
const origemAbertura = String(route.query.o || '') === 'email' ? 'email' : undefined
const { data, pending, error } = await useFetch<any>('/api/premium/report', { query: { token, o: origemAbertura } })
// Atualizacao de fundo (19/11/2026). No Nuxt 3.21 um refresh() que falha zera o
// `data` do useFetch: a pagina trocava o laudo por "Relatorio nao encontrado" e,
// na espera do DETRAN, o poll de 3 s parava (aguardandoDetran depende do data).
// Com o Supabase lento ou reiniciando, quem acabou de pagar ficava parado ali.
// Aqui o relatorio so e trocado quando a resposta chega; se falhar, fica o ultimo
// bom na tela e a proxima volta tenta de novo. Cada pedido leva um numero: uma
// resposta mais velha (lenta) nunca sobrescreve uma mais nova ja aplicada, senao
// um "consultando" atrasado podia voltar por cima do "entregue" depois que o
// poll ja tinha parado (revisao do #775).
let seqPedido = 0
let seqAplicado = 0
async function atualizarRelatorio() {
  const meu = ++seqPedido
  try {
    const r = await $fetch<any>('/api/premium/report', { query: { token, o: origemAbertura } })
    if (r && meu > seqAplicado) { seqAplicado = meu; data.value = r }
  } catch { /* rede ou servidor oscilou: mantem o ultimo relatorio bom */ }
}
// Link de pedido duplicado ja reembolsado: abre o relatorio da compra que
// ficou (302 no SSR). O servidor so devolve isto quando IP + aparelho batem.
if (data.value?.redirecionarPara) {
  await navigateTo(`/premium/${data.value.redirecionarPara}`, { redirectCode: 302, replace: true })
}

const { itens, sync: histSync, add: histAdd, updateStatus: histUpdate, marcarAberto } = useConsultaHistory()
const { trackConversionPaga, track } = useAnalytics()

// ---------- cupom de recompra (card do fim) ----------
// O cupom nasce ~6 s depois da entrega. Se a pagina abriu antes, busca leve a
// cada 5 s por ate 1 min (endpoint so do cupom, sem recarregar o relatorio).
const cupomBuscado = ref<{ codigo: string; validoAte: string; pct?: number | null } | null>(null)
const cupomCard = computed(() => data.value?.cupomRecompra || cupomBuscado.value || null)
// Segunda placa por R$ 29,90 na tela (OfertaSegundaPlaca avisa por @oferta): enquanto
// ela vale, a recompra e o card simples somem (Cesar, 19/11/2026).
const bumpAtivo = ref(false)
const cupomCopiado = ref(false)
const codigoCupomEl = ref<HTMLElement | null>(null)
let pollCupom: ReturnType<typeof setInterval> | null = null
function pararPollCupom() { if (pollCupom) { clearInterval(pollCupom); pollCupom = null } }
onMounted(() => {
  watch(() => data.value?.status === 'entregue' && !cupomCard.value, (esperar) => {
    if (!esperar) { pararPollCupom(); return }
    if (pollCupom) return
    let voltas = 0
    pollCupom = setInterval(async () => {
      voltas++
      try {
        const r: any = await $fetch('/api/premium/cupom-recompra', { query: { token } })
        if (r?.cupomRecompra?.codigo) { cupomBuscado.value = r.cupomRecompra; pararPollCupom(); return }
      } catch { /* rede oscilou: a proxima volta tenta */ }
      if (voltas >= 12) pararPollCupom()
    }, 5000)
  }, { immediate: true })
})
onBeforeUnmount(pararPollCupom)
function selecionarCodigoCupom() {
  const el = codigoCupomEl.value
  if (!el || typeof window === 'undefined') return
  const r = document.createRange(); r.selectNodeContents(el)
  const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(r)
}
async function copiarCupom() {
  try { track('cupom_recompra_copiar', { origem: 'cupom_recompra' }) } catch { /* telemetria e best-effort */ }
  const codigo = cupomCard.value?.codigo
  if (!codigo) return
  try {
    await navigator.clipboard.writeText(codigo)
    cupomCopiado.value = true
    setTimeout(() => { cupomCopiado.value = false }, 1500)
  } catch {
    selecionarCodigoCupom()
  }
}
function cliqueWhatsappCupom() {
  try { track('cupom_recompra_whatsapp', { origem: 'cupom_recompra', method: 'whatsapp' }) } catch { /* best-effort */ }
}

const plano = computed<string>(() => data.value?.plano || 'completa')
const isBasica = computed(() => plano.value === 'basica')
// Pedido de cartao (Stripe): a tela NUNCA mostra QR de Pix nem tenta renovar Pix.
// Reconhece pela forma_pagamento do pedido ou pelo ?cartao=1 do success_url do
// Stripe (cobre o instante em que o report ainda nao trouxe a forma).
const ehCartao = computed(() => data.value?.formaPagamento === 'cartao' || String(route.query.cartao || '') === '1')
const restantes = computed<number>(() => data.value?.camposRestantes || 0)
const entregue = computed(() => data.value?.status === 'entregue')

// Entrega por e-mail a partir da propria pagina do relatorio. O servidor manda
// so o FLAG temEmail, nunca o e-mail: quem tem o link nao precisa descobrir o
// contato de quem comprou.
const emailEntrega = ref('')
const enviandoEmail = ref(false)
const erroEmail = ref('')
const emailEnviadoPara = ref('')
const mostrarFaixaEmail = computed(() => !!data.value && data.value.temEmail === false && !!entregue.value)

function mascararEmail(e: string): string {
  const [antes, dominio] = e.split('@')
  if (!dominio) return e
  const visivel = antes.slice(0, 3)
  return `${visivel}${antes.length > 3 ? '***' : ''}@${dominio}`
}

async function enviarPorEmail() {
  const valor = emailEntrega.value.trim().toLowerCase()
  erroEmail.value = ''
  if (!valor.includes('@')) {
    erroEmail.value = 'Informe um e-mail válido.'
    return
  }
  enviandoEmail.value = true
  try {
    await $fetch('/api/premium/email', { method: 'POST', body: { token, email: valor } })
    // Mostra mascarado: a tela pode estar aberta na frente de outra pessoa, e
    // o e-mail de quem comprou nao precisa ficar exposto ali.
    emailEnviadoPara.value = mascararEmail(valor)
  } catch (e: any) {
    erroEmail.value = e?.data?.message === 'Informe um e-mail válido.'
      ? 'Informe um e-mail válido.'
      : 'Não conseguimos enviar agora. O relatório continua nesta página.'
  } finally {
    enviandoEmail.value = false
  }
}

// O servidor ja devolve a resposta achatada (ver normalizarResposta): array de
// um elemento, com os indicadores que vinham aninhados em `restricoes` subidos
// pro topo e as restricoes detalhadas em `restricoesItens`.
// restricoesItens filtrado NA LEITURA: o snapshot entregue guarda a lista ja
// achatada, e um item que nao e restricao ("CNPJ_DA INSTITUICAO_FINANCEIRA",
// rotulo do CNPJ do credor do gravame) aparecia cru e acendia "Outras
// restricoes". Filtrar aqui cobre todos os relatorios ja entregues.
const v = computed(() => {
  const r: any = data.value?.consulta?.response || {}
  return Array.isArray(r.restricoesItens) ? { ...r, restricoesItens: filtrarItensRestricao(r.restricoesItens) } : r
})

// A API manda ENUM em caixa alta, com underscore e SEM acento
// ("EM_CIRCULACAO", "PENDENCIA_DE_EMISSAO_CRV"). Jogar isso na tela e entregar
// o banco cru; so trocar underscore por espaco produz "Em circulacao", que e
// portugues errado na cara do cliente. Os valores conhecidos ganham a grafia
// certa aqui; o resto cai no formatador generico, que ao menos tira o caixa-alta.
const ROTULOS: Record<string, string> = {
  EM_CIRCULACAO: 'Em circulação',
  BAIXADO: 'Baixado',
  ROUBO_FURTO: 'Roubo ou furto',
  // O sufixo _FILE_VEICULOS e ruido do sistema de origem, nao informacao.
  ALIENACAO_FIDUCIARIA_FILE_VEICULOS: 'Alienação fiduciária (veículo financiado)',
  RENAINF: 'Multas em aberto (RENAINF)',
  FURTO: 'Furto',
  ROUBO: 'Roubo',
  DECLARACAO: 'Declaração',
  APROPRIACAO_INDEBITA: 'Apropriação indébita',
  ESTELIONATO: 'Estelionato',
  PENDENCIA_DE_EMISSAO_CRV: 'Pendência de emissão do CRV',
  PENDENCIA_EMISSAO_CRV: 'Pendência de emissão do CRV',
  ALIENACAO_FIDUCIARIA: 'Alienação fiduciária (veículo financiado)',
  ARRENDAMENTO_MERCANTIL: 'Arrendamento mercantil',
  RESERVA_DE_DOMINIO: 'Reserva de domínio',
  PENHOR: 'Penhor',
  BUSCA_E_APREENSAO: 'Busca e apreensão',
  RESTRICAO_JUDICIAL: 'Restrição judicial',
  RESTRICAO_ADMINISTRATIVA: 'Restrição administrativa',
  RESTRICAO_RENAJUD: 'Restrição judicial (RENAJUD)',
  BAIXA: 'Veículo baixado',
  BAIXADO_DEFINITIVO: 'Veículo baixado',
  RECUPERADO_SINISTRO: 'Recuperado de sinistro',
  SINISTRO: 'Sinistro registrado',
  GRAVAME: 'Gravame (financiamento)',
  LEILAO: 'Passagem por leilão',
  RESTRICAO_TRIBUTARIA: 'Restrição tributária',
  RESTRICAO_BENEFICIO_TRIBUTARIO: 'Restrição de benefício tributário',
  COMUNICACAO_DE_VENDA: 'Comunicação de venda',
  AUTOMOVEL: 'Automóvel',
  CAMINHONETE: 'Caminhonete',
  MOTOCICLETA: 'Motocicleta',
  CAMINHAO: 'Caminhão',
  ONIBUS: 'Ônibus',
  MICROONIBUS: 'Micro-ônibus',
  UTILITARIO: 'Utilitário',
  REBOQUE: 'Reboque',
  PASSAGEIRO: 'Passageiro',
  CARGA: 'Carga',
  MISTO: 'Misto',
  PARTICULAR: 'Particular',
  ALUGUEL: 'Aluguel',
  OFICIAL: 'Oficial',
}

// Siglas nao sao palavras: baixar o caixa-alta transformava "RFB" em "Rfb" e
// "RENAJUD" em "Renajud". Ficam intactas, inclusive no meio de uma frase.
const SIGLAS = new Set([
  'RFB', 'RENAJUD', 'RENAINF', 'CRV', 'CRLV', 'SINIAV', 'DETRAN', 'DENATRAN',
  'IPVA', 'DPVAT', 'PRF', 'BIN', 'SRF', 'DI', 'UF', 'CNPJ', 'CPF',
])

function humanizar(x: any): string {
  const t = String(x ?? '').trim()
  if (!t) return ''
  // "_FILE_VEICULOS" e sufixo do sistema de origem, nunca informacao
  const chave = t.toUpperCase().replace(/[\s-]+/g, '_').replace(/_FILE_VEICULOS$/, '')
  if (ROTULOS[chave]) return ROTULOS[chave]
  if (ROTULO_RESTRICAO[chave]) return ROTULO_RESTRICAO[chave]
  if (SIGLAS.has(chave)) return chave
  if (!/^[A-Z0-9_]+$/.test(t)) return t
  return t.split('_').map((palavra, i) => {
    if (SIGLAS.has(palavra)) return palavra
    const min = palavra.toLowerCase()
    return i === 0 ? min.charAt(0).toUpperCase() + min.slice(1) : min
  }).join(' ')
}
// Ultima palavra do rotulo + icone viajam juntos (white-space: nowrap no
// span): quando o titulo quebra linha, o "i" quebra COM a palavra, nunca
// sozinho no meio do cartao.
function rotuloPartes(label: string): { inicio: string; fim: string } {
  const partes = label.trim().split(' ')
  const fim = partes.pop() || ''
  return { inicio: partes.length ? partes.join(' ') + ' ' : '', fim }
}

const g = (k: string) => (v.value ? v.value[k] : null)
const has = (k: string) => {
  const x = g(k)
  return x !== undefined && x !== null && x !== ''
}
// Em medida, zero e ausencia de dado e nao valor: a homologacao devolve
// `cilindrada: 0` num Peugeot e `capacidadeMaximaDeCarga: 0` em carro de
// passeio. "0 cm³" na ficha so faz o cliente duvidar do resto.
const medida = (k: string) => {
  const n = Number(g(k))
  return Number.isFinite(n) && n > 0
}

// ---------- indicadores ----------
// Cada um vira um cartao verde/vermelho. `on: true` = atencao.
// `risco` diz se o valor `true` e um problema. Nem todo indicador ligado e
// ruim: SINIAV ligado significa que o veiculo TEM emplacamento eletronico
// registrado, o que e normal. Sem essa distincao o relatorio dizia
// "Atenção: SINIAV" como se fosse defeito.
// `dica` vira tooltip no cartao: sigla sem explicacao obriga o cliente a sair
// do relatorio pra pesquisar o que ele acabou de comprar.
const INDICADORES: { k: string; label: string; sim: string; nao: string; risco: boolean; dica: string }[] = [
  { k: 'indicadorRouboFurto', label: 'Roubo / furto', sim: 'CONSTA', nao: 'NADA CONSTA', risco: true,
    dica: 'Verifica se existe registro ativo de roubo ou furto para este veículo.' },
  // "Leilão registrado no documento", nunca "Leilão": leiloeiro nem sempre
  // registra a passagem, entao ausencia de registro NAO e prova de que o
  // veiculo nunca foi leiloado. O rodape da secao repete isso em texto.
  { k: 'indicadorLeilao', label: 'Leilão registrado no documento', sim: 'CONSTA', nao: 'SEM REGISTRO', risco: true,
    dica: 'Verifica se existe passagem por leilão registrada no documento do veículo, o que costuma derrubar o valor de revenda. Nem todo leilão é registrado pelos leiloeiros.' },
  { k: 'indicadorRestricaoRenajud', label: 'RENAJUD', sim: 'CONSTA', nao: 'NADA CONSTA', risco: true,
    dica: 'Bloqueios determinados pela Justiça diretamente no cadastro do veículo, como penhora em processo.' },
  { k: 'indicadorRestricaoRfb', label: 'Restrição RFB', sim: 'CONSTA', nao: 'NADA CONSTA', risco: true,
    dica: 'Restrições da Receita Federal, em geral ligadas a importação ou regime fiscal do veículo.' },
  { k: 'indicadorMultaRenainf', label: 'Multa RENAINF', sim: 'CONSTA', nao: 'NADA CONSTA', risco: true,
    dica: 'Multas em aberto registradas contra o veículo, dentro e fora do estado.' },
  { k: 'indicadorRecall', label: 'Recall', sim: 'PENDENTE', nao: 'EM DIA', risco: true,
    dica: 'Chamados de segurança do fabricante ainda não atendidos para este veículo.' },
  { k: 'indicadorPendenciaEmissao', label: 'Pendência de emissão', sim: 'CONSTA', nao: 'NÃO', risco: true,
    dica: 'O documento de transferência (CRV) ainda não foi emitido. Sem ele a venda não se conclui.' },
  { k: 'indicadorAlarme', label: 'Alarme', sim: 'CONSTA', nao: 'NÃO', risco: true,
    dica: 'Alerta registrado no cadastro do veículo, em geral ligado a suspeita de irregularidade.' },
  // informativos: `true` nao e problema, so estado do cadastro
  { k: 'indicadorComunicacaoVenda', label: 'Comunicação de venda', sim: 'SIM', nao: 'NÃO', risco: false,
    dica: 'Mostra se o dono anterior já comunicou a venda. SIM significa que falta o novo dono concluir a transferência.' },
  { k: 'indicadorSiniav', label: 'SINIAV', sim: 'SIM', nao: 'NÃO', risco: false,
    dica: 'Mostra se o veículo tem a etiqueta eletrônica de identificação (SINIAV). É informativo, não é problema.' },
]

// Dois cartoes DERIVADOS entram junto dos flags da fonte:
// - Gravame: nao existe flag proprio; deriva das restricoes de garantia. Isso
//   tambem conserta o veredito — carro cuja unica pendencia e alienacao dizia
//   "Nada consta" com a restricao listada logo abaixo.
// - Circulacao: deriva de `situacao` (em circulacao x baixado).
const TIPOS_GRAVAME = ['ALIENACAO_FIDUCIARIA', 'ARRENDAMENTO_MERCANTIL', 'RESERVA_DE_DOMINIO', 'PENHOR']

// Que conceito de cartao cobre cada tipo de restricao. Usado duas vezes: pro
// cartao generico saber o que NAO tem cartao proprio, e pro veredito nao
// repetir o que um indicador aceso ja nomeia.
const COBERTURA_RESTRICAO: [RegExp, string][] = [
  [/^ROUBO/, 'Roubo / furto'],
  [/^(ALIENACAO|ARRENDAMENTO|RESERVA_DE_DOMINIO|PENHOR)/, 'Gravame'],
  [/^RENAINF/, 'Multa RENAINF'],
  [/^(RFB|RESTRICAO_RFB)/, 'Restrição RFB'],
  [/^PENDENCIA/, 'Pendência de emissão'],
  [/^COMUNICACAO_DE_VENDA/, 'Comunicação de venda'],
  // RECALL: faltava aqui, entao um veiculo com SO recall acendia o card
  // proprio (indicadorRecall) E "Outras restrições" pro mesmo item —
  // duplicado. Achado num relatorio real (placa OLO2I01).
  [/^RECALL/, 'Recall'],
  // Sinistro (RECUPERADO_SINISTRO, SINISTRO_MEDIA_MONTA...): acende o cartao
  // "Indício de sinistro" (shared/sinistro-detran.ts), nao "Outras restrições".
  [/SINISTR|(PEQUENA|MEDIA|GRANDE)_MONTA/, 'Indício de sinistro'],
  // RESTRICAO_JUDICIAL: mesma familia de bug, achada na auditoria pedida.
  // A chave ja aparece em EXPLICA_RESTRICAO (alguem ja viu essa string em
  // dado real), e a dica do indicadorRestricaoRenajud descreve exatamente
  // isso ("Bloqueios determinados pela Justiça diretamente no cadastro").
  [/^RESTRICAO_JUDICIAL/, 'RENAJUD'],
  // "RENAJUD" puro (RDW7C71): sem isto o item e o indicador entravam os dois
  // no veredito ("Atenção: consta RENAJUD e RENAJUD.").
  [/^(RESTRICAO_)?RENAJUD/, 'RENAJUD'],
]

const normalizaChave = (r: any) => String(r).toUpperCase().replace(/[\s-]+/g, '_')

// Historico de leilao vem do servico de leiloes, nao do payload da consulta.
// Declarado aqui, antes dos indicadores, porque a grade de indicadores le
// dele.
// Como o relatorio se refere ao veiculo. Com muitos clientes de moto, dizer
// "carro" pra quem consultou uma scooter e um erro que aparece na cara.
const segmento = computed<'carro' | 'moto' | 'caminhao' | 'outro'>(() => data.value?.segmento || 'outro')
const nomeVeiculo = computed(() => (
  segmento.value === 'moto' ? 'moto' : segmento.value === 'caminhao' ? 'caminhão' : segmento.value === 'carro' ? 'carro' : 'veículo'
))
const esteVeiculo = computed(() => `${segmento.value === 'moto' ? 'esta' : 'este'} ${nomeVeiculo.value}`)

// One card per auction (Cesar, 13/11/2026; historicoParaExibicao in
// shared/leilao-exibicao.ts): canhao passages never show a host nor repeat an
// auction already collected; a notice becomes a line in the card of the same
// agency auction. Counts and timeline come from this list. Old snapshots too.
// The model lock runs BEFORE the join (historicoNaTela), so nothing is joined
// into a card that leaves the screen.
// Trava de modelo (28/out/2026, PCU1D83): possivel/provavel de outra familia
// de modelo (SPIN x ONIX) nao vai pra tela, e o resumo e refeito sem ela.
// Modelo = o mesmo do cabecalho (descricaoMarcaModelo, "CHEV/SPIN 1.8L AT LTZ").
const historicoLeilao = computed(() => {
  const h = data.value?.historicoLeilao ?? null
  if (!h || !Array.isArray(h.passagens)) return h
  return historicoNaTela(h, { modelo: g('descricaoMarcaModelo') as any })
})
const temSecaoLeilao = computed(() => !!historicoLeilao.value)
// Base parceira de leiloes e sinistros (shared/fonte-parceira.ts): consultada
// so quando a nossa base veio vazia. O nome do fornecedor nunca vem pro cliente.
const consultouParceira = computed(() => historicoLeilao.value?.parceiro?.status === 'ok')
const sinistroParceiro = computed(() => consultouParceira.value && historicoLeilao.value?.sinistro_parceiro?.indicio === true)
// Vehicle history partner (13/11/2026): owners, previous use and insurance,
// already clean from the server (no name nor document). Its auction part comes
// merged into historicoLeilao as "Base parceira". "chegando": the queue may
// still bring it (after the 5 min wait).
const historicoVeicular = computed<any>(() => ((data.value as any)?.historicoVeicular?.status === 'ok' ? (data.value as any).historicoVeicular : null))
const telaDonosRel = computed(() => (historicoVeicular.value ? telaDonos(historicoVeicular.value.donos, nomeVeiculo.value) : null))
const telaUsoRel = computed(() => (historicoVeicular.value ? telaUso(historicoVeicular.value.uso) : null))
const telaSinistroRel = computed(() => (historicoVeicular.value ? telaSinistro(historicoVeicular.value.sinistro, nomeVeiculo.value) : null))
const historicoChegando = computed(() => !historicoVeicular.value && Array.isArray((data.value as any)?.fontes)
  && (data.value as any).fontes.some((f: any) => f?.fonte === 'historico_veicular' && f?.estado === 'chegando'))
// Indicio de sinistro informado pelo DETRAN (restricoes_detran, todas as UFs):
// acende o cartao "Indício de sinistro" em vermelho (shared/sinistro-detran.ts).
const sinistroDetran = computed(() => sinistroPeloDetran(multasDetalhe.value as any, (data.value as any)?.restricoesDetranRevisor || {}))
// Restricao nacional de sinistro (RECUPERADO_SINISTRO, SINISTRO_MEDIA_MONTA...): mesmo cartao.
const sinistroNacional = computed(() => sinistroNaRestricaoNacional(itensQueRestringem(v.value?.restricoesItens)))
// Revenda de frota (leiloes-api #106): card proprio, separado do leilao.
const revendasFrota = computed<RevendaFrota[]>(() => (Array.isArray(historicoLeilao.value?.revendas_frota) ? historicoLeilao.value.revendas_frota : []))
const dataBRFrota = (i: string | null) => (i ? `${i.slice(8, 10)}/${i.slice(5, 7)}/${i.slice(0, 4)}` : null)
// "Dados de dd/mm" quando o bloco veio do cache de outro dia (shared/dados-de.ts).
const dadosDeBloco = (b: any) => dadosDe(b?.consultadoEm, (data.value as any)?.entregue_em)
const dadosLeilao = computed(() => dadosDeBloco(historicoLeilao.value))
const dadosRecallMontadora = computed(() => dadosDeBloco(recallMontadora.value))
// FIPE: o valorCusto guarda a hora da consulta em fipeConsultadoEm.
const dadosFipe = computed(() => dadosDe((data.value as any)?.valorCusto?.fipeConsultadoEm, (data.value as any)?.entregue_em))


// Roubo/furto so do DETRAN estadual (SENATRAN em nada consta). Ver shared/roubo-detran.
const rouboDetran = computed(() => rouboFurtoPeloDetran({
  senatranLigado: g('indicadorRouboFurto') === true,
  temOcorrenciasSenatran: ocorrencias.value.length > 0,
  multas: multasDetalhe.value,
}))

const indicadores = computed(() => {
  const base: any[] = INDICADORES.filter((i) => has(i.k)).map((i) => {
    const ligado = g(i.k) === true
    // Caso achado num relatorio real (placa GRU3557): indicadorRouboFurto
    // pode vir `false` (sem registro ATIVO agora) mesmo quando existem
    // declaracoes de furto/roubo no HISTORICO (ocorrenciasRouboFurto). O
    // cartao verde "NADA CONSTA" nesse caso e enganoso — quem le a sigla
    // "nada consta" entende "nunca teve problema", e nao e verdade. Se tem
    // ocorrencia registrada, o cartao acende mesmo com o indicador desligado.
    // SENATRAN em NADA CONSTA (sem indicador e sem historico) mas o DETRAN
    // estadual acusa roubo/furto: o cartao acende com a fonte explicita
    // (decisao do Cesar, 30/set). Com o SENATRAN acusando, segue como esta.
    // Recall: SENATRAN x montadora (Nissan/Mitsubishi pelo chassi). Decisao do
    // Cesar (01/out): quando divergirem, a grade mostra as DUAS fontes; quando
    // concordarem, fica a linha normal.
    if (i.k === 'indicadorRecall') {
      const linha = linhaRecallGrade(ligado, data.value?.recallMontadora)
      if (linha) return ligado ? { ...i, sim: linha.texto, ligado, alerta: linha.alerta } : { ...i, nao: linha.texto, ligado, alerta: linha.alerta }
    }
    if (i.k === 'indicadorRouboFurto' && rouboDetran.value) {
      return {
        ...i,
        nao: rouboDetran.value.valorCartao,
        dica: rouboDetran.value.texto,
        rotuloVeredito: rouboDetran.value.rotuloVeredito,
        ligado,
        alerta: true,
      }
    }
    if (i.k === 'indicadorRouboFurto' && !ligado && ocorrencias.value.length) {
      // Episodio encerrado muda o TEXTO, nao a cor (decisao do Cesar em
      // 22/set): registro de roubo continua sendo registro de roubo, e o
      // cartao do resumo e onde a pessoa passa o olho. O desfecho ela le na
      // secao, que o proprio cartao aponta.
      if (rouboTudoEncerrado.value) {
        return {
          ...i,
          nao: `Episódio encerrado (ver seção ${numSecao.value.ocorr})`,
          ligado,
          alerta: true,
        }
      }
      return {
        ...i,
        nao: 'Não ativo, mas tem histórico',
        ligado,
        alerta: true,
      }
    }
    return { ...i, ligado, alerta: ligado && i.risco }
  })

  // Sem os itens informativos (principal condutor): aparecem na secao, mas nao
  // acendem cartao nenhum.
  const itens = itensQueRestringem(v.value?.restricoesItens)
  if (Array.isArray(itens)) {
    const tem = itens.some((r: any) => TIPOS_GRAVAME.some((t) => normalizaChave(r).startsWith(t)))
    base.splice(Math.min(2, base.length), 0, {
      k: 'gravame', label: 'Gravame', sim: 'CONSTA', nao: 'NADA CONSTA', risco: true,
      dica: 'Financiamento ou garantia registrada sobre o veículo: alienação, leasing, reserva de domínio ou penhor.',
      ligado: tem, alerta: tem,
    })
  }

  if (has('situacao')) {
    const baixado = String(g('situacao')).toUpperCase().includes('BAIXADO')
    base.push({
      k: 'circulacao', label: 'Circulação', sim: 'BAIXADO', nao: 'LIVRE', risco: true,
      dica: 'Situação cadastral do veículo. Baixado significa retirado de circulação em definitivo.',
      ligado: baixado, alerta: baixado,
    })
  }

  // Cartao generico: pega restricao que nao tem cartao proprio (beneficio
  // tributario, por exemplo). Sem ele, a grade ficava toda verde com uma
  // restricao listada logo abaixo — toda restricao precisa acender ALGO.
  if (Array.isArray(itens)) {
    const semCartao = itens.some((r: any) => !COBERTURA_RESTRICAO.some(([re]) => re.test(normalizaChave(r))))
    base.push({
      k: 'outrasRestricoes', label: 'Outras restrições', sim: 'CONSTA', nao: 'NADA CONSTA', risco: true,
      dica: 'Qualquer restrição registrada que não se encaixa nos cartões específicos, como benefício fiscal com prazo de carência. O detalhe aparece na seção de Restrições.',
      ligado: semCartao, alerta: semCartao,
    })
  }

  // Historico de leilao: o unico indicador que NAO vem do payload da consulta,
  // e sim do servico de leiloes. Fica junto dos outros porque a pergunta que
  // ele responde ("esse carro foi leiloado?") e do mesmo tipo, e porque a
  // grade e o lugar onde as pessoas passam o olho primeiro.
  //
  // Se o servico nao respondeu, o indicador NAO entra: um cartao verde ali
  // seria dizer "nada consta" sem ter olhado, que e pior que nao dizer nada.
  if (historicoLeilao.value?.resumo) {
    const r = historicoLeilao.value.resumo
    // Ambiguo nao entra na conta: ele diz "existem varios carros com este
    // perfil", nao "este carro passou por leilao". Contar aqui pintaria de
    // amarelo um veiculo sem nenhum indicio real.
    // "Sem ocorrencia" e mais claro que "nada consta" pra uma base nossa, e o
    // estado do meio existe so quando ha foto pra pessoa comparar.
    // Contagem refeita a partir das passagens: a API soma edital de
    // NOTIFICACAO em n_confirmado, e notificacao nao e leilao realizado.
    const cont = contarPassagens(historicoLeilao.value.passagens)
    // Regra em shared/leilao-copy.ts (estadoCartaoLeilao): so possivel fica
    // ambar (atencao, 21/out/2026); confirmado/provavel vermelhos; so
    // notificacao cinza.
    const est = estadoCartaoLeilao({
      confirmado: cont.confirmado,
      provavel: cont.provavel,
      notificado: cont.notificado,
      nPossiveis: possiveisSemFoto.value.length > 0 ? nPossiveisExibidos.value : 0,
      possiveisComFoto: possiveisComFoto.value.length,
    })
    const valor = est.valor
    const alerta = est.alerta
    const aceso = est.aceso
    const neutro = est.neutro
    const cartaoLeilao = {
      k: 'historicoLeilao',
      label: rotuloIndicadorLeilao(historicoLeilao.value.passagens),
      sim: valor,
      nao: 'SEM OCORRÊNCIA',
      risco: true,
      dica: `Cruzamos o veículo com uma base de ${BASE_LEILAO_TEXTO}, montada a partir de editais de órgãos de trânsito e catálogos de leiloeiras. Confirmado quer dizer chassi ou placa completos iguais, ou número do motor igual com outros dados do veículo batendo; provável e possível são inferência por identificador parcial, então podem ser outro veículo. O detalhe de cada registro aparece na seção Histórico de leilão.`,
      ligado: aceso,
      alerta,
      // Cinza: aceso, mas nem problema (vermelho) nem "confira" (ambar).
      neutro,
    }
    // Entra colado no "Leilão registrado no documento", que responde a outra
    // pergunta: aquele diz se o leilao foi anotado no registro do veiculo, este
    // diz se o veiculo apareceu em edital ou catalogo. Um "sem registro" ao
    // lado de um "consta" parece contradicao quando os dois estao longe um do
    // outro; lado a lado, a diferenca fica evidente, e ela e justamente o que a
    // nossa base acrescenta.
    const posDoc = base.findIndex((i) => i.k === 'indicadorLeilao')
    if (posDoc >= 0) base.splice(posDoc + 1, 0, cartaoLeilao)
    else base.push(cartaoLeilao)
    // Base parceira de leiloes e sinistros (20/out/2026): so quando foi
    // consultada. Ligado = consta indicio; nunca "o carro foi batido".
  }

  // Indicio de sinistro: base parceira (quando consultada) e DETRAN. Qualquer
  // sinal do DETRAN deixa o cartao vermelho, mesmo com a base parceira em
  // "nada consta" ou sem ela (Cesar, 11/nov/2026).
  const cartaoSin = cartaoSinistro({
    consultouParceira: consultouParceira.value,
    parceiraIndicio: sinistroParceiro.value,
    detran: sinistroDetran.value,
    nacional: sinistroNacional.value,
    dicaParceira: historicoVeicular.value ? DICA_SINISTRO_HISTORICO : undefined,
  })
  if (cartaoSin) {
    const ancora = ['historicoLeilao', 'indicadorLeilao'].map((k) => base.findIndex((i) => i.k === k)).find((i) => i >= 0)
    if (ancora != null) base.splice(ancora + 1, 0, cartaoSin)
    else base.push(cartaoSin)
  }

  return base
})

// Copy das restricoes (dicionario + fallback) vive em shared/restricoes.ts,
// que e testavel sem montar a pagina. Aqui fica so o gancho de telemetria pro
// tipo que ainda nao tem copy propria.
const tiposRestricaoDesconhecidos = new Set<string>()
function registraTipoDesconhecido(chave: string) {
  if (!chave || tiposRestricaoDesconhecidos.has(chave)) return
  tiposRestricaoDesconhecidos.add(chave)
  if (import.meta.dev) console.warn('[relatorio] restricao sem copy especifica:', chave)
  try { trackRestricaoDesconhecida(chave) } catch { /* telemetria e best-effort */ }
}

// Detalhe do RENAJUD (AL/GO), so quando o parser reconheceu. Sem isso, o card
// fica com o texto geral.
// Item 12: o que cada restricao bloqueia (shared/restricao-efeito.ts).
function efeitoTexto(r: { tipo?: string | null; texto?: string | null }): string | null {
  return textoEfeito(efeitoRestricao(r))
}
const renajudItens = computed<any[]>(() => {
  const d: any = data.value?.renajudDetalhe
  return d?.status === 'ok' && Array.isArray(d.itens) ? d.itens : []
})
const restricoes = computed<{ rotulo: string; explica: string; renave: boolean; info: boolean; renajud?: boolean }[]>(() => {
  const arr = v.value?.restricoesItens
  if (!Array.isArray(arr)) return []
  return arr
    .filter(Boolean)
    // Anotacao no cadastro (suspensao modificada, GNV...) nao e restricao: vai
    // pro bloco neutro "Anotações no cadastro" (21/out/2026, MES7B45).
    .filter((r: any) => !itemAnotacao(r))
    .map((r: any) => {
      // Estoque RENAVE tem explicacao propria (RENAVE_EXPLICACAO) no lugar da
      // copy generica, e nao conta como tipo desconhecido.
      if (ehEstoqueRenave(r)) return { rotulo: humanizar(r), explica: '', renave: true, info: false }
      // RENAJUD: card em blocos (o que e, tipos possiveis, o que conferir).
      if (ehRenajud(r)) return { rotulo: humanizar(r), explica: '', renave: false, info: false, renajud: true }
      // Informativo (principal condutor): titulo e texto proprios, etiqueta
      // "Informação" em vez de "Restrição".
      const inf = itemInformativo(r)
      if (inf) return { rotulo: inf.titulo, explica: inf.texto, renave: false, info: true }
      return { rotulo: humanizar(r), explica: explicaRenainfOuPadrao(String(r)), renave: false, info: false }
    })
})
// Anotacoes de alteracao de caracteristica: bloco cinza proprio, parecer e checklist.
const anotacoes = computed(() => anotacoesDoCadastro(v.value?.restricoesItens))
const fraseAnotacoes = computed(() => fraseParecerAnotacoes(anotacoes.value.map((a) => a.titulo)))
// RENAINF aceso e o DETRAN da UF respondeu sem multa: a multa e de orgao de
// fora ou federal. Explicacao propria pra nao contradizer o "nada consta" do
// DETRAN logo abaixo (shared/renainf-detran.ts).
// Tela de pagamento (Pix ou cartao aguardando): sem WhatsApp flutuante por cima.
// No relatorio entregue ele aparece (suporte).
useWhatsappOculto(() => data.value?.status === 'aguardando_pagamento')
const ufRenainfFora = computed(() => ufRenainfForaDoDetran(g('indicadorMultaRenainf'), data.value?.multas as any, g('ufJurisdicao')))
function explicaRenainfOuPadrao(r: string): string {
  if (ufRenainfFora.value && /^RENAINF/.test(normalizaChave(r))) return EXPLICA_RENAINF_FORA_DO_DETRAN
  return explicaRestricao(r, registraTipoDesconhecido)
}
// So o estoque RENAVE consta: nenhum outro item, nenhum outro cartao aceso
// alem do generico "Outras restrições" que ele mesmo acende.
const soEstoqueRenave = computed(() => {
  const itens = (Array.isArray(v.value?.restricoesItens) ? itensQueRestringem(v.value.restricoesItens) : []).filter(Boolean)
  return itens.length > 0 && itens.every(ehEstoqueRenave)
})

// `ultimoLicenciamento` vem como objeto e ate agora era pago e descartado.
// Diz ao comprador se o veiculo esta em dia com o licenciamento do ano, que e
// exatamente o tipo de coisa que trava a transferencia.
const licAno = computed(() => {
  const l = g('ultimoLicenciamento') as any
  return l && typeof l === 'object' && l.anoLicenciamento ? String(l.anoLicenciamento) : null
})
const licEmissao = computed(() => {
  const l = g('ultimoLicenciamento') as any
  const d = l && typeof l === 'object' ? l.dataHoraEmissao : null
  if (!d) return null
  // Data PURA (sem hora relevante pra exibicao): formata em UTC, nao no fuso
  // de quem abre. "2012-04-20" vira Date UTC-meia-noite; formatar no fuso de
  // Brasilia (America/Sao_Paulo, UTC-3) subtrai 3h e cai pro dia anterior
  // (19/04). timeZone:'UTC' devolve sempre o mesmo dia do calendario que veio
  // no dado, e elimina hydration mismatch (SSR roda em UTC, o navegador nao).
  const dt = new Date(d)
  return Number.isNaN(dt.getTime()) ? null : dt.toLocaleDateString('pt-BR', { timeZone: 'UTC' })
})

// Faixa de licenciamento acima da ficha: e o dado que diz se o documento esta
// em dia, e enterrado como linha de tabela ninguem via. O tom segue o ano:
// exercicio atual (ou adiante) em dia; ano anterior pode so nao ter vencido
// ainda, porque o calendario corre pelo final da placa e varia por UF; dois
// anos ou mais e atraso sem desculpa.
// Regra em shared/licenciamento-faixa.ts: o DETRAN da UF (quando respondeu)
// manda sobre a base nacional, que pode estar defasada (caso DEI0D43, 14/out).
const licenciamento = computed(() => faixaLicenciamento({
  anoNacional: licAno.value,
  emissaoNacional: licEmissao.value,
  estadual: multasDetalhe.value as any,
}))

// ---------- veredito ----------
// O resumo que a pessoa procura antes de ler o resto: o que pesa contra, em
// uma frase. Sai dos proprios indicadores, sem inventar gravidade.
const alertas = computed(() => indicadores.value.filter((i) => i.alerta).map((i) => i.label))
// Rodape honesto do leilao: so aparece quando o indicador esta na tela.
const temIndicadorLeilao = computed(() => indicadores.value.some((i: any) => i.k === 'indicadorLeilao'))

const restricoesForaDosIndicadores = computed<string[]>(() => {
  const itens = itensQueRestringem(v.value?.restricoesItens)
  if (!Array.isArray(itens)) return []
  const acesos = new Set(alertas.value)
  const fora: string[] = []
  for (const bruto of itens) {
    const cobre = COBERTURA_RESTRICAO.find(([re]) => re.test(normalizaChave(bruto)))
    if (cobre && acesos.has(cobre[1])) continue
    const rotulo = humanizar(String(bruto))
    if (rotulo && !fora.includes(rotulo)) fora.push(rotulo)
  }
  return fora
})

const veredito = computed(() => {
  if (!entregue.value) return null
  // So a completa verifica risco. Dizer "nada consta" numa basica seria
  // afirmar que checamos coisas que nem foram consultadas.
  if (isBasica.value) return null
  if (!indicadores.value.length) return null
  // Documento atrasado ha dois anos ou mais trava transferencia e derruba o
  // "nada consta" igual a qualquer restricao. O caso ambar (ano anterior) NAO
  // entra: pode so estar dentro do calendario da UF, e a faixa da ficha ja
  // manda conferir.
  const licAtrasado = licenciamento.value?.tom === 'alerta'
  if (!alertas.value.length && !restricoesForaDosIndicadores.value.length && !licAtrasado) {
    // So leilao possivel: nada pesa contra, mas o parecer fica no tom de
    // atencao (ambar), igual ao cartao da grade (Cesar, 21/out/2026).
    const soPossivel = nPossiveisExibidos.value > 0 && !passagensFortes.value.length
    return {
      tom: soPossivel ? 'alerta' as const : 'ok' as const,
      titulo: soPossivel ? PARECER_SO_POSSIVEL_TITULO : 'Nada consta contra este veículo.',
      // Notificacao para leilao nao e registro de leilao (nao acende alerta),
      // mas o parecer nao pode dizer "nada" e a secao logo abaixo mostrar o
      // aviso do DETRAN sem explicar a diferenca.
      // Com possivel, "nenhum registro de leilao" contradiria a frase seguinte:
      // o que nao consta e leilao CONFIRMADO.
      texto: (nPossiveisExibidos.value
        ? 'Na data de emissão, nenhum dos indicadores verificados aponta restrição, roubo, furto, leilão confirmado ou pendência.'
        : 'Na data de emissão, nenhum dos indicadores verificados aponta restrição, roubo, furto, registro de leilão ou pendência.')
        + (passagensNotificadas.value.length
          ? ' Consta notificação para leilão do DETRAN, que não comprova que o leilão aconteceu (veja o Histórico de leilão).'
          : '')
        + (nPossiveisExibidos.value && !passagensFortes.value.length ? parecerComPossivel(nPossiveisExibidos.value) : '')
        + fraseAnotacoes.value
        + fraseBaixa.value,
    }
  }
  // Os rotulos sao siglas e nomes proprios (RENAJUD, RFB): baixar tudo pra
  // minuscula deixava "Atenção: renajud." Mantem a caixa e monta a frase.
  // O cartao generico aceso e sempre renomeado aqui pelo tipo especifico
  // (restricoesForaDosIndicadores) — listar os dois diria a mesma coisa duas
  // vezes: "consta Outras restrições e Restrição de benefício tributário".
  // Rotulo proprio no veredito quando o cartao acendeu por outra fonte (ex.:
  // "roubo/furto informado pelo DETRAN-MG", nunca so "Roubo / furto").
  // Unica restricao e o estoque RENAVE: parecer proprio (texto aprovado), em
  // vez de "Atenção: consta Estoque Renave", que soava como bloqueio.
  if (soEstoqueRenave.value && !licAtrasado && alertas.value.every((l) => l === 'Outras restrições')) {
    return { tom: 'alerta' as const, titulo: PARECER_SO_RENAVE.titulo, texto: PARECER_SO_RENAVE.texto + fraseAnotacoes.value + fraseBaixa.value }
  }
  const rotuloVer = new Map(indicadores.value.filter((i: any) => i.alerta && i.rotuloVeredito).map((i: any) => [i.label, i.rotuloVeredito]))
  const nomes = [
    ...alertas.value.filter((l) => l !== 'Outras restrições').map((l) => rotuloVer.get(l) || l),
    ...restricoesForaDosIndicadores.value,
    ...(licAtrasado ? ['licenciamento atrasado'] : []),
  ]
  // Sem repeticao: dois caminhos (indicador e item da lista) podem nomear a
  // mesma coisa.
  nomes.splice(0, nomes.length, ...[...new Set(nomes)])
  const lista = nomes.length === 1
    ? nomes[0]
    : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`
  return {
    tom: 'alerta' as const,
    titulo: `Atenção: consta ${lista}.`,
    texto: 'Verifique os detalhes nas seções seguintes antes de concluir a negociação. As pendências apontadas podem impedir a transferência do veículo.'
      // So possivel de leilao: nao e alerta, mas o parecer tem que citar (a
      // grade, a secao 5 e a linha do tempo mostram).
      + (nPossiveisExibidos.value && !passagensFortes.value.length ? parecerComPossivel(nPossiveisExibidos.value) : '')
      + fraseAnotacoes.value
      + fraseBaixa.value,
  }
})

// ---------- retomada de um Pix vencido ----------
// O provedor nao cobra por QR gerado, entao vencer nao precisa custar o pedido
// inteiro: placa, plano e e-mail ja estao confirmados e so falta o codigo.
const renovando = ref(false)
const erroRenovar = ref('')

// Renova sozinho ao abrir: quem clica num pedido pendente no historico quer
// pagar, nao ler um aviso. Uma tentativa por carregamento (`jaTentou`), senao
// uma falha viraria laco de chamadas ao provedor.
const jaTentou = ref(false)
onMounted(async () => {
  await nextTick()
  const d: any = data.value
  if (!d || jaTentou.value) return
  // Cartao nunca renova Pix: o pagamento e pela sessao Stripe. Sem esta guarda,
  // o pedido de cartao (que volta do Stripe sem br_code) gerava uma cobranca Pix
  // aqui — QR na tela em vez do relatorio e risco de cobranca dupla.
  if (!ehCartao.value && d.status === 'aguardando_pagamento' && (d.expirado || !d.brCode)) {
    jaTentou.value = true
    await renovarPix()
  }
})

async function renovarPix() {
  renovando.value = true
  erroRenovar.value = ''
  try {
    await $fetch('/api/premium/renovar-pix', { method: 'POST', body: { token } })
    // Recarrega em vez de montar a tela na mao: com br_code novo e prazo em dia,
    // o proprio ramo de pagamento pendente assume.
    await atualizarRelatorio()
    await buscarQr()   // o codigo mudou; o QR desenhado precisa acompanhar
  } catch (e: any) {
    // Pix ja pago (inclusive a cobranca Woovi original, RBF5A06): o status
    // detecta e dispara a entrega; a pagina recarrega com o novo estado.
    if (e?.data?.message === 'Este pagamento ja foi confirmado.') {
      try { await $fetch('/api/premium/status', { query: { token } }) } catch { /* o polling tenta de novo */ }
      await atualizarRelatorio()
      return
    }
    erroRenovar.value = e?.data?.message === 'O pagamento atual ainda esta valido.'
      ? 'O código anterior voltou a valer. Atualize a página.'
      : 'Não conseguimos gerar o código agora. Tente de novo em instantes.'
  } finally {
    renovando.value = false
  }
}

// ---------- identidade do documento ----------
// Numero derivado do token por hash: deterministico (recarregar nao muda o
// numero) e verificavel, sem inventar sequencia que nao existe.
const numeroDoc = computed(() => {
  const t = String(token || '')
  let h = 5381
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0
  const ano = data.value?.entregue_em ? new Date(data.value.entregue_em).getFullYear() : new Date().getFullYear()
  return `PC-${ano}-${h.toString(36).toUpperCase().padStart(6, '0').slice(0, 6)}`
})

// Impressao: rodape de cada folha (endereco do relatorio e "Pagina N de M")
// pelas margin boxes do @page, que o Chromium suporta. O endereco e dinamico,
// por isso o @page sai daqui e nao do CSS do componente. Texto sem aspas nem
// barra invertida (vai dentro de content: "...").
const rodapeImpressao = computed(() => {
  const limpa = (t: string) => t.replace(/["\\]/g, '')
  const doc = numeroDoc.value ? `Documento ${numeroDoc.value} · ` : ''
  const placa = data.value?.placa ? `placa ${data.value.placa} · ` : ''
  return limpa(`${doc}${placa}placacompleta.com.br/premium/${token}`)
})
useHead(() => ({
  style: [{
    key: 'rel-print-page',
    innerHTML: `@page { @bottom-left { content: "${rodapeImpressao.value}"; font: 7.5pt Manrope, system-ui, sans-serif; color: #666; } `
      + '@bottom-right { content: "Página " counter(page) " de " counter(pages); font: 7.5pt Manrope, system-ui, sans-serif; color: #666; } }',
  }],
}))
// Secoes expansiveis (<details>) saem abertas no papel e voltam como estavam.
if (import.meta.client) {
  const abertosAntes = new Set<HTMLDetailsElement>()
  const antes = () => {
    abertosAntes.clear()
    document.querySelectorAll<HTMLDetailsElement>('.rel details').forEach((d) => { if (!d.open) { abertosAntes.add(d); d.open = true } })
  }
  const depois = () => { abertosAntes.forEach((d) => { d.open = false }); abertosAntes.clear() }
  onMounted(() => { window.addEventListener('beforeprint', antes); window.addEventListener('afterprint', depois) })
  onBeforeUnmount(() => { window.removeEventListener('beforeprint', antes); window.removeEventListener('afterprint', depois) })
}

// Fuso fixo: sem ele, servidor e navegador formatam horas diferentes e o Vue
// acusa hydration mismatch.
const emissaoFmt = computed(() => {
  const iso = data.value?.entregue_em
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const dia = d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const hora = d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
  return `${dia} às ${hora}`
})

// QR de autenticidade: aponta pra propria URL do relatorio. Quem recebe o
// papel escaneia e ve o original vivo — e o que separa um laudo de um print.
// So no cliente, porque a URL vem do window; o espaco fica reservado no CSS.
const qrSvg = ref('')
onMounted(async () => {
  try {
    const { renderSVG } = await import('uqr')
    qrSvg.value = renderSVG(window.location.origin + window.location.pathname, { border: 1 })
  } catch { /* sem QR o rodape continua com o endereco por extenso */ }
})

// ---------- historico de leilao ----------
// So existe quando o servico esta configurado no ambiente (hoje, homolog) e o
// plano e completa; o servidor ja aplica as duas regras, aqui e so exibicao.
//
// A copy trata cada passagem pelo NIVEL DE CONFIANCA, porque a fonte varia: a
// mesma consulta pode achar um edital de DETRAN com o chassi inteiro (certeza)
// e um catalogo de leiloeira que so publica o final da placa (inferencia). Sem
// o rotulo, as duas coisas pareceriam iguais na tela, e a segunda pode ser
// outro carro.

const ROTULO_NIVEL: Record<string, string> = {
  confirmado: 'Confirmado',
  provavel: 'Provável',
  possivel: 'Possível',
}
const EXPLICA_NIVEL: Record<string, string> = {
  confirmado: 'O chassi, a placa ou o Renavam completos deste veículo constam no registro do leilão.',
  provavel: 'A fonte publica só parte do identificador, e o trecho publicado bate com este veículo, assim como marca, modelo e ano.',
  possivel: 'A fonte publica pouca coisa do identificador. O que dá para comparar bate com este veículo, mas pode ser outro do mesmo modelo e ano.',
}

const passagensLeilao = computed(() => {
  const lista = historicoLeilao.value?.passagens
  if (!Array.isArray(lista)) return []
  return lista.map((p: any, idx: number) => ({
    idx,
    nivel: p.nivel as string,
    // Edital de notificacao: vai pra um bloco proprio, cinza, e nunca conta
    // como leilao confirmado. Detectado aqui tambem (e nao so no servidor)
    // porque o snapshot de relatorio antigo guarda a gravidade velha.
    notificacao: ehNotificacao(p),
    // Some da tela com leilao confirmado do mesmo orgao (Cesar, 19/11/2026).
    notificacaoCoberta: notificacaoCoberta(p, lista),
    // Word joiner depois do hifen: sem ele, no celular a linha quebrava em
    // "DETRAN-" / "RJ".
    tituloNotificacao: ehNotificacao(p) ? tituloNotificacao(p).replace('DETRAN-', 'DETRAN-\u2060') : '',
    // Todos os dados do edital de notificacao, ja legiveis (nunca o nome do
    // arquivo nem a URL do documento).
    camposNotificacao: ehNotificacao(p) ? camposNotificacao(p, { semPrevista: true }) : [],
    // Notice from the same agency inside the auction card (13/11/2026):
    // "Notificado em 01/04/2026 (edital 12/2026)".
    linhaNotificacao: ehNotificacao(p) ? null : linhaNotificacao(p),
    rotuloNivel: ROTULO_NIVEL[p.nivel] || humanizar(p.nivel),
    // Confirmed by the match set (no full plate/chassis): its own text (03/12/2026).
    explicaNivel: confirmadoPeloConjunto(p) ? EXPLICA_CONJUNTO : (EXPLICA_NIVEL[p.nivel] || ''),
    // Nome PUBLICO da fonte (shared/leilao-exibicao.ts). Decisao do Cesar,
    // 06/out: casa privada mostra o NOME da casa ("Copart", "Superbid"), nao
    // mais o generico "Leiloeira particular". Vale pros snapshots antigos, que
    // gravaram "Leiloeira particular" no fonte_exibicao: o nome sai da chave
    // `fonte`. Orgao segue "Detran SP".
    fonte: fonteExibicaoLeilao(p),
    gravidade: ehNotificacao(p) ? GRAVIDADE_NOTIFICADO : p.gravidade,
    // O rotulo de tipo so aparece pro orgao oficial, que e a informacao que
    // muda a leitura da passagem.
    tipoFonte: p.fonte_tipo === 'detran' ? 'Edital de órgão oficial' : p.fonte_tipo === FONTE_PARCEIRA ? PASSAGEM_PARCEIRA : '',
    data: textoDataLeilao(p),
    // Partner record with only the year: "Leilão em 2019" or the salvage sale title.
    titulo: tituloPassagemParceira(p),
    // Linha montada como lista pra nunca comecar com separador solto: no teste
    // real do homolog, uma passagem do DETRAN-SP sem data saiu como
    // "· Edital 001/2016 · Lote 02872".
    detalhe: [
      textoDataLeilao(p) ? `Leilão de ${textoDataLeilao(p)}` : null,
      p.ref ? `Edital ${p.ref}` : null,
      p.lote ? `Lote ${p.lote}` : null,
      // Com termometro, a situacao crua ("SUCATA") viraria eco do rotulo.
      p.gravidade || !p.situacao ? null : semValorEmReais(humanizar(p.situacao)),
      // Sem valor em R$ (decisao do Cesar, 01/out).
    ].filter(Boolean).join(' · '),
    ref: p.ref,
    loteNumero: p.lote,
    fonteTipo: p.fonte_tipo,
    comitenteTipo: tipoComitente(p.comitente),
    lote: p.lote,
    situacao: p.situacao ? semValorEmReais(humanizar(p.situacao)) : null,
    // Leiloeiro (a pessoa) so de orgao oficial: em casa privada aparece so o
    // nome da CASA, nunca o leiloeiro (Cesar, 06/out). Comitente logo abaixo do termometro, com
    // uma frase pelo tipo (banco, seguradora, Justica...): e o sinal de que a
    // passagem foi retomada de financiamento, sinistro ou leilao judicial.
    // Partner record: the auction HOUSE (already checked on the server, never a person).
    leiloeiro: p.fonte_tipo === 'detran' ? leiloeiroValido(p.leiloeiro) : p.fonte_tipo === FONTE_PARCEIRA ? (p.leiloeiro || null) : null,
    // Casa que realizou o leilao do orgao (Cesar, 29/out): "Realizado por RJ
    // Leilões (rjleiloes.com.br)", sem link. Snapshot antigo nao tem: some.
    casaLeilao: p.fonte_tipo === 'detran' ? textoCasaLeilao(p.casa_leilao) : null,
    comitente: comitenteExibicao(p.comitente)?.texto ?? null,
    fraseComitente: fraseComitente(p.comitente),
    // Detalhes do estado do veiculo (18/out): km comparado com o hodometro mais
    // recente, sem o desfecho cru quando o desfecho saneado ja aparece.
    detalhes: detalhesLegiveis(p.detalhes, {
      kmAtual: kmMaisRecente.value,
      dataLeilao: p.data_leilao || null,
      semDesfecho: !!p.desfecho?.rotulo,
    }),
    gravidadeExplica: ehNotificacao(p) ? null : explicaGravidade(p.gravidade?.nivel),
    evidencias: Array.isArray(p.evidencias) ? p.evidencias.map((e: any) => comAcentos(String(e))) : [],
    // Chassi ou placa completos iguais: certeza, sem "Ver o que foi comparado" (Cesar, 29/out).
    certeza: passagemCertezaPorIdentificador(p),
    // Ligada pelo numero do motor (sem chassi/placa/Renavam completos): nota propria no nivel.
    ligadoPorMotor: ligadoPeloMotor(p),
    confirmadoConjunto: confirmadoPeloConjunto(p),
    // Fotos do lote, servidas do nosso armazenamento (nunca link direto da
    // leiloeira). Sao o unico caminho honesto de mostrar um "possivel": quem
    // decide se e o veiculo dele e a pessoa, olhando.
    // Fotos: as do R2 por referencia (rota /api/premium/foto, 302 pra URL
    // assinada) e, em snapshot antigo, as URLs ja saneadas. Todas (27/out/2026:
    // carrossel; antes eram ate 4).
    fotos: [
      ...(Array.isArray(p.foto_refs) ? p.foto_refs : fotoRefsDaPassagem(p)).map((f: any) => urlFotoLote(String(token), f.ref)),
      ...(Array.isArray(p.fotos) ? p.fotos.filter((f: any) => typeof f === 'string') : []),
    ],
    // Carrossel: fotos por ordem e depois os videos (R2, YouTube/Vimeo ou link da leiloeira).
    midias: midiasDaPassagem(p, String(token)),
    // Lote provavel da Sodre na passagem do jornal (04/12/2026): bloco proprio, com as fotos dele.
    loteProvavel: loteProvavelParaTela(p.detalhes?.lote_provavel, String(token)),
    fotosAlt: (Array.isArray(p.foto_refs) ? p.foto_refs : fotoRefsDaPassagem(p)).map((f: any, i: number) => altFotoLote(f.vista, i)),
    // Fotos ainda chegando (detalhes.fotos_pendente): o card diz que esta
    // buscando; o job do servidor grava os foto_refs (Cesar, 18/out/2026).
    // Some sozinho 7 dias depois da entrega.
    fotosPendente: fotosPendentes(p, { entregueEm: (data.value as any)?.entregue_em }),
    conflitos: Array.isArray(p.conflitos) ? p.conflitos.map((c: any) => comAcentos(String(c))) : [],
    // Edital do orgao: so DETRAN. O snapshot de relatorio antigo nao tem estes
    // campos, e ai o botao simplesmente nao aparece, que e o comportamento
    // certo: o snapshot e o que a pessoa comprou.
    // Edital: DETRAN ou leilao judicial de casa privada, quando a leiloes-api
    // marca como disponivel (a regra LGPD fica la). Notificacao, nunca.
    edital_disponivel: !ehNotificacao(p) && !!p.edital_disponivel,
    edital_ref: !ehNotificacao(p) && p.edital_ref ? String(p.edital_ref) : null,
    editalDetran: p.fonte_tipo === 'detran',
    // Sem edital pra baixar (judicial que reprovou no LGPD): link pra pagina
    // publica do lote na leiloeira. Revalidado aqui (https + host conhecido).
    paginaPublica: !ehNotificacao(p) && !(p.edital_disponivel && p.edital_ref) ? paginaPublicaLeilao(p.pagina_publica_url) : null,
    // Relatorio 2.0 (leiloes-api): ja saneado no servidor; desconhecido nao vem.
    origem: p.origem?.rotulo ? String(p.origem.rotulo) : null,
    alertas: Array.isArray(p.alertas) ? p.alertas.map((a: any) => textoAlerta(a)) : [],
    desfecho: p.desfecho?.rotulo ? `${p.desfecho.rotulo}${p.desfecho.data ? `, ${dataBRIso(p.desfecho.data)}` : ''}` : null,
    judicial: p.contexto_judicial ? textoJudicial(p.contexto_judicial) : null,
    // Link do contexto judicial so quando o card ainda nao tem o da pagina publica.
    judicialUrl: p.contexto_judicial?.paginaPublicaUrl && !paginaPublicaLeilao(p.pagina_publica_url) && !(p.edital_disponivel && p.edital_ref) ? paginaPublicaLeilao(p.contexto_judicial.paginaPublicaUrl) : null,
    // Lote publico: sem repetir o link que o card ja mostra (pagina publica/judicial).
    lote: p.lote_publico?.status && !(p.lote_publico.url && [paginaPublicaLeilao(p.pagina_publica_url), paginaPublicaLeilao(p.contexto_judicial?.paginaPublicaUrl)].includes(p.lote_publico.url))
      ? { url: p.lote_publico.url || null, encerrado: p.lote_publico.status === 'encerrado_na_casa' }
      : null,
  }))
})

// ROTULO_DETALHE / detalhesLegiveis: shared/leilao-exibicao.ts (sem R$ no card).


// Confirmado e provavel aparecem sempre. Os "possivel" ficam recolhidos atras
// de um botao: no teste com dado real, um Gol comum trouxe 4 passagens
// possiveis da mesma leiloeira, todas por final de placa e modelo, quase
// certamente carros diferentes. Empilhar isso no topo da secao daria ao
// palpite o mesmo peso visual de um edital com o chassi inteiro, e assustaria
// quem esta comprando um carro sem historico nenhum. A contagem continua
// visivel no resumo, entao nada e escondido.
const passagensFortes = computed(() => passagensLeilao.value.filter((p) => p.nivel !== 'possivel' && !p.notificacao))

// Notificacoes com identificacao forte, uma por data (o mesmo edital pode vir
// repetido de fontes da mesma UF). Notificacao "possivel" nao aparece: casar
// final de placa com um aviso de notificacao nao diz nada sobre este carro.
// Com leilao confirmado do MESMO orgao, a notificacao do DETRAN some da secao e
// da linha do tempo (Cesar, 19/11/2026). Ver notificacaoCoberta.

const passagensNotificadas = computed(() => {
  const vistas = new Set<string>()
  return passagensLeilao.value.filter((p) => {
    if (!p.notificacao || p.nivel === 'possivel' || p.notificacaoCoberta) return false
    // Mesma notificacao repetida (mesmo edital e mesmas datas) aparece uma vez.
    const chave = p.tituloNotificacao + '|' + p.camposNotificacao.map((c) => c.valor).join('|')
    if (vistas.has(chave)) return false
    vistas.add(chave)
    return true
  })
})

// Edital do DETRAN. O link e assinado e vale 24h, entao ele e gerado no clique,
// nunca guardado: no snapshot, estaria morto no dia seguinte e vivo pra quem
// copiasse o JSON no primeiro.
const editalCarregando = ref<string | null>(null)
const editalErro = ref('')

async function baixarEdital(ref: string) {
  editalErro.value = ''
  editalCarregando.value = ref
  try {
    const r: any = await $fetch('/api/premium/edital', { method: 'POST', body: { token, edital_ref: ref } })
    if (!r?.url) throw new Error('sem url')
    // Nova aba: o relatorio continua aberto atras, que e onde a pessoa estava.
    window.open(r.url, '_blank', 'noopener')
  } catch (e: any) {
    editalErro.value = e?.data?.statusCode === 429
      ? 'Muitos downloads deste relatório agora. Tente daqui a pouco.'
      : 'Não conseguimos abrir o edital agora. Tente de novo em instantes.'
  } finally {
    editalCarregando.value = null
  }
}

// Lote ambiguo: varios lotes DIFERENTES que casaram exatamente pelas mesmas
// evidencias. Isso nao aponta um veiculo, aponta que o perfil (marca, modelo,
// ano, final de placa) e comum demais. Caso real: uma Fazer trouxe tres
// "possiveis" do mesmo catalogo, que eram tres motos distintas.
//
// A API ja separa isso e manda em resumo.possiveis_ambiguos. Aqui a gente
// REFAZ a conta a partir das evidencias porque o snapshot e imutavel: o
// relatorio ja comprado guarda a resposta antiga, com os lotes ambiguos ainda
// na lista, e sem isto ele continuaria mostrando indicio onde nao ha. Mesmo
// caminho ja usado pro ano do chassi e pro nome da fonte: o snapshot no banco
// fica intacto, so a exibicao e reconciliada.
function assinaturaDaPassagem(p: any): string {
  return [...(p.evidencias || [])].sort().join('|')
}

const possiveisAgrupados = computed(() => {
  const possiveis = passagensLeilao.value.filter((p) => p.nivel === 'possivel' && !p.notificacao)
  const porAssinatura = new Map<string, typeof possiveis>()
  for (const p of possiveis) {
    const chave = assinaturaDaPassagem(p)
    const lista = porAssinatura.get(chave) || []
    lista.push(p)
    porAssinatura.set(chave, lista)
  }
  const distintas: typeof possiveis = []
  let ambiguas = 0
  for (const lista of porAssinatura.values()) {
    if (lista.length > 1) ambiguas += lista.length
    else distintas.push(lista[0])
  }
  return { distintas, ambiguas }
})

const passagensPossiveis = computed(() => possiveisAgrupados.value.distintas)
// Possiveis que a secao mostra em texto (distintos, sem foto; os com foto tem
// bloco proprio). Decisao do Cesar (16/out/2026): o possivel distinto APARECE.
// Nome historico: hoje sao TODOS os possiveis distintos (com ou sem foto). O
// card mostra ate 4 fotos do lote quando vierem (16/out/2026); o bloco de
// fotos abaixo fica so com os possiveis AMBIGUOS que tem foto.
const possiveisSemFoto = computed(() => passagensPossiveis.value)

// Contagem de lotes ambiguos: fica no snapshot e no log, NAO vai pra tela.
// Dizer ao cliente "existem 4 lotes parecidos que nao dao pra identificar" nao
// ajuda ele a decidir nada e ainda assusta. O que vale mostrar e o lote com
// foto, que ele consegue comparar (ver possiveisComFoto).
const ambiguos = computed(() =>
  Math.max(historicoLeilao.value?.resumo?.possiveis_ambiguos || 0, possiveisAgrupados.value.ambiguas),
)
const possiveisAbertas = ref(false)

// Uma passagem por vez aberta: a lista precisa continuar escaneavel.
const passagemAberta = ref<number | null>(null)
function alternarPassagem(idx: number) {
  passagemAberta.value = passagemAberta.value === idx ? null : idx
}

// "Tem indicio" passa a significar passagem que APONTA este veiculo. Um lote
// ambiguo nao aponta nada, entao a secao trata o caso como sem indicio e a
// linha explicativa aparece logo abaixo.
// So entra como indicio o que tem grau de certeza: confirmado e provavel. O
// "possivel" sozinho vira ruido, porque casa por perfil comum e pode ser outro
// veiculo do mesmo modelo, e o cliente nao tem como julgar. A excecao e quando
// a fonte publica FOTOS do lote: ai ele consegue comparar com o proprio
// veiculo, e o bloco aparece com esse proposito, separado e sem alarme.
const temIndicioReal = computed(() => passagensFortes.value.length > 0)

// Foto vence ambiguidade. Um lote so e "ambiguo" porque casou por um perfil
// comum e a gente nao consegue provar que e este veiculo; com foto, quem prova
// e o dono, olhando. Por isso este bloco olha TODOS os possiveis, inclusive os
// que a regra de ambiguidade tirou da lista textual.
const possiveisComFoto = computed(() => {
  const distintos = new Set(passagensPossiveis.value.map((p) => p.idx))
  return passagensLeilao.value.filter((p) => p.nivel === 'possivel' && !p.notificacao && p.fotos.length > 0 && !distintos.has(p.idx)).slice(0, 3)
})

// TODO possivel que aparece no relatorio (texto + foto), pela posicao na
// lista. Linha do tempo, checklist, grade e parecer usam ESTE conjunto: o que
// aparece num aparece nos outros, no mesmo nivel. Ambiguo sem foto fica fora
// de todos.
const idxPossiveisExibidos = computed(() => new Set([...possiveisSemFoto.value, ...possiveisComFoto.value].map((p) => p.idx)))
const nPossiveisExibidos = computed(() => idxPossiveisExibidos.value.size)

// ---------- numeracao das secoes ----------
// Dinamica porque nem toda secao existe em todo laudo (a basica nao tem
// indicadores; sem FIPE nao ha secao de valor). Numeracao fixa deixaria buraco.
// A grade de indicadores existe? Dito a partir do payload, e nao de
// `indicadores.value`: o cartao de roubo/furto precisa citar o numero da secao
// de ocorrencias, e ler `indicadores` daqui fecharia um ciclo entre os dois
// computeds. Cada ramo abaixo e um trecho que empurra cartao pra grade, entao
// a resposta e a mesma de `indicadores.value.length > 0`.
const temIndicadores = computed(() => (
  INDICADORES.some((i) => has(i.k))
  || Array.isArray(v.value?.restricoesItens)
  || has('situacao')
  || !!historicoLeilao.value?.resumo
))

const numSecao = computed(() => {
  const ordem: string[] = ['veh']
  if (temIndicadores.value) ordem.push('ind')
  if (linhaDoTempo.value.length > 1) ordem.push('tempo')
  // Basica: so o cartao de multas, e so quando o pedido tem o bloco (backfill, 18/11/2026).
  if (isBasica.value ? !!multasDetalhe.value : temIndicadores.value) ordem.push('restr')
  if (ocorrencias.value.length) ordem.push('ocorr')
  // Vehicle history partner blocks (owners always when they came; the other two only with something).
  if (telaDonosRel.value || historicoChegando.value) ordem.push('donos')
  if (telaUsoRel.value) ordem.push('uso')
  if (telaSinistroRel.value) ordem.push('sinistro')
  if (temSecaoLeilao.value) ordem.push('leilao')
  if (revendasFrota.value.length) ordem.push('frota')
  // Importacao e chassiOrigem NAO entram na numeracao: viraram subsecoes
  // dentro da ficha (rel__sub), igual Cadastral/Tecnica — nao sao mais card
  // proprio numerado.
  ordem.push('ficha')
  if (temValor.value) ordem.push('valor')
  ordem.push('check')
  const m: Record<string, number> = {}
  ordem.forEach((k, i) => { m[k] = i + 1 })
  return m
})

// Checklist de vistoria e transferencia (Relatorio 2.0, item 5): itens gerais
// + os que este relatorio acendeu (shared/checklist-compra.ts).
const checklist = computed(() => {
  const ind = (k: string) => !!indicadores.value.find((i: any) => i.k === k)?.ligado
  const leilaoForte = passagensFortes.value.length > 0 || g('indicadorLeilao') === true
  const leilaoPossivel = nPossiveisExibidos.value > 0
  return montarChecklist({
    leilao: leilaoForte ? 'confirmado' : leilaoPossivel ? 'possivel' : null,
    sinistro: sinistroParceiro.value || sinistroDetran.value || sinistroNacional.value,
    roubo: ocorrencias.value.length > 0 || g('indicadorRouboFurto') === true || !!rouboDetran.value,
    recallPendente: recallPendente.value,
    kmCaiu: hodometroSuspeito.value,
    gravame: ind('gravame'),
    restricaoJudicial: restricoes.value.some((r) => r.renajud || /judic/i.test(r.rotulo)),
    debitosCentavos: resumoDetran.value?.totalCentavos ?? null,
    licenciamentoAtrasado: (licenciamento.value as any)?.tom === 'alerta',
    baixado: ind('circulacao'),
    anotacoes: anotacoes.value.map((a) => a.titulo),
    gravameBaixado: !!baixaGravame.value,
  })
})

// ---------- checklist reativo (16/out/2026) ----------
// Estado marcado em premium_checklist (o snapshot e imutavel), por id estavel
// do item. Otimista: marca na hora e desfaz se o servidor recusar. Sincroniza
// ao abrir e quando a aba volta ao foco (outro aparelho pode ter marcado).
const marcadosChecklist = ref<Record<string, boolean>>({})
const erroChecklist = ref('')
const idsChecklist = computed(() => [...checklist.value.vistoria, ...checklist.value.transferencia].map((i) => i.id))
const checklistTotal = computed(() => idsChecklist.value.length)
const checklistMarcados = computed(() => idsChecklist.value.filter((id) => marcadosChecklist.value[id]).length)
async function sincronizarChecklist() {
  if (!entregue.value) return
  try {
    const r: any = await $fetch('/api/premium/checklist', { query: { token } })
    if (r?.marcados && typeof r.marcados === 'object') marcadosChecklist.value = { ...r.marcados }
  } catch { /* sem rede: fica o que esta na tela */ }
}
async function marcarChecklist(id: string, marcado: boolean) {
  const antes = !!marcadosChecklist.value[id]
  marcadosChecklist.value = { ...marcadosChecklist.value, [id]: marcado }
  erroChecklist.value = ''
  try { track('checklist_marcado', { item_id: id, marcado }) } catch { /* telemetria e best-effort */ }
  try {
    await $fetch('/api/premium/checklist', { method: 'POST', body: { token, item_id: id, marcado } })
  } catch {
    marcadosChecklist.value = { ...marcadosChecklist.value, [id]: antes }
    erroChecklist.value = 'Não conseguimos salvar agora. Tente marcar de novo.'
  }
}
function aoVoltarFocoChecklist() { if (document.visibilityState === 'visible') sincronizarChecklist() }
onMounted(() => {
  sincronizarChecklist()
  document.addEventListener('visibilitychange', aoVoltarFocoChecklist)
  window.addEventListener('focus', sincronizarChecklist)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', aoVoltarFocoChecklist)
  window.removeEventListener('focus', sincronizarChecklist)
})
// Relatorio carregado depois (poll de entrega): sincroniza quando virar entregue.
watch(entregue, (v) => { if (v) sincronizarChecklist() })

// ---------- valor e custo ----------
const vc = computed(() => data.value?.valorCusto ?? null)
// Correcoes feitas depois da entrega ("Atualizado em dd/mm/aaaa"). A API ja
// manda a lista conferida (shared/atualizacoes-relatorio.ts).
const atualizacoes = computed<{ data: string; texto: string }[]>(() =>
  Array.isArray((data.value as any)?.atualizacoes) ? (data.value as any).atualizacoes : [])

// Versao FIPE nao identificada com seguranca. Vale pro que vier daqui pra
// frente E pros relatorios ja gravados: o snapshot e imutavel, entao um
// relatorio antigo continua trazendo o valor do candidato ambiguo, e sem esta
// checagem ele seguiria exibindo numero errado como se fosse FIPE. Mesmo
// caminho ja usado no ano do chassi, no nome da fonte de leilao e nos lotes
// ambiguos.
const fipeIncerta = computed(() => fipeEIncerta(vc.value))
// Versoes compativeis so da tabela FIPE do veiculo: relatorio entregue antes
// da correcao pode trazer versao de carro num caminhao (PUF7J27 listava
// Touareg e Amarok). Sem nenhuma da tabela certa, a lista nao aparece.
const versoesCompativeis = computed(() => {
  const lista = vc.value?.fipeCandidato?.candidatos || []
  const tabela = tabelaDoSegmento(segmento.value)
  // Modelo, cabine, versao e motorizacao do nome (shared/versao-fipe.ts):
  // TRACKER nao lista ONIX, XEi nao lista SE-G, CS nao lista CD. Vale pra
  // relatorio ja entregue.
  const daTabela = lista.filter((c: any) => codigoDaTabela(c?.codigo_fipe, tabela))
  // Versao estimada: a lista inteira da duvida (ate 5) pra conferir e ajustar.
  return versoesParaExibir(daTabela, g('descricaoMarcaModelo')).slice(0, vc.value?.fipeEstimada ? 5 : 3)
})
// Duvida so de acabamento (valorCusto.fipeEstimada): valor da versao do meio,
// faixa entre a mais barata e a mais cara, e a lista pra o cliente ajustar.
const fipeEstimada = computed(() => !!vc.value?.fipeEstimada && !!vc.value?.fipe && !vc.value?.fipeEscolhaCliente)
const faixaFipe = computed(() => {
  const f = vc.value?.fipeFaixa
  return fipeEstimada.value && f && Number.isFinite(f.min) && Number.isFinite(f.max) ? f : null
})
// Camada 3: duvida SO de cambio (uma versao manual e uma automatica). A tela
// pergunta e o cliente toca na do carro dele; valor, historico, queda e
// seguro passam a ser os dessa versao (server/api/premium/fipe-escolha.post.ts).
const opcaoCambio = computed(() => opcoesDeCambio(versoesCompativeis.value))
const escolhaCambio = computed<any>(() => vc.value?.fipeEscolhaCliente ?? null)
const outraOpcaoCambio = computed(() => {
  const o = opcaoCambio.value, e = escolhaCambio.value
  if (!o || !e) return null
  return e.codigo_fipe === o.manual.codigo_fipe ? { rotulo: 'automático', c: o.automatico } : e.codigo_fipe === o.automatico.codigo_fipe ? { rotulo: 'manual', c: o.manual } : null
})
// Only the doors separate the two versions (2026-12-05): the buyer taps the
// doors of the car, same flow and endpoint as the gearbox.
const opcaoPortas = computed(() => opcoesDePortas(versoesCompativeis.value))
const escolhaPortas = computed<2 | 4 | null>(() => {
  const o = opcaoPortas.value, e = vc.value?.fipeEscolhaCliente
  if (!o || !e) return null
  return e.codigo_fipe === o.duas.codigo_fipe ? 2 : e.codigo_fipe === o.quatro.codigo_fipe ? 4 : null
})
const outraOpcaoPortas = computed(() => {
  const o = opcaoPortas.value
  if (!o || !escolhaPortas.value) return null
  return escolhaPortas.value === 2 ? { rotulo: '4 portas', c: o.quatro } : { rotulo: '2 portas', c: o.duas }
})
const escolhendoCambio = ref<string | null>(null)
const erroEscolhaCambio = ref('')
async function escolherCambio(codigo: string) {
  if (escolhendoCambio.value) return
  escolhendoCambio.value = codigo
  erroEscolhaCambio.value = ''
  try {
    await $fetch('/api/premium/fipe-escolha', { method: 'POST', body: { token, codigo } })
    await atualizarRelatorio()
  } catch {
    erroEscolhaCambio.value = 'Não foi possível atualizar agora. Tente de novo em instantes.'
  } finally {
    escolhendoCambio.value = null
  }
}
// Codigo FIPE da versao que deu o valor (shared/codigo-fipe.ts).
const codigoFipe = computed(() => codigoFipeDoRelatorio(vc.value))
// FIPE nao localizada: a fonte veio sem FIPE e nenhuma versao bateu com
// confianca (vc.fipeNaoLocalizado), ou relatorio entregue sem valorCusto
// nenhum (antigos, antes do fallback). A secao aparece com a linha dizendo
// isso, em vez de sumir.
const fipeNaoLocalizada = computed(() => entregue.value && !String(token).startsWith('_amostra') && !fipeIncerta.value && !vc.value?.fipe
  && (!vc.value || !!vc.value.fipeNaoLocalizado))
// Carro anterior a 1985: a tabela FIPE nao cobre, a linha explica em vez de 'nao localizado'.
const fipeAnteriorATabela = computed(() => fipeNaoLocalizada.value && anteriorATabelaFipe(g('anoModelo')))
const temValor = computed(() => Boolean(vc.value?.fipe || vc.value?.seguroAnual || vc.value?.custo5anos || fipeIncerta.value || fipeNaoLocalizada.value))
// Custo de ter este carro em 12 meses (Relatorio 2.0, item 9): estimativa,
// um numero por mes (shared/custo-12-meses.ts). So carro, so com FIPE segura.
const custo12 = computed(() => {
  if (segmento.value !== 'carro' || fipeIncerta.value) return null
  const fipeNum = Number(String(vc.value?.fipe || '').replace(/[^\d,]/g, '').replace(',', '.'))
  const uf = String(g('ufJurisdicao') || '').toUpperCase()
  if (!/^[A-Z]{2}$/.test(uf)) return null
  const comb = combustivelPraConta({
    codigo: g('codigoCombustivel'), cilindradaCc: g('cilindrada'),
    utilitario: /CAMIONETA|CAMINHONETE|UTILITARIO/i.test(String(g('descricaoTipoVeiculo') || '')),
    precos: PRECO_COMBUSTIVEL_UF[uf],
  })
  return custo12Meses({
    valorFipe: Number.isFinite(fipeNum) ? fipeNum : null,
    uf,
    // Null (IPVA out of the sum) when the state's rate depends on data we don't
    // hold: a tier is never guessed (shared/ipva-uf.ts).
    aliquotaIpva: aliquotaIpvaDoVeiculo(uf, veiculoIpvaDoRegistro({
      codigoCombustivel: g('codigoCombustivel'),
      potencia: g('potencia'),
      cilindrada: g('cilindrada'),
      descricaoMarcaModelo: g('descricaoMarcaModelo'),
      descricaoTipoVeiculo: g('descricaoTipoVeiculo'),
      descricaoEspecie: g('descricaoEspecie'),
    }, vc.value?.fipeModelo, Number.isFinite(fipeNum) ? fipeNum : null)),
    taxaLicenciamento: licenciamentoDaUf(uf)?.valor ?? null,
    licenciamentoOficial: licenciamentoDaUf(uf)?.oficial ?? false,
    seguroAnual: vc.value?.seguroAnual ?? null,
    // variacao REAL de 12 meses (quedaAno e da serie inteira)
    quedaAnoPct: variacaoFipe(vc.value?.historico, 12)?.pct ?? null,
    consumoKmL: comb?.consumoKmL ?? null,
    precoLitro: comb?.precoLitro ?? null,
    motorConsumo: comb?.motor ?? null,
    combustivel: comb?.combustivel ?? null,
    flex: comb?.flex ?? false,
    kmAno: KM_ANO_PADRAO,
  })
})
const fonteCusto12 = `Consumo: média de mercado para a cilindrada, não do modelo exato. Combustível: preço médio da ANP na UF (semana ${SEMANA_ANP}). Licenciamento: taxa 2026 da UF quando conferida no DETRAN ou na Fazenda; nas demais, valor de referência.`

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

// O grafico do historico vive em components/GraficoValor.vue (ECharts, SVG).
// So resta decidir aqui SE ha o que mostrar.
const temGrafico = computed(() => (vc.value?.historico?.length ?? 0) > 1)
// 13a: variacao em 12 e 24 meses + grafico recortado em 24 meses por padrao.
const variacao12 = computed(() => variacaoFipe(vc.value?.historico, 12))
const variacao24 = computed(() => variacaoFipe(vc.value?.historico, 24))
const graficoCompleto = ref(false)
const historicoGrafico = computed(() => {
  const h = vc.value?.historico || []
  if (graficoCompleto.value || h.length < 2) return h
  const fim = mesDoRotulo(h[h.length - 1].label)
  if (fim == null) return h
  const recorte = h.filter((p: any) => { const m = mesDoRotulo(p.label); return m != null && m >= fim - 24 })
  return recorte.length > 1 ? recorte : h
})
const graficoTemMais = computed(() => (vc.value?.historico?.length ?? 0) > historicoGrafico.value.length || graficoCompleto.value)
function fraseVariacao(v: { delta: number; pct: number; meses: number }): string {
  if (v.delta === 0) return `ficou estável em ${v.meses} meses`
  const quanto = `${brl(Math.abs(v.delta))} (${Math.abs(v.pct).toLocaleString('pt-BR')}%)`
  return v.delta < 0 ? `perdeu ${quanto} em ${v.meses} meses` : `valorizou ${quanto} em ${v.meses} meses`
}
// Serie que comeca muito depois do lancamento do ano-modelo: avisa em vez de
// parecer completa (shared/historico-fipe.ts).
const historicoDesde = computed(() => inicioTardioDoHistorico(vc.value?.historico, g('anoModelo')))

// ---------- ficha ----------
const linha = (rot: string, val: any) => (val === null || val === undefined || val === '' ? null : [rot, String(val)])


// Ocorrencias de roubo e furto: quando o indicador acende, ISTO e o detalhe
// que interessa — data, tipo e como o veiculo estava registrado na ocorrencia.
// So a completa recebe o objeto (whitelist).
const ocorrencias = computed(() => {
  const bloco: any = g('ocorrenciasRouboFurto')
  const lista = bloco && typeof bloco === 'object' ? bloco.ocorrencias : null
  if (!Array.isArray(lista)) return []
  return lista.map((o: any) => ({
    // Data pura: formata em UTC (ver comentario em licEmissao acima). O
    // 'T12:00:00' que existia aqui era uma tentativa de contornar o mesmo bug
    // por outro caminho (ancorar ao meio-dia pra sobreviver ao offset) — com
    // timeZone:'UTC' explicito ele fica desnecessario, a data crua ja basta.
    data: (() => {
      const d = new Date(String(o?.dataOcorrencia || ''))
      return Number.isNaN(d.getTime()) ? String(o?.dataOcorrencia || '') : d.toLocaleDateString('pt-BR', { timeZone: 'UTC' })
    })(),
    tipo: humanizar(o?.tipoOcorrenciaDeclaracao || o?.categoriaOcorrencia || 'Ocorrência'),
    categoria: humanizar(o?.categoriaOcorrencia),
    registro: [
      humanizar(o?.nomeMarcaModeloNoRegistroOcorrencia),
      humanizar(o?.nomeCorNoRegistroOcorrencia),
      o?.ufJurisdicaoNoRegistroOcorrencia,
    ].filter(Boolean).join(' · '),
  }))
})

// Os mesmos registros contados como HISTORIA: roubo, recuperacao e devolucao
// de um mesmo episodio viram um cartao so, com o desfecho no cabecalho. Tres
// cartoes vermelhos em sequencia faziam um caso encerrado em seis dias parecer
// tres problemas abertos.
const ETAPA_ROTULO: Record<EtapaEpisodio, string> = {
  ROUBO: 'Roubo', RECUPERACAO: 'Recuperação', DEVOLUCAO: 'Devolução',
}
const ORDEM_ETAPAS: EtapaEpisodio[] = ['ROUBO', 'RECUPERACAO', 'DEVOLUCAO']

const episodiosRoubo = computed(() => {
  const bloco: any = g('ocorrenciasRouboFurto')
  const lista = bloco && typeof bloco === 'object' ? bloco.ocorrencias : null
  return agruparEpisodios(lista).map((ep) => {
    const porEtapa = new Map(ep.registros.map((r) => [r.etapa, r]))
    // A tabela mostra sempre as tres etapas: "Sem registro" em vermelho na
    // linha que falta e o que diz que o caso esta em aberto.
    const linhas = ORDEM_ETAPAS.map((etapa) => {
      const r = porEtapa.get(etapa)
      return {
        etapa,
        rotulo: ETAPA_ROTULO[etapa],
        data: r ? dataBR(r.data) || r.data : null,
        // UF fica crua: humanizar transformaria "MG" em "Mg".
        detalhe: r ? [humanizar(r.marcaModelo), humanizar(r.cor), r.uf].filter(Boolean).join(', ') : '',
      }
    })
    const primeira = ep.registros[0]
    const titulo = ep.encerrado
      ? 'Episódio encerrado'
      : ep.etapaInicial === 'ROUBO'
        ? `${ep.tipoInicial === 'FURTO' ? 'Furto' : 'Roubo'} em aberto`
        : `${ETAPA_ROTULO[ep.etapaInicial]} sem registro de roubo`
    const sub = ep.encerrado
      ? (ep.duracaoDias === null
          ? 'Roubo, recuperação e devolução registrados'
          : `Roubo, recuperação e devolução em ${plural(ep.duracaoDias)}`)
      : 'Sem recuperação nem devolução registradas'
    return {
      encerrado: ep.encerrado,
      titulo,
      sub,
      tag: ep.encerrado ? 'Resolvido' : 'Pendente',
      linhas,
      chave: `${ep.etapaInicial}-${primeira?.data || 'sem-data'}`,
    }
  })
})

// Recall pendente: o indicador diz que existe, e o detalhe (montadora,
// campanha, componente) vem do portal publico, buscado na entrega. Enquanto
// ele nao chega, a secao mostra que a busca esta em andamento em vez de
// deixar a pessoa com a palavra "pendente" e nada mais.
const recallPendente = computed(() => g('indicadorRecall') === true)
const recallDetalhe = computed(() => {
  const r: any = data.value?.recall
  return r && r.status === 'ok' && Array.isArray(r.campanhas) && r.campanhas.length ? r : null
})
const recallCampanhas = computed(() => (recallDetalhe.value?.campanhas || []).map((c: any) => ({
  montadora: humanizar(c?.montadora) || null,
  campanha: c?.campanha || null,
  componente: humanizar(c?.componente) || null,
  descricao: c?.descricao || null,
  data_inicio: c?.data_inicio || null,
  situacao: humanizar(c?.situacao) || null,
})))
const RECALL_ORIENTACAO = 'O reparo é gratuito na concessionária da marca. Peça ao vendedor o comprovante do atendimento antes de fechar negócio.'
// Legenda "Campanha <id> · registrada em <data>" de uma campanha.
function legendaCampanha(c: any): string {
  const partes: string[] = []
  if (c?.campanha) partes.push(`Campanha ${c.campanha}`)
  if (c?.data_inicio) partes.push(`registrada em ${c.data_inicio}`)
  return partes.join(' · ')
}
// Subtitulo do cabecalho: a legenda da campanha quando ha uma so; senao o total.
const recallSubtitulo = computed(() => {
  const lista = recallCampanhas.value
  if (lista.length === 1) return legendaCampanha(lista[0])
  if (lista.length > 1) return `${lista.length} campanhas pendentes`
  return ''
})

// Modo AUTORITATIVO GM (Chevrolet + chassi cheio): a fonte da GM diz SE o recall
// esta aberto pra ESTE chassi e QUAIS campanhas. Quando vem (consultado), e a
// verdade; quando nao vem, o card cai no recall SENATRAN/local de cima.
const recallAutoritativo = computed(() => {
  const a: any = data.value?.recallAutoritativo
  return a && a.consultado === true ? a : null
})
const recallAbertoGM = computed(() => recallAutoritativo.value?.tem_recall_aberto === true)
// Recall dos EUA e informativo: com campanha nacional (SENATRAN, GM ou montadora)
// ele sai da tela (Cesar, 27/out/2026). O snapshot continua guardando.
const temRecallNacional = computed(() => recallPendente.value || recallCampanhas.value.length > 0
  || recallAbertoGM.value || recallCampanhasGM.value.length > 0 || (recallMontadora.value?.campanhas?.length ?? 0) > 0)
const recallEua = computed<RecallEuaTela | null>(() => temRecallNacional.value ? null : ((data.value as any)?.recallEua ?? null))
const recallCampanhasGM = computed(() => (recallAutoritativo.value?.campanhas || []).filter((c: any) => c?.titulo || c?.descricao))

// Recall da MONTADORA por chassi (Nissan, Mitsubishi): todo veiculo da marca
// com chassi cheio, com ou sem a flag do SENATRAN. O status vem da propria
// montadora (aberto/realizado), com data, concessionaria e km do atendimento.
// Com campanha listada, e a verdade e substitui o card do SENATRAN; sem
// campanha, o card do SENATRAN segue como sempre.
const NOME_MONTADORA: Record<string, string> = { nissan: 'Nissan', mitsubishi: 'Mitsubishi', 'mercedes-benz': 'Mercedes-Benz' }
const recallMontadora = computed(() => {
  const n: any = data.value?.recallMontadora
  return n && n.consultado === true && Array.isArray(n.campanhas) && n.campanhas.length ? n : null
})
const nomeMontadora = computed(() => NOME_MONTADORA[String(recallMontadora.value?.fonte || '')] || 'montadora')
const campanhasAbertas = computed(() => (recallMontadora.value?.campanhas || []).filter((c: any) => c.status === 'aberto'))
const campanhasRealizadas = computed(() => {
  const m: any = recallMontadora.value
  if (!m) return []
  const atend: any[] = Array.isArray(m.atendimentos) ? m.atendimentos : []
  return m.campanhas.filter((c: any) => c.status !== 'aberto').map((c: any) => ({
    ...c,
    // Casa pelo codigo; sem codigo (Mercedes manda null), pelo titulo.
    atendimento: atend.find((a: any) => (a.codigo && a.codigo === c.codigo) || (!c.codigo && a.titulo && a.titulo === c.titulo)) || null,
  }))
})
// "Campanha X · realizada em DD/MM/AAAA na concessionaria Y, com N km". Sem
// codigo (Mercedes), comeca direto em "Realizada em...".
function metaCampanhaRealizada(c: any): string {
  const partes: string[] = []
  if (c.codigo) partes.push(`Campanha ${c.codigo}`)
  if (c.status === 'excluido') {
    partes.push(`veículo excluído da campanha pela ${nomeMontadora.value}`)
  } else if (c.atendimento) {
    const a = c.atendimento
    let t = a.data ? `realizada em ${dataBr(a.data)}` : 'realizada'
    if (a.concessionaria) t += ` na concessionária ${a.concessionaria}`
    if (a.km != null) t += `, com ${Number(a.km).toLocaleString('pt-BR')} km`
    partes.push(t)
  }
  const txt = partes.join(' · ')
  return txt ? txt.charAt(0).toUpperCase() + txt.slice(1) : ''
}
// Hook de recall positivo na consulta gratis e nada pendente hoje: o relatorio
// diz QUAL campanha estava associada (shared/recall-associado.ts).
const cardAssociado = computed(() => cardRecallAssociado({
  sinal: data.value?.recallSinal,
  base: data.value?.recallBase,
  pendente: recallPendente.value || recallAbertoGM.value || campanhasAbertas.value.length > 0,
  montadoraComCampanhas: !!recallMontadora.value,
  anoFabricacao: g('anoFabricacao') as any,
}))
const marcaComConsultaMontadora = computed(() =>
  /\b(nissan|mmc|mitsubishi|m\.?\s*benz|mercedes)\b/i.test(String(g('descricaoMarcaModelo') || '')) && String(g('chassi') || '').trim().length === 17,
)
function dataBr(iso?: string | null): string {
  const m = String(iso || '').match(/(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

// Débitos e restrições no órgão de trânsito do estado (SP hoje). O indicador de
// multa diz que EXISTE; o valor e o detalhe vêm de uma busca solta na entrega,
// igual ao recall. A fonte não é citada pro cliente: é "o órgão de trânsito do
// estado". Só faz sentido pra veículo de SP com multa em aberto.
const multaIndicadorSP = computed(
  () => g('indicadorMultaRenainf') === true && String(g('ufJurisdicao') || '').toUpperCase() === 'SP',
)
// Veiculo registrado em SP, SC ou MG: a consulta DETRAN (Infosimples) roda pra TODO pedido
// dessas UFs (multas, hodometro, IPVA, licenciamento), nao so quando o RENAINF acende.
// Por isso o bloco e o poll acompanham qualquer veiculo de SP, nao so multa.
// Mesmo gate do servidor (DETRAN_UFS.gate): desde 13/out TODAS as UFs do mapa sao
// consultadas sempre, com ou sem multa RENAINF (decisao do Cesar). UF fora da
// lista nunca e consultada: sem isso o bloco ficava em "Consultando..." pra sempre.
const UFS_COM_DETRAN = ['SP', 'SC', 'MG', 'BA', 'RS', 'GO', 'PR', 'DF', 'CE', 'PA', 'AM', 'PE', 'ES', 'MA', 'AC', 'AL', 'PI', 'RR', 'RO', 'RN', 'RJ']
const ehVeiculoSpTela = computed(() => UFS_COM_DETRAN.includes(String(g('ufJurisdicao') || '').toUpperCase()))
const ufDetranTela = computed(() => String(g('ufJurisdicao') || '').toUpperCase())
const multasDetalhe = computed(() => {
  const m: any = data.value?.multas
  return m && (m.status === 'ok' || m.status === 'sem_debito') ? m : null
})
// "dd/mm/aaaa" ja passou? (prazo de defesa de autuacao antiga, ex.: 2022)
function prazoPassou(br: string): boolean {
  const m = String(br || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return false
  return new Date(`${m[3]}-${m[2]}-${m[1]}T23:59:59-03:00`).getTime() < Date.now()
}
// Autuacoes em andamento com detalhe (DETRAN-MG e outras UFs que mandam a lista).
const autuacoesItens = computed<any[]>(() => {
  const l = (multasDetalhe.value as any)?.autuacoes_itens
  return Array.isArray(l) ? l.filter((a: any) => a && typeof a === 'object') : []
})
// Consulta do DETRAN nao rodou (credencial ausente/travada no servidor): sem
// isso o bloco ficava em "Consultando..." pra sempre.
// 'protegido' (proprietario bloqueou a consulta no DETRAN, code 620) tambem e
// final: entra junto em todo lugar que encerra a espera.
const multasProtegido = computed(() => (data.value?.multas as any)?.status === 'protegido')
const multasIndisponivel = computed(() => (data.value?.multas as any)?.status === 'indisponivel' || multasProtegido.value)
const ufMultasProtegido = computed(() => String((data.value?.multas as any)?.uf || ufDetranTela.value || '').toUpperCase())

// Ordem do Cesar (30/set): com multa no SENATRAN (RENAINF, ou SP que consulta
// sempre) o loading ESPERA a consulta ao DETRAN antes de abrir o relatorio. O
// servidor grava o bloco (ok) ou 'indisponivel' (erro, sem credencial); a tela
// solta assim que um dos dois chega. Limite: 150s desde a entrega (a chamada
// ao Infosimples pode levar minutos; depois disso o relatorio abre e o bloco de
// multas segue acompanhando, ver multasSemResposta) e, pra quem acabou de pagar, nunca menos de
// 60s desde que a tela viu a entrega (protege de relogio adiantado). Passou
// disso, abre o relatorio com "indisponivel" no bloco de multas.
const LIMITE_DETRAN_MS = 150 * 1000
const MIN_ESPERA_DETRAN_MS = 60 * 1000
const agoraMs = ref(Date.now())
const vistoEntregueEm = ref<number | null>(null)
// Relatorio 2.0: o servidor manda o estado de cada fonte lenta e ate quando
// a tela espera (entrega + 5 min). Com isso a espera vale pra TODAS as fontes
// (DETRAN, SEFAZ, recall, montadora, RENAJUD), com o progresso por fonte.
const fontesRel = computed<{ fonte: string; rotulo: string; estado: string }[] | null>(() => Array.isArray((data.value as any)?.fontes) ? (data.value as any).fontes : null)
const fonteDetran = computed(() => fontesRel.value?.find((f) => f.fonte === 'detran') || null)
const prazoDetran = computed<number | null>(() => {
  if (fontesRel.value) {
    if (!entregue.value || !fontesRel.value.length) return null
    const ate = new Date((data.value as any)?.aguardarAte || '').getTime()
    if (!Number.isFinite(ate)) return null
    const visto = vistoEntregueEm.value ?? agoraMs.value
    const ent = new Date(data.value?.entregue_em || '').getTime()
    // Entrega recente (10 min): garante o minimo de 60s de espera na tela.
    return Number.isFinite(ent) && visto - ent < 10 * 60 * 1000 ? Math.max(ate, Math.min(visto + MIN_ESPERA_DETRAN_MS, ent + 10 * 60 * 1000)) : ate
  }
  // Basica nao consulta o DETRAN na entrega: sem lista de fontes do servidor, nada a esperar (18/11/2026).
  if (!entregue.value || !ehVeiculoSpTela.value || isBasica.value) return null
  const visto = vistoEntregueEm.value ?? agoraMs.value
  const ent = new Date(data.value?.entregue_em || '').getTime()
  if (!Number.isFinite(ent)) return visto + LIMITE_DETRAN_MS
  let prazo = ent + LIMITE_DETRAN_MS
  // Entrega recente (10 min): garante o minimo de 60s de espera na tela.
  if (visto - ent < 10 * 60 * 1000) prazo = Math.max(prazo, Math.min(visto + MIN_ESPERA_DETRAN_MS, ent + 10 * 60 * 1000))
  return prazo
})
// Relatorio entregue na tela (o ramo final do template): so ai a escala de
// fonte do laudo sobe ~10% (--rel-fs). Pix pendente, cartao, carregando e
// erro ficam no tamanho de sempre.
const mostrandoLaudo = computed(() => !!data.value && !error.value && entregue.value && !aguardandoDetran.value)
const aguardandoDetran = computed(() => {
  if (prazoDetran.value == null || agoraMs.value >= prazoDetran.value) return false
  if (fontesRel.value) return fontesRel.value.some((f) => f.estado === 'consultando')
  return !multasDetalhe.value && !multasIndisponivel.value
})
// Passou do limite da tela de espera sem bloco: o relatorio abre, mas o bloco
// de multas segue "Consultando o DETRAN-XX" e a tela continua acompanhando
// (pollMultas) ate o servidor gravar o status final. "Indisponivel" SO quando o
// backend gravar (incidente 01-03/out: a consulta da Infosimples pode levar
// minutos, com 1 retry, e a tela dizia indisponivel antes da resposta).
const multasSemResposta = computed(() => prazoDetran.value != null && !multasDetalhe.value && !multasIndisponivel.value && !aguardandoDetran.value)
// Acompanhamento ate 12 min da entrega (300 s + retry + 330 s no pior caso).
const LIMITE_ACOMPANHAR_MS = 12 * 60 * 1000
const acompanhamentoEsgotado = ref(false)
// Relatorio antigo (entregue ha mais de 30 min) sem bloco nem status: a consulta
// nao vai mais chegar; vale o texto de indisponivel de sempre.
const multasSemRespostaAntigo = computed(() => {
  const ent = new Date(data.value?.entregue_em || '').getTime()
  return multasSemResposta.value && Number.isFinite(ent) && Date.now() - ent > 30 * 60 * 1000
})
// Sem multa RENAINF, DETRAN que falhou some do relatorio (falha silenciosa).
const multasFalhaSilenciosa = computed(() => fonteDetran.value?.estado !== 'chegando' && esconderMultasQueFalharam({
  renainf: g('indicadorMultaRenainf'),
  status: (data.value?.multas as any)?.status ?? null,
  semRespostaAntigo: multasSemRespostaAntigo.value,
}))
let tickDetran: any = null
let pollDetran: any = null
function pararEsperaDetran() {
  if (tickDetran) { clearInterval(tickDetran); tickDetran = null }
  if (pollDetran) { clearInterval(pollDetran); pollDetran = null }
}
onMounted(() => {
  watch(aguardandoDetran, (esperando) => {
    if (!esperando) { pararEsperaDetran(); return }
    if (vistoEntregueEm.value == null) vistoEntregueEm.value = Date.now()
    if (!tickDetran) tickDetran = setInterval(() => { agoraMs.value = Date.now() }, 1000)
    if (!pollDetran) {
      pollDetran = setInterval(async () => {
        await atualizarRelatorio()
      }, 3000)
    }
  }, { immediate: true })
})
function reais(centavos?: number | null): string | null {
  if (centavos == null) return null
  // Com separador de milhar: "R$ 2.970,56", nao "R$ 2970,56".
  return `R$ ${(centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
// Total "Para regularizar" = multas + licenciamento + IPVA em aberto. null quando nao ha nada a pagar (nao mostra o total).
// Sem bloco estadual (indisponivel/protegido): status pela base nacional.
// Com bloco, a caixa "Para transferir" ja diz tudo (feedback do Cesar, 14/out).
const statusNacional = computed(() => statusBaseNacional({ renainf: g('indicadorMultaRenainf'), licAno: licAno.value }))
// RENAINF aceso e DETRAN sem multa: texto aprovado (multa de fora do estado).
const textoRenainfFora = computed(() => ufRenainfFora.value ? textoMultasRenainfForaDoDetran(ufRenainfFora.value) : null)
// IPVA em aberto discriminado: itens do DETRAN (ipva_itens) + SEFAZ (ipva_sefaz,
// GO), um por exercicio, mais novo primeiro, com o total.
const ipvaLista = computed(() => {
  const m: any = multasDetalhe.value
  const det = Array.isArray(m?.ipva_itens) ? m.ipva_itens.map((x: any) => ({ ...x, sefaz: false })) : []
  const sef = Array.isArray(m?.ipva_sefaz) ? m.ipva_sefaz.map((x: any) => ({ ...x, sefaz: true })) : []
  const itens = [...det, ...sef]
    .filter((x: any) => Number(x?.valor_centavos) > 0)
    .sort((a: any, b: any) => (Number(b.ano) || 0) - (Number(a.ano) || 0))
  // Total pela FONTE (ipva_total_centavos), nunca a soma da lista: no FGP0J33
  // o DETRAN-SP listou o mesmo IPVA duas vezes e a soma dobrava (23/out/2026).
  // Sem total da fonte (snapshot antigo), cai na soma.
  const daFonte = Number(m?.ipva_total_centavos)
  return {
    itens,
    total: daFonte > 0 ? daFonte : itens.reduce((acc: number, x: any) => acc + Number(x.valor_centavos), 0),
    temSefaz: itens.some((x: any) => x.sefaz),
  }
})
// Extrato de quilometragem: cada leitura com o quanto rodou desde a anterior
// (primeira linha "-"). `caiu` marca uma leitura menor que a anterior.
// Leituras de km de todas as fontes: DETRAN (vistorias) + atendimentos de
// recall da montadora que trazem km (Mitsubishi), em ordem de data.
// Leitura de hodometro mais recente (com data), pra comparar com o km do leilao.
const kmMaisRecente = computed(() => {
  const l = (kmLeituras.value as any[]).filter((h) => h?.data && Number.isFinite(Number(h.km)))
  if (!l.length) return null
  const u = [...l].sort((a, b) => String(a.data).localeCompare(String(b.data)))[l.length - 1]
  return { km: Number(u.km), data: String(u.data) }
})
const kmLeituras = computed(() => {
  const det = (Array.isArray(multasDetalhe.value?.hodometro) ? multasDetalhe.value!.hodometro : [])
    .map((h: any) => ({ data: h?.data ?? null, km: Number(h?.km), fonte: 'DETRAN' }))
  const m: any = data.value?.recallMontadora
  const mont = (m?.consultado && Array.isArray(m.atendimentos) ? m.atendimentos : [])
    .filter((a: any) => a?.km != null && Number.isFinite(Number(a.km)) && a?.data)
    .map((a: any) => ({ data: a.data, km: Number(a.km), fonte: `${NOME_MONTADORA[String(m.fonte)] || 'Montadora'} (recall)` }))
  if (!mont.length) return det
  return [...det, ...mont].sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')))
})
const kmComMontadora = computed(() => kmLeituras.value.some((l: any) => l.fonte !== 'DETRAN'))
const hodometroSuspeito = computed(() => !!multasDetalhe.value?.hodometro_suspeito || hodometroExtrato.value.some((h) => h.caiu))
// Alerta (km caiu) ou orientacao com a ultima leitura: shared/hodometro-texto.ts.
const fraseHodometro = computed(() => textoHodometro({ suspeito: hodometroSuspeito.value, extrato: hodometroExtrato.value }))
// Caixa "Para transferir" e procedencia/data dos subblocos (shared/detran-quitar.ts).
// Restricoes do DETRAN classificadas (shared/restricao-detran-classe.ts, Cesar
// 16/out): o que so nega ("nao possui impedimentos") sai da lista e das travas;
// duvida sem veredito do revisor vira informacao neutra. Lista, "Para
// transferir" e a linha de "sem restricoes" leem DAQUI, pra contar a mesma coisa.
const restrDetran = computed(() => restricoesDetranParaTela(
  (multasDetalhe.value as any)?.restricoes_detran,
  (data.value as any)?.restricoesDetranRevisor || {},
))
// Baixa (quitacao) do gravame informada pelo DETRAN (MES7B45, 21/out/2026): nao
// e restricao. Divergencia quando o mesmo relatorio ainda lista alienacao ativa.
const baixaGravame = computed(() => restrDetran.value.baixas[0] || null)
const alienacaoAtiva = computed(() => {
  const nac = itensQueRestringem(v.value?.restricoesItens)
  const naNacional = Array.isArray(nac) && nac.some((r: any) => /ALIENACAO|GRAVAME|ARRENDAMENTO|RESERVA_DE_DOMINIO/.test(normalizaChave(r)))
  const noDetran = restrDetran.value.reais.some((r) => r.tipo === 'financeira' || r.tipo === 'sng' || /ALIENA|GRAVAME|FIDUC/i.test(r.texto))
  return naNacional || noDetran
})
const fraseBaixa = computed(() => (baixaGravame.value ? fraseParecerBaixa(baixaGravame.value.data, alienacaoAtiva.value) : ''))
const resumoDetran = computed(() => multasDetalhe.value ? resumoQuitar({
  bloco: { ...(multasDetalhe.value as any), restricoes_detran: restrDetran.value.reais.map((r) => ({ tipo: r.tipo, texto: r.texto })) },
  ufVeiculo: ufDetranTela.value,
  restricoesNacionais: itensQueRestringem(v.value?.restricoesItens),
  indicadorRouboFurto: g('indicadorRouboFurto') === true,
}) : null)
// Ha multa, IPVA ou licenciamento em aberto no DETRAN (valor > 0 ou IPVA ainda sem valor)?
const temDebitosAbertos = computed(() => {
  const r = resumoDetran.value
  return !!r && ((r.totalCentavos || 0) > 0 || !!r.ipvaSemValor)
})
const procDebitos = computed(() => {
  const estado = multasDetalhe.value ? 'ok' : multasProtegido.value ? 'protegido' : multasIndisponivel.value ? 'indisponivel' : null
  if (!estado) return null
  return procedenciaDebitos({ uf: ufDoBlocoDetran(data.value?.multas as any, ufDetranTela.value), consultadoEm: (data.value?.multas as any)?.consultadoEm || (data.value as any)?.detranConsultadoEm, estado, origem: (data.value?.multas as any)?.origem })
})
const procKm = computed(() => {
  const ext = hodometroExtrato.value
  if (!ext.length) return null
  return procedenciaKm({ uf: ufDoBlocoDetran(data.value?.multas as any, ufDetranTela.value), fontes: ext.map((h) => h.fonte), ultimaData: ext[ext.length - 1].data })
})
// Linha do tempo unica (shared/linha-do-tempo.ts): fabricacao, leiloes,
// roubo/recuperacao, recalls com km, hodometro, licenciamento e multas por ano.
// Leiloes na linha do tempo: com a linha_do_tempo da leiloes-api (Relatorio
// 2.0), um evento por leilao (fontes e praças juntas) e o intervalo da
// recorrencia; os "possiveis" seguem vindo das passagens (a API so agrupa
// confirmado/provavel). Snapshot antigo: uma linha por passagem, como antes.
function leiloesDaLinhaDoTempo(passagens: any[]) {
  const api = historicoLeilao.value?.linha_do_tempo
  if (!Array.isArray(api) || !api.length) {
    // Mesmo conjunto da secao de leilao: possivel so se exibido (distinto ou
    // com foto); notificacao "possivel" nao aparece na secao, entao aqui tambem nao.
    return passagens
      .map((p: any, i: number) => ({ p, i }))
      .filter(({ p, i }) => (p.nivel === 'possivel' ? !ehNotificacao(p) && idxPossiveisExibidos.value.has(i) : !notificacaoCoberta(p, passagens)))
      .map(({ p }) => ({
        // Partner record with only the year: the timeline places it in that year.
        data: p.data_leilao || (/^\d{4}$/.test(String(p.ano_leilao ?? '')) ? String(p.ano_leilao) : null),
        titulo: fonteExibicaoLeilao(p),
        detalhe: [p.ano_leilao_estimado === true && !p.data_leilao ? 'ano estimado' : null, p.ref ? `Edital ${p.ref}` : null, p.lote ? `Lote ${p.lote}` : null].filter(Boolean).join(' · '),
        notificacao: ehNotificacao(p),
        // Provavel conta como passagem (mesmo nivel "forte" da secao 5).
        confirmado: p.nivel !== 'possivel',
      }))
  }
  const intervalos: number[] = historicoLeilao.value?.recorrencia?.intervalosMeses || []
  let nLeilao = 0
  const eventos = api.filter((e: any) => !eventoNotificadoCoberto(e, passagens)).map((e: any) => {
    const ehLeilao = e.tipo !== 'notificado'
    const intervalo = ehLeilao && nLeilao > 0 && intervalos[nLeilao - 1] != null ? textoIntervalo(intervalos[nLeilao - 1]) : null
    if (ehLeilao) nLeilao++
    const fim = e.dataFim && e.dataFim !== e.data ? `até ${dataBRIso(e.dataFim)}` : null
    return {
      data: e.data,
      titulo: (e.fontes || []).join(', '),
      detalhe: [fim, e.nPassagens > 1 ? `${e.nPassagens} registros` : null].filter(Boolean).join(' · '),
      notificacao: e.tipo === 'notificado',
      judicial: e.tipo === 'leilao_judicial',
      confirmado: true,
      intervalo,
    }
  })
  const possiveis = passagens.filter((p: any, i: number) => p.nivel === 'possivel' && !ehNotificacao(p) && idxPossiveisExibidos.value.has(i)).map((p: any) => ({
    data: p.data_leilao || (/^\d{4}$/.test(String(p.ano_leilao ?? '')) ? String(p.ano_leilao) : null),
    titulo: fonteExibicaoLeilao(p),
    detalhe: p.lote ? `Lote ${p.lote}` : '',
    confirmado: false,
  }))
  return [...eventos, ...possiveis]
}

const linhaDoTempo = computed(() => {
  const blocoRoubo: any = g('ocorrenciasRouboFurto')
  const eps = agruparEpisodios(blocoRoubo && typeof blocoRoubo === 'object' ? blocoRoubo.ocorrencias : null)
  const passagens: any[] = Array.isArray(historicoLeilao.value?.passagens) ? historicoLeilao.value.passagens : []
  const lic: any = g('ultimoLicenciamento')
  const hist = !fipeIncerta.value ? vc.value?.historico : null
  return montarLinhaDoTempo({
    fipeNaData: (iso) => fipeNoMes(hist, iso)?.price ?? null,
    anoFabricacao: g('anoFabricacao') as any,
    anoModelo: g('anoModelo') as any,
    leiloes: leiloesDaLinhaDoTempo(passagens),
    roubo: eps.flatMap((ep) => ep.registros.map((r) => ({ etapa: r.etapa, data: r.data, tipo: ep.tipoInicial }))),
    recallsAtendidos: campanhasRealizadas.value.filter((c: any) => c.atendimento?.data).map((c: any) => ({ data: c.atendimento.data, titulo: c.titulo, km: c.atendimento.km })),
    recallsAbertos: recallCampanhas.value.filter((c: any) => c.data_inicio).map((c: any) => ({ data: c.data_inicio, titulo: c.componente || c.campanha })),
    hodometro: kmLeituras.value.map((h: any) => ({ data: h?.data ?? null, km: Number(h?.km) })),
    licenciamento: lic && typeof lic === 'object' && lic.anoLicenciamento ? { ano: lic.anoLicenciamento, emissao: lic.dataHoraEmissao || null } : null,
    revendasFrota: revendasFrota.value.map((r) => ({ data: r.data, saiuEm: r.saiuEm, km: r.km, condicao: r.condicao, precoVsFipe: textoPrecoVsFipe(r) })),
    multas: (multasDetalhe.value?.multas_itens || []).map((m: any) => ({ data: m.dataInfracao, valorCentavos: Math.round((Number(m.valor) || 0) * 100) })),
  })
})

const hodometroExtrato = computed(() => {
  const lista = kmLeituras.value
  return lista.map((h: any, i: number) => {
    const km = Number(h?.km)
    const prev = i > 0 ? Number(lista[i - 1]?.km) : null
    const delta = prev == null || !Number.isFinite(prev) ? null : km - prev
    return {
      data: formatarDataBR(h?.data),
      km: Number.isFinite(km) ? km.toLocaleString('pt-BR') : '-',
      rodou: delta == null ? '-' : `${delta >= 0 ? '+' : ''}${delta.toLocaleString('pt-BR')}`,
      caiu: delta != null && delta < 0,
      fonte: h?.fonte || 'DETRAN',
    }
  })
})
// Rotulo humano do tipo de restricao do DETRAN.
function rotuloRestricao(tipo?: string | null): string {
  const map: Record<string, string> = {
    financeira: 'Financeira', judiciaria: 'Judiciária',
    administrativa: 'Administrativa', tributaria: 'Tributária', furto: 'Furto/roubo',
    sng: 'Gravame (SNG)', baixa: ROTULO_GRAVAME_BAIXADO, situacao: 'Situação', divida_ativa: 'Dívida ativa', recuperado: 'Veículo recuperado',
    outros_debitos: 'Outros débitos', licenciamento_notificado: 'Licenciamento notificado', cadastro: 'Cadastro', clonagem: 'Clonagem',
  }
  return map[String(tipo || '')] || 'Restrição'
}

// dd/mm/aaaa a partir de ISO (YYYY-MM-DD), sem depender de timezone.
function formatarDataBR(iso?: string | null): string {
  const s = String(iso || '')
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s
}

// Historico existe, mas sem nada pendente: o resumo para de acender vermelho e
// passa a dizer o que de fato aconteceu.
const rouboTudoEncerrado = computed(() => {
  const bloco: any = g('ocorrenciasRouboFurto')
  const lista = bloco && typeof bloco === 'object' ? bloco.ocorrencias : null
  return tudoEncerrado(agruparEpisodios(lista))
})

const fichaCadastral = computed(() => [
  linha('Placa', data.value?.placa),
  linha('Renavam', g('renavam')),
  linha('Chassi', g('chassi')),
  // Vem da fonte livre da placa (server: report.get.ts), so no relatorio pago.
  linha('Número do motor', data.value?.motor),
  // Do mesmo registro nacional do numero do motor, pela base parceira (Cesar, 25/11): so quando veio.
  linha('Número da caixa de câmbio', historicoVeicular.value?.caixaCambio),
  linha('Marca / modelo', g('descricaoMarcaModelo')),
  linha('Ano fab. / modelo', has('anoFabricacao') ? `${g('anoFabricacao')} / ${g('anoModelo')}` : null),
  linha('Cor', humanizar(g('descricaoCor'))),
  linha('Espécie', humanizar(g('descricaoEspecie'))),
  linha('Tipo do veículo', humanizar(g('descricaoTipoVeiculo'))),
  linha('Categoria', humanizar(g('descricaoCategoria'))),
  linha('Procedência', humanizar(g('procedencia'))),
  linha('Situação', humanizar(g('situacao'))),
  linha('UF da jurisdição', g('ufJurisdicao')),
  linha('Município', humanizar(g('municipio'))),
  // "Primeiro emplacamento" (municipio da wdapi, via preview do pedido) foi
  // removido: o Cesar constatou que o dado vem inconsistente (as vezes e o
  // 1o emplacamento de fato, as vezes reflete a situacao atual, sem como
  // diferenciar so pelo payload). O 'Município' acima (SENATRAN) e confiavel
  // e fica. Sem fonte confiavel = sem exibir (mesmo criterio do vin-decoder).
].filter(Boolean) as [string, string][])

// Unidades explicitas: "97" e "1400" sozinhos nao dizem nada.
const fichaTecnica = computed(() => [
  linha('Potência', medida('potencia') ? `${g('potencia')} cv` : null),
  linha('Cilindrada', medida('cilindrada') ? `${g('cilindrada')} cm³` : null),
  linha('Número de eixos', medida('quantidadeDeEixos') ? g('quantidadeDeEixos') : null),
  linha('Lotação', medida('lotacao') ? `${g('lotacao')} lugares` : null),
  linha('Peso bruto total', medida('pesoBruto') ? `${g('pesoBruto')} t` : null),
  linha('Cap. máx. de carga', medida('capacidadeMaximaDeCarga') ? `${g('capacidadeMaximaDeCarga')} t` : null),
  linha('Cap. máx. de tração', medida('capacidadeMaximaDeTracao') ? `${g('capacidadeMaximaDeTracao')} t` : null),
].filter(Boolean) as [string, string][])

const dataNfse = (iso: any) => {
  if (!iso) return ''
  const dt = new Date(String(iso))
  return Number.isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}
const valorNfse = (c: any) =>
  c == null ? '' : (Number(c) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ')
// Importacao: SO pra veiculo estrangeiro (procedencia === 'ESTRANGEIRO').
// `importacao` vem com campos zerados/vazios pra veiculo nacional (o
// comentario de camposRestantes() em shared/planos.ts ja nota isso — "quatro
// zeros"), entao alem do gate por procedencia cada campo tambem descarta
// "0"/vazio individualmente, senao a linha aparece com um zero sem sentido.
// Data pura (declaracao de importacao): mesmo motivo do timeZone:'UTC' em
// licEmissao/ocorrencias acima — sem isto, "2012-04-20" pode virar 19/04
// pro fuso de Brasilia, e SSR/client podem divergir (hydration mismatch).
const dataBR = (iso: any) => {
  if (!iso) return null
  const dt = new Date(String(iso))
  return Number.isNaN(dt.getTime()) ? null : dt.toLocaleDateString('pt-BR', { timeZone: 'UTC' })
}
const linhaImportacao = (rot: string, val: any) => {
  if (val === null || val === undefined || val === '') return null
  const s = String(val)
  if (s === '0' || s === '00000000000') return null
  return [rot, s]
}
const fichaImportacao = computed(() => {
  if (String(g('procedencia') || '').toUpperCase() !== 'ESTRANGEIRO') return []
  const imp = g('importacao') as any
  if (!imp || typeof imp !== 'object') return []
  return [
    linhaImportacao('Data da declaração', dataBR(imp.dataDeclaracaoImportacao)),
    linhaImportacao('Nº da declaração de importação', imp.numeroDeclaracaoImportacao),
    // Codigo da URF da Receita -> nome da unidade (shared/urf-receita.ts, 22/out/2026).
    linhaImportacao('Órgão de despacho', textoUrf(imp.codigoOrgaoSrf)),
    linhaImportacao('Nº do processo de importação', imp.numeroProcessoImportacao),
    linhaImportacao('Nº do registro de despacho aduaneiro', imp.numeroRegistroDespachoAduaneira),
  ].filter(Boolean) as [string, string][]
})

// Origem do chassi: decode de VIN (services/vin-decoder), so completa. O
// server ja faz o gate por plano (nunca monta chassiOrigem pra basica) — aqui
// e so questao de ter o dado ou nao (fail-open: servico fora, campo vem
// null, secao inteira some). Cada linha omite campo null individualmente
// (ex: planta e frequentemente desconhecida).
// Pais/fabricante do vin-decoder: overrides curados (nossos) ja vem bem
// formatados ("Volkswagen do Brasil", "Brasil"); o que sobra do vPIC cru
// (WMI nao curado) vem GRITANDO em ingles ("MEXICO"). Traduz os paises mais
// comuns; title-case so entra se a string estiver TODA em maiuscula (senao
// "Volkswagen do Brasil" virava "Volkswagen Do Brasil" — capitaliza
// conectivo errado).
const PAISES_PT: Record<string, string> = {
  MEXICO: 'México', GERMANY: 'Alemanha', JAPAN: 'Japão',
  'UNITED STATES': 'Estados Unidos', 'UNITED STATES OF AMERICA': 'Estados Unidos', USA: 'Estados Unidos',
  'SOUTH KOREA': 'Coreia do Sul', KOREA: 'Coreia do Sul', ITALY: 'Itália', FRANCE: 'França',
  SPAIN: 'Espanha', BRAZIL: 'Brasil', ARGENTINA: 'Argentina', CHINA: 'China', CANADA: 'Canadá',
  'UNITED KINGDOM': 'Reino Unido', INDIA: 'Índia', SWEDEN: 'Suécia', 'CZECH REPUBLIC': 'República Tcheca',
  POLAND: 'Polônia', BELGIUM: 'Bélgica', THAILAND: 'Tailândia', AUSTRIA: 'Áustria',
  SLOVAKIA: 'Eslováquia', TURKEY: 'Turquia', PORTUGAL: 'Portugal', RUSSIA: 'Rússia',
  'SOUTH AFRICA': 'África do Sul',
  // Nomes do vPIC que ficavam em ingles (lista da tabela wmi do vin-decoder).
  'UNITED STATES (USA)': 'Estados Unidos', 'UNITED KINGDOM (UK)': 'Reino Unido', ENGLAND: 'Inglaterra',
  'HONG KONG': 'Hong Kong', TAIWAN: 'Taiwan', VIETNAM: 'Vietnã', AUSTRALIA: 'Austrália', DENMARK: 'Dinamarca',
  URUGUAY: 'Uruguai', NORWAY: 'Noruega', SWITZERLAND: 'Suíça', 'SAUDI ARABIA': 'Arábia Saudita',
  'PUERTO RICO': 'Porto Rico', 'NEW ZEALAND': 'Nova Zelândia', NETHERLANDS: 'Países Baixos', FINLAND: 'Finlândia',
  ESTONIA: 'Estônia', SLOVENIA: 'Eslovênia', SINGAPORE: 'Singapura', SERBIA: 'Sérvia', ROMANIA: 'Romênia',
  PHILIPPINES: 'Filipinas', 'NORTH MACEDONIA': 'Macedônia do Norte', LUXEMBOURG: 'Luxemburgo', ISRAEL: 'Israel',
  IRELAND: 'Irlanda', INDONESIA: 'Indonésia', HUNGARY: 'Hungria', COLOMBIA: 'Colômbia',
}
const CONECTIVOS_PT = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])
function humanizarPaisFabricante(bruto: any, ehPais: boolean): string | null {
  if (!bruto) return null
  const s = String(bruto).trim()
  if (ehPais) {
    const traduzido = PAISES_PT[s.toUpperCase()]
    if (traduzido) return traduzido
  }
  const gritando = s === s.toUpperCase() && /[A-ZÀ-Ú]/.test(s)
  if (!gritando) return s
  return s.toLowerCase().split(' ').map((w, i) => (CONECTIVOS_PT.has(w) && i > 0 ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
}
// Sem frase-resumo "Fabricado pela X em Y." (pedido do Cesar, 02/out): a
// ficha logo abaixo (Fabricante, Pais de fabricacao, Ano-modelo, Planta) ja
// diz tudo.

const fichaChassiOrigem = computed(() => {
  const co = data.value?.chassiOrigem
  if (!co) return []
  return [
    linha('Fabricante', humanizarPaisFabricante(co.fabricante, false)),
    linha('País de fabricação', humanizarPaisFabricante(co.pais, true)),
    linha('Ano-modelo (pelo chassi)', co.anoModelo),
    linha('Planta', co.plantaDetalhe?.cidade
      ? (co.plantaDetalhe.uf
          ? `${co.plantaDetalhe.cidade} (${co.plantaDetalhe.uf})`
          : ((humanizarPaisFabricante(co.plantaDetalhe.pais, true) || 'Brasil') !== 'Brasil'
              ? `${co.plantaDetalhe.cidade}, ${humanizarPaisFabricante(co.plantaDetalhe.pais, true)}`
              : co.plantaDetalhe.cidade))
      : co.planta),
  ].filter(Boolean) as [string, string][]
})

// Balanceamento das colunas da ficha: em vez de distribuicao FIXA
// (Cadastral+Importacao | Tecnica+Origem), calcula qual coluna cada bloco
// deve ir pra MINIMIZAR a diferenca de altura entre as duas — o numero de
// blocos e de linhas varia por relatorio (nem todo veiculo tem
// Importacao/Origem do chassi; o numero de linhas de cada tabela varia por
// plano/veiculo), entao a distribuicao ideal muda caso a caso.
//
// Peso de cada bloco = numero de linhas da tabela + 1.5 (constante pro
// titulo/label da subsecao — as linhas tem altura uniforme, entao isso
// aproxima bem a altura real sem medir pixel nenhum). Com no maximo 4
// blocos (Cadastral/Tecnica sempre + Importacao/Origem as vezes), forca
// bruta nas 2^n particoes e escolhe a que minimiza |somaEsq - somaDir| e'
// trivial (no maximo 16 combinacoes).
//
// Determinismo: deriva SO dos arrays de linha ja computados (fichaCadastral
// etc), nada de medir DOM/ResizeObserver — mesmo resultado no SSR e no
// client, sem risco de mismatch de hidratacao.
interface BlocoFicha { key: string; titulo: string; linhas: [string, string][]; nota?: string | null }
const fichaColunas = computed(() => {
  const candidatos: BlocoFicha[] = [
    { key: 'cadastral', titulo: 'Cadastral', linhas: fichaCadastral.value },
    { key: 'tecnica', titulo: 'Técnica', linhas: fichaTecnica.value },
    { key: 'importacao', titulo: 'Importação', linhas: fichaImportacao.value },
    { key: 'chassiOrigem', titulo: 'Origem do chassi', linhas: fichaChassiOrigem.value, nota: dadosDeBloco(data.value?.chassiOrigem) },
  ]
  const blocos = candidatos.filter((b) => b.linhas.length > 0)
  const pesos = blocos.map((b) => b.linhas.length + 1.5)
  const n = blocos.length
  const totalCombinacoes = 1 << n // no maximo 16 (n<=4)

  let melhorMask = 0
  let melhorDiff = Infinity
  for (let mask = 0; mask < totalCombinacoes; mask++) {
    let esq = 0
    let dir = 0
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) esq += pesos[i]
      else dir += pesos[i]
    }
    const diff = Math.abs(esq - dir)
    // Desempate: cadastral (indice 0, quando presente) na esquerda —
    // mask testado em ordem crescente, entao o primeiro empate encontrado
    // com cadastral do lado esquerdo (bit 0 ligado) ja fica, sem precisar
    // de logica extra: so troca de melhor quando estritamente MELHOR.
    if (diff < melhorDiff || (diff === melhorDiff && (mask & 1) && !(melhorMask & 1))) {
      melhorDiff = diff
      melhorMask = mask
    }
  }

  const esquerda: BlocoFicha[] = []
  const direita: BlocoFicha[] = []
  blocos.forEach((b, i) => {
    // Ordem de leitura preservada: itera na ordem original (nao na ordem do
    // bit), entao cada coluna sai com os blocos na sequencia natural
    // (Cadastral antes de Tecnica antes de Importacao antes de Origem),
    // so filtrados pra qual coluna o bit mandou.
    if (melhorMask & (1 << i)) esquerda.push(b)
    else direita.push(b)
  })
  return { esquerda, direita }
})

// Upsell of the basic report (price A/B test, shared/ab-preco.ts). The plugin
// does not draw on this route: once the report data is here, the browser
// adopts the order's arm if it has none (otherwise it keeps its own), and the
// button shows the BROWSER's arm, which is what the checkout charges. With the
// test on, the number stays hidden until that resolves, in both arms.
const abPrecoLigadoRelatorio = abPrecoLigadoPorEnv(useRuntimeConfig().public.abPreco)
const bracoUpsell = ref<BracoPreco | null>(null)
const upsellResolvido = ref(!abPrecoLigadoRelatorio)
onMounted(() => {
  watch(() => data.value, (d) => {
    if (!d || upsellResolvido.value) return
    bracoUpsell.value = resolverBracoComPedido(d.abPreco ?? null)
    upsellResolvido.value = true
  }, { immediate: true })
})
const precoUpsellCompleta = computed(() => precoDoPlano('completa', bracoUpsell.value))
const linkUpsellCompleta = computed(() => `/?placa=${data.value?.placa}&plano=completa`)

// ---------- retomada do Pix ----------
const valorPedido = computed(() => data.value?.valorCentavos ?? PLANOS[plano.value as 'basica' | 'completa']?.valorCentavos ?? 0)
const copiado = ref(false)

// QR da retomada, gerado AQUI a partir do copia-e-cola: o QR do Pix e apenas
// o br_code codificado. A versao anterior pedia a imagem ao provedor via
// /transparents/check, que devolve so {id, status, expiresAt} — o QR desta
// tela nunca chegou a aparecer. Local nao tem latencia externa nem esse limite.
const qr = ref<string | null>(null)
async function buscarQr() {
  const codigo = data.value?.brCode
  if (!codigo) { qr.value = null; return }
  try {
    const { renderSVG } = await import('uqr')
    qr.value = 'data:image/svg+xml;utf8,' + encodeURIComponent(renderSVG(codigo, { border: 2 }))
  } catch { qr.value = null }
}

function copiar() {
  if (!data.value?.brCode) return
  navigator.clipboard?.writeText(data.value.brCode)
  copiado.value = true
  setTimeout(() => { copiado.value = false }, 2200)
}

function imprimir() {
  // Registra a abertura como PDF (fail-open, sem esperar).
  if (import.meta.client) $fetch('/api/premium/abertura', { method: 'POST', body: { token, o: 'pdf' } }).catch(() => {})
  if (import.meta.client) window.print()
}

// Precisa ser ref preenchida no onMounted, nao computed: no SSR nao existe
// `window`, e o computed ficava cacheado em '#'. O botao entao abria a propria
// pagina numa aba nova em vez do WhatsApp.
const compartilhar = ref('#')

// ---------- historico local + polling ----------
let poll: any = null

// Janela em que a abertura do relatorio ainda representa a compra que acabou
// de acontecer. Pedido sem data de entrega (ainda pagando) conta como recente:
// e exatamente o fluxo de quem esta na tela esperando o Pix cair.
const JANELA_CONVERSAO_MS = 6 * 60 * 60 * 1000
// order_created no pixel da OpenAI (dedupe com a CAPI pelo token). So com o
// pedido entregue; a funcao ignora app, teste e homolog e marca o token.
function conversaoOpenAI() {
  const d = data.value
  if (!d) return
  trackOrderCreatedOpenAI({ token, status: d.status, plano: d.plano, valorCentavos: d.valorCentavos, ambiente: d.ambiente, formaPagamento: d.formaPagamento })
}

function entregaRecente(): boolean {
  const entregue = data.value?.entregue_em
  if (!entregue) return true
  const t = new Date(entregue).getTime()
  if (!Number.isFinite(t)) return true
  return Date.now() - t < JANELA_CONVERSAO_MS
}

onMounted(() => {
  histSync()
  const msg = `Fiz a consulta veicular no PlacaCompleta, olha o relatório: ${window.location.href}`
  compartilhar.value = `https://wa.me/?text=${encodeURIComponent(msg)}`
  if (data.value?.status === 'aguardando_pagamento' && data.value?.brCode && !ehCartao.value) buscarQr()
  if (!data.value) return
  const existe = itens.value.some((x) => x.token === token)
  if (existe) histUpdate(token, data.value.status)
  else histAdd({ token, placa: data.value.placa, veiculo: g('descricaoMarcaModelo') || null, status: data.value.status })
  // Abriu o relatorio neste aparelho: sai do aviso "relatorio esperando".
  if (data.value.status === 'entregue') marcarAberto(token)
  // Na abertura, so conta conversao de relatorio RECEM entregue. O guard por
  // token vive no navegador, entao ele nao cobre a revisita em OUTRO aparelho
  // (paga no celular, abre o link do e-mail no computador semanas depois), e
  // cada abertura dessas virava um purchase novo pro GA4 e pro Ads. Uma
  // entrega tem minutos de vida, nao dias: fora dessa janela, a abertura e
  // leitura, nao compra. A transicao ao vivo (poll abaixo) segue reportando,
  // que e o caminho de quem acabou de pagar.
  // E so no aparelho de quem comprou (Cesar, 02/12/2026): mesmo dentro da
  // janela, a equipe conferindo as vendas e o outro aparelho do cliente
  // mandavam a compra de novo (~2,5 por venda no GA4). Quem ve o pedido ainda
  // sem pagamento (tela do Pix, link do e-mail de recuperacao) e quem vai pagar.
  if (data.value.status === 'aguardando_pagamento') marcarPedidoDoAparelho(token)
  if (compraContaNoRelatorio(data.value.status, entregaRecente(), pedidoDoAparelho(token))) {
    // Valor REAL do pedido (cupom incluido): com 0 (cupom 100%) nada dispara.
    trackConversionPaga(token, data.value.plano, data.value.valorCentavos ?? undefined, undefined, { emailSha256: data.value.emailSha256 })
  }
  if (entregaRecente() && pedidoDoAparelho(token)) conversaoOpenAI()
  if (data.value.status !== 'entregue') {
    // Polla o /status, que e leve e e quem detecta pagamento ate sem webhook.
    // A versao anterior chamava refresh() do relatorio INTEIRO a cada 4s: alem
    // do peso, o pending ligava e o template trocava a tela pelo "Carregando"
    // — era o flick periodico visto na tela do Pix.
    poll = setInterval(async () => {
      try {
        const r: any = await $fetch('/api/premium/status', { query: { token } })
        if (!r?.status || r.status === data.value?.status) return
        await atualizarRelatorio()          // o estado mudou de verdade: agora sim recarrega
        if (!ehCartao.value) await buscarQr()  // Pix: se veio br_code novo, o QR acompanha (cartao nunca tem QR)
        if (data.value) histUpdate(token, data.value.status)
        if (data.value?.status === 'entregue') marcarAberto(token)
        // conversao do Ads/GA4 (veio do outro lado do merge): dispara quando o
        // pagamento se confirma, so no aparelho de quem comprou; a funcao e
        // idempotente por token
        if (data.value && compraContaNoRelatorio(data.value.status, entregaRecente(), pedidoDoAparelho(token))) trackConversionPaga(token, data.value.plano, data.value.valorCentavos ?? undefined, undefined, { emailSha256: data.value.emailSha256 })
        if (pedidoDoAparelho(token)) conversaoOpenAI()
        if (data.value?.status === 'entregue') clearInterval(poll)
      } catch { /* rede oscilou; proxima volta tenta de novo */ }
    }, 5000)
  }
})
// Recall pendente sem detalhe ainda: a entrega deixou uma busca rodando em
// segundo plano e ela atualiza o snapshot quando termina. A tela acompanha por
// no maximo 4 minutos; passou disso, fica so o indicador, sem ficar batendo no
// servidor pra sempre.
let pollRecall: any = null
// Montadora (Nissan/Mitsubishi): a consulta roda logo depois da entrega (~2s). Se a tela abriu
// antes, acompanha por ate 1 minuto e para quando o bloco chega.
let pollNissan: any = null
onMounted(() => {
  if (!entregue.value || !marcaComConsultaMontadora.value || data.value?.recallMontadora) return
  const ate = Date.now() + 60 * 1000
  pollNissan = setInterval(async () => {
    if (Date.now() > ate || data.value?.recallMontadora) { clearInterval(pollNissan); return }
    await atualizarRelatorio()
  }, 5000)
})
onMounted(() => {
  if (!recallPendente.value || recallDetalhe.value) return
  const ate = Date.now() + 4 * 60 * 1000
  pollRecall = setInterval(async () => {
    if (Date.now() > ate || recallDetalhe.value) { clearInterval(pollRecall); return }
    await atualizarRelatorio()
  }, 15000)
})

// Multas sem detalhe ainda (relatorio ja aberto): a entrega deixou a busca do
// DETRAN rodando; a tela acompanha ate 12 min da entrega e o bloco entra sozinho
// quando o servidor grava ok/sem_debito/indisponivel. Tambem comeca quando a
// tela de espera (aguardandoDetran) termina sem o bloco.
let pollMultas: any = null
function acompanharMultas() {
  if (pollMultas || acompanhamentoEsgotado.value) return
  if (isBasica.value || (!multaIndicadorSP.value && !ehVeiculoSpTela.value) || multasDetalhe.value || multasIndisponivel.value || aguardandoDetran.value) return
  const ent = new Date(data.value?.entregue_em || '').getTime()
  const ate = Number.isFinite(ent) ? ent + LIMITE_ACOMPANHAR_MS : Date.now() + LIMITE_ACOMPANHAR_MS
  if (Date.now() > ate) { acompanhamentoEsgotado.value = true; return }
  pollMultas = setInterval(async () => {
    if (multasDetalhe.value || multasIndisponivel.value) { clearInterval(pollMultas); pollMultas = null; return }
    if (Date.now() > ate) { clearInterval(pollMultas); pollMultas = null; acompanhamentoEsgotado.value = true; return }
    await atualizarRelatorio()
  }, 10000)
}
onMounted(() => {
  acompanharMultas()
  watch(aguardandoDetran, (esperando) => { if (!esperando) acompanharMultas() })
})

onUnmounted(() => {
  if (poll) clearInterval(poll)
  if (pollRecall) clearInterval(pollRecall)
  if (pollNissan) clearInterval(pollNissan)
  if (pollMultas) clearInterval(pollMultas)
  pararEsperaDetran()
})
</script>

<template>
  <div class="rel">
    <!-- Mesmo cabecalho do site: o rodape ja vem do app.vue em toda pagina, e
         o relatorio nao tinha motivo pra ser a unica tela sem cabecalho. -->
    <div class="rel__navband">
      <!-- Sem :mostrar-busca: quem decide se o campo de placa existe e o
           proprio header, pela rota. A pagina nao precisa saber disso. -->
      <HomeHeader
        logo-variant="default"
      />
    </div>


    <div class="rel__wrap" :class="{ 'rel__wrap--laudo': mostrandoLaudo }">
      <span v-if="!entregue" class="rel__tipo-fora">{{ isBasica ? PLANOS.basica.nome : PLANOS.completa.nome }}</span>

      <!-- pending && !data: o "Carregando" e so da PRIMEIRA carga. Em refresh
           de fundo os dados antigos ficam na tela ate os novos chegarem. -->
      <div v-if="pending && !data" class="rel__card rel__card--centro">
        <p class="rel__hint">Carregando…</p>
      </div>

      <div v-else-if="error || !data" class="rel__card rel__card--centro">
        <h1 class="rel__h">Relatório não encontrado</h1>
        <p class="rel__hint">O link pode ter expirado ou está incompleto.</p>
        <NuxtLink to="/" class="rel__btn rel__btn--primario">Fazer uma consulta</NuxtLink>
      </div>

      <template v-else>
        <!-- ============ 1. RETOMADA DO PIX ============ -->
        <!-- A pessoa iniciou o pagamento e voltou depois. Cai direto no Pix,
             sem passar por confirmacao de veiculo nem por formulario: ela ja
             fez tudo isso antes. -->
        <div v-if="data.status === 'aguardando_pagamento' && data.brCode && !ehCartao" class="rel__card rel__card--centro">
          <span class="rel__kick">Pagamento pendente</span>
          <h1 class="rel__h">Conclua para liberar o relatório</h1>

          <div class="rel__resumo">
            <span class="rel__resumo-linha">
              <span>Relatório</span><strong>{{ isBasica ? PLANOS.basica.nome : PLANOS.completa.nome }}</strong>
            </span>
            <span class="rel__resumo-linha rel__resumo-linha--total">
              <span>Total</span><strong>{{ precoBRL(valorPedido) }}</strong>
            </span>
          </div>

          <div class="rel__placa-box">
            <span>Consultando a placa</span>
            <strong>{{ data.placa }}</strong>
          </div>

          <img v-if="qr" :src="qr" alt="QR Code do Pix" class="rel__qr">

          <button type="button" class="rel__btn rel__btn--primario" @click="copiar">
            {{ copiado ? 'Código copiado ✓' : 'Copiar código Pix (copia e cola)' }}
          </button>
          <p class="rel__brcode">{{ data.brCode }}</p>
          <p class="rel__hint">O relatório libera sozinho em até 5 minutos depois do pagamento.</p>
        </div>

        <!-- ============ 1b. CONFIRMANDO O CARTAO ============ -->
        <!-- Pedido de cartao que voltou do Stripe e ainda aguarda a confirmacao
             do pagamento (o polling do /status consulta a sessao Stripe). NUNCA
             mostra QR de Pix: o cartao nao se paga por Pix. -->
        <div v-else-if="data.status === 'aguardando_pagamento' && ehCartao" class="rel__card rel__card--centro">
          <h1 class="rel__h">Confirmando o pagamento do cartão…</h1>
          <div class="rel__barra"><div class="rel__barra-fill" /></div>
          <p class="rel__hint">Assim que o pagamento for aprovado, seu relatório abre aqui. Isso leva alguns instantes.</p>
        </div>

        <!-- ============ 2. ESTADOS DE TRANSICAO E FALHA ============ -->
        <div v-else-if="!entregue || aguardandoDetran" class="rel__card rel__card--centro">
          <!-- Relatorio pronto, esperando o DETRAN (veiculo com multa). -->
          <template v-if="entregue && aguardandoDetran && fontesRel">
            <h1 class="rel__h">Pagamento confirmado ✓</h1>
            <div class="rel__barra"><div class="rel__barra-fill" /></div>
            <ul class="rel__espera">
              <li class="rel__espera-ok">Consulta da placa concluída ✓</li>
              <li v-for="f in fontesRel" :key="f.fonte" :class="f.estado === 'consultando' ? 'rel__espera-ativa' : f.estado === 'ok' ? 'rel__espera-ok' : 'rel__espera-depois'">
                {{ linhaEsperaFonte(f) }}
              </li>
            </ul>
            <p class="rel__hint">Estamos juntando tudo para entregar o relatório completo de uma vez, o que pode levar alguns minutos. Se alguma fonte demorar mais, o relatório abre com o que já chegou. Se o restante chegar, ele entra sozinho e avisamos por e-mail.</p>
          </template>
          <template v-else-if="entregue && aguardandoDetran">
            <h1 class="rel__h">Pagamento confirmado ✓</h1>
            <div class="rel__barra"><div class="rel__barra-fill" /></div>
            <ul class="rel__espera">
              <li class="rel__espera-ok">Consulta da placa concluída ✓</li>
              <li class="rel__espera-ativa">Consultando multas no DETRAN-{{ ufDetranTela }}…</li>
            </ul>
            <p class="rel__hint">O registro nacional aponta multa neste veículo. Estamos buscando o detalhe no órgão de trânsito do estado, o que pode levar alguns minutos. Se demorar, o relatório abre e as multas entram sozinhas quando chegarem.</p>
          </template>
          <template v-else-if="['pago', 'consultando'].includes(data.status)">
            <h1 class="rel__h">Pagamento confirmado ✓</h1>
            <div class="rel__barra"><div class="rel__barra-fill" /></div>
            <p class="rel__hint">Estamos montando seu relatório. Isso leva alguns instantes.</p>
          </template>
          <template v-else-if="data.expirado || data.status === 'expirado'">
            <h1 class="rel__h">Este Pix expirou</h1>
            <p class="rel__hint">
              Nada foi cobrado. Seus dados continuam salvos, é só gerar um novo código
              para a placa {{ data.placa }}.
            </p>
            <button type="button" class="rel__btn rel__btn--primario" :disabled="renovando" @click="renovarPix">
              {{ renovando ? 'Gerando…' : 'Gerar novo Pix' }}
            </button>
            <!-- O botao continua existindo: e o caminho quando a renovacao
                 automatica falha, e o que a pessoa ve enquanto ela acontece. -->
            <p v-if="erroRenovar" class="rel__hint rel__hint--erro">{{ erroRenovar }}</p>
          </template>
          <template v-else-if="data.status === 'reembolsado'">
            <h1 class="rel__h">Não foi possível concluir</h1>
            <!-- Veiculo que o registro nacional nao devolveu: "nao encontramos
                 este veiculo" assustava o cliente (Cesar, 17/out, caso GGF4G18).
                 A tela fala de erro nosso ao gerar o relatorio e do estorno. -->
            <p v-if="data.motivoFalha === 'veiculo_nao_encontrado'" class="rel__hint">
              Houve um erro nos nossos servidores e não conseguimos gerar o relatório da placa {{ data.placa }}.
              O valor foi devolvido {{ ehCartao ? 'no seu cartão (aparece na fatura em até 10 dias úteis)' : 'no seu Pix' }} e nada ficou cobrado. Pedimos desculpas.
              Se precisar de ajuda, escreva para contato@placacompleta.com.br.
            </p>
            <p v-else class="rel__hint">
              Este pedido foi encerrado e o valor devolvido {{ ehCartao ? 'no seu cartão' : 'no seu Pix' }}. Nada ficou
              cobrado. Se ainda quiser o relatório da placa {{ data.placa }}, é só
              começar um pedido novo.
            </p>
            <!-- Estorno e terminal: reabrir o Pix AQUI cobraria de novo um pedido
                 ja devolvido. O caminho certo e um pedido novo, com a placa e o
                 plano ja preenchidos. -->
            <NuxtLink
              class="rel__btn rel__btn--primario"
              :to="`/?placa=${data.placa}&plano=${isBasica ? 'basica' : 'completa'}`"
            >
              Refazer a consulta desta placa
            </NuxtLink>
            <NuxtLink to="/" class="rel__btn">Voltar ao início</NuxtLink>
          </template>
          <template v-else>
            <h1 class="rel__h">Aguardando confirmação</h1>
            <p class="rel__hint">Se você já pagou, o relatório libera sozinho. Pode deixar esta aba aberta.</p>
          </template>
        </div>

        <!-- ============ 3. O RELATORIO ============ -->
        <template v-else>
          <!-- Faixa de entrega por e-mail. So aparece pra quem comprou sem
               informar e-mail (o campo do Pix e opcional desde que ele saiu da
               frente da cobranca). Sem isto, quem fechava o modal do Pix nao
               tinha onde informar depois, e a entrega virava caso de suporte:
               aconteceu de verdade com o pedido da KCD1J29.
               O link continua sendo o acesso, e a frase diz isso: o e-mail e
               conveniencia, nao condicao. -->
          <div v-if="mostrarFaixaEmail" class="rel__email">
            <template v-if="emailEnviadoPara">
              <p class="rel__email-ok">Enviado para {{ emailEnviadoPara }}. O link desta página continua valendo.</p>
            </template>
            <template v-else>
              <div class="rel__email-txt">
                <strong>Quer receber este relatório por e-mail?</strong>
                <span>O link é seu acesso permanente.</span>
              </div>
              <form class="rel__email-form" @submit.prevent="enviarPorEmail">
                <label class="rel__sr" for="rel-email">Seu e-mail</label>
                <input
                  id="rel-email"
                  v-model="emailEntrega"
                  type="email"
                  inputmode="email"
                  autocomplete="email"
                  class="rel__email-input"
                  placeholder="seu@email.com"
                >
                <button type="submit" class="rel__btn rel__btn--mini" :disabled="enviandoEmail">
                  {{ enviandoEmail ? 'Enviando...' : 'Enviar' }}
                </button>
              </form>
              <p v-if="erroEmail" class="rel__hint rel__hint--erro">{{ erroEmail }}</p>
            </template>
          </div>
          <!-- Cabecalho de documento: identidade, numero e emissao. E o que
               faz laudo parecer laudo — estrutura, nao enfeite. -->
          <header class="rel__doc">
            <PlacaCompletaLogo variant="default" crop class="rel__doc-logo" />
            <div class="rel__doc-meta">
              <span class="rel__doc-titulo">Relatório de Consulta Veicular</span>
              <span class="rel__doc-linha">{{ isBasica ? PLANOS.basica.nome : PLANOS.completa.nome }} · Documento {{ numeroDoc }}</span>
              <span v-if="emissaoFmt" class="rel__doc-linha">Emitido em {{ emissaoFmt }}</span>
              <span class="rel__doc-linha rel__doc-placa">Placa {{ data.placa }}</span>
            </div>
          </header>
          <p class="rel__doc-validade">
            Este documento retrata a situação do veículo na data e hora de emissão.
          </p>
          <!-- Correcao feita depois da entrega: quem volta ao link (ou imprime)
               ve o que mudou e quando. Sai tambem no papel. -->
          <div v-if="atualizacoes.length" class="rel__atualizacao" role="note">
            <p v-for="(a, i) in atualizacoes" :key="i">
              <strong>Atualizado em {{ a.data }}.</strong> {{ a.texto }}
            </p>
          </div>

          <div class="rel__acoes">
            <button type="button" class="rel__btn rel__btn--mini" @click="imprimir">Imprimir</button>
            <a :href="compartilhar" target="_blank" rel="noopener" class="rel__btn rel__btn--mini">
              Compartilhar
            </a>
          </div>

          <!-- resumo + parecer -->
          <section class="rel__card">
            <h2 class="rel__h2">{{ numSecao.veh }}. Identificação do veículo</h2>
            <div class="rel__veh">
              <MarcaLogo :marca="g('descricaoMarcaModelo')" :logo-url="data?.logoMarca" />
              <span class="rel__veh-txt">
                <strong>{{ g('descricaoMarcaModelo') || 'Veículo consultado' }}</strong>
                <span>
                  {{ [has('anoFabricacao') ? `${g('anoFabricacao')}/${g('anoModelo')}` : null,
                      humanizar(g('descricaoCor')), humanizar(g('descricaoTipoVeiculo')),
                      g('municipio') && g('ufJurisdicao') ? `${humanizar(g('municipio'))}/${g('ufJurisdicao')}` : g('ufJurisdicao')]
                      .filter(Boolean).join(' · ') }}
                </span>
              </span>
              <PlacaMercosul :placa="data.placa" mini :width="190" class="rel__placa-tag" />
            </div>

            <span v-if="veredito" class="rel__parecer-rotulo">Parecer</span>
            <div v-if="veredito" class="rel__veredito" :class="`rel__veredito--${veredito.tom}`">
              <svg v-if="veredito.tom === 'alerta'" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M10 2.5 18.5 17.5H1.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
                <path d="M10 8v3.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                <circle cx="10" cy="14.6" r="1" fill="currentColor" />
              </svg>
              <svg v-else viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="10" cy="10" r="9" fill="none" stroke="currentColor" stroke-width="1.6" />
                <path d="M6 10.2l2.6 2.6L14 7.4" fill="none" stroke="currentColor" stroke-width="2"
                      stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span>
                <strong>{{ veredito.titulo }}</strong>
                {{ veredito.texto }}
              </span>
            </div>
          </section>

          <!-- indicadores (so na completa; a basica nem recebe os campos) -->
          <section v-if="indicadores.length" class="rel__card">
            <h2 class="rel__h2">{{ numSecao.ind }}. Indicadores verificados</h2>
            <div class="rel__inds">
              <div
                v-for="i in indicadores"
                :key="i.k"
                class="rel__ind"
                :class="i.alerta ? 'rel__ind--bad' : (i.ligado && i.neutro ? 'rel__ind--neutro' : (i.ligado && i.risco ? 'rel__ind--atencao' : 'rel__ind--ok'))"
              >
                <span class="rel__ind-lab">
                  {{ rotuloPartes(i.label).inicio }}<span class="rel__ind-glue">{{ rotuloPartes(i.label).fim }}<button type="button" class="rel__info" :data-dica="i.dica" :aria-label="i.dica">
                    <!-- Feather "info": mesmo vocabulario de traco dos outros icones do site -->
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="16" x2="12" y2="12" />
                      <line x1="12" y1="8" x2="12.01" y2="8" />
                    </svg>
                  </button></span>
                </span>
                <span class="rel__ind-val">{{ i.ligado ? i.sim : i.nao }}</span>
              </div>
            </div>
            <p v-if="temIndicadorLeilao" class="rel__ind-nota">
              Nem todo leilão é registrado pelos leiloeiros. A ausência de registro não garante que o veículo nunca passou por leilão.
            </p>
          </section>

          <!-- restricoes: na completa a secao existe sempre. Laudo lista a
               secao e diz "nada consta"; omitir deixaria duvida se foi checado. -->
          <!-- Linha do tempo unica do veiculo (Relatorio 2.0, item 2). -->
          <section v-if="numSecao.tempo" class="rel__card">
            <h2 class="rel__h2">{{ numSecao.tempo }}. Linha do tempo do veículo</h2>
            <p class="rel__tempo-sub">O que consta sobre este veículo, do mais antigo ao mais recente.</p>
            <ol class="rel__tempo">
              <li v-for="(e, idx) in linhaDoTempo" :key="'t' + idx" class="rel__tempo-item" :class="'rel__tempo-item--' + e.tom">
                <span class="rel__tempo-quando">{{ e.quando }}</span>
                <span class="rel__tempo-ponto" aria-hidden="true" />
                <div class="rel__tempo-txt">
                  <b>{{ e.titulo }}</b>
                  <small v-if="e.detalhe">{{ e.detalhe }}</small>
                  <small v-if="e.secao && numSecao[e.secao] && !(isBasica && e.tipo === 'recall')" class="rel__tempo-ver">ver seção {{ numSecao[e.secao] }}</small>
                </div>
              </li>
            </ol>
            <p v-if="fraseHodometro" :class="fraseHodometro.tipo === 'alerta' ? 'rel__multas-kmalerta' : 'rel__multas-kmok'">{{ fraseHodometro.texto }}</p>
          </section>

          <section v-if="numSecao.restr" class="rel__card">
            <h2 class="rel__h2">{{ numSecao.restr }}. {{ isBasica ? `Situação no DETRAN${ufDetranTela ? '-' + ufDetranTela : ''}` : 'Restrições' }}</h2>
            <!-- Basica: a secao existe so para o cartao de multas (pedido com o bloco do DETRAN); restricoes, anotacoes e recall seguem so na Completa. -->
            <template v-if="!isBasica">
            <template v-if="restricoes.length">
              <div v-for="(r, idx) in restricoes" :key="idx" class="rel__restr">
                <div class="rel__restr-topo">
                  <span class="rel__tag" :class="{ 'rel__tag--info': r.info }">{{ r.info ? 'Informação' : 'Restrição' }}</span>
                  <strong>{{ r.rotulo }}</strong>
                </div>
                <span v-if="!r.info && !r.renave && !r.renajud && efeitoTexto({ texto: r.rotulo })" class="rel__efeito">{{ efeitoTexto({ texto: r.rotulo }) }}</span>
                <div v-if="r.renave" class="rel__renave">
                  <strong class="rel__renave-tit">{{ RENAVE_EXPLICACAO.titulo }}</strong>
                  <p>{{ RENAVE_EXPLICACAO.texto }} <strong>{{ RENAVE_EXPLICACAO.destaque }}</strong></p>
                  <p class="rel__renave-conf">{{ RENAVE_EXPLICACAO.conferirTitulo }}</p>
                  <ul>
                    <li v-for="(c, ci) in RENAVE_EXPLICACAO.conferir" :key="ci">{{ c }}</li>
                  </ul>
                </div>
                <div v-else-if="r.renajud" class="rel__renave">
                  <strong class="rel__renave-tit">{{ RENAJUD_EXPLICACAO.titulo }}</strong>
                  <p>{{ RENAJUD_EXPLICACAO.texto }}<template v-if="!renajudItens.length"> {{ RENAJUD_EXPLICACAO.semDetalhe }}</template></p>
                  <p class="rel__renave-conf">{{ RENAJUD_EXPLICACAO.tiposTitulo }}</p>
                  <ul>
                    <li v-for="t in RENAJUD_EXPLICACAO.tipos" :key="t.nome"><strong>{{ t.nome }}:</strong> {{ t.efeito }}</li>
                  </ul>
                  <template v-if="renajudItens.length">
                    <p class="rel__renave-conf">Detalhe no DETRAN-{{ data?.renajudDetalhe?.uf }}:</p>
                    <ul>
                      <li v-for="(it, ii) in renajudItens" :key="'rj' + ii">
                        <strong v-if="it.tipo">{{ it.tipo }}</strong><template v-if="it.tipo && (it.tribunal || it.orgao)">. </template>
                        <template v-if="it.tribunal">{{ it.tribunal }}</template><template v-if="it.tribunal && it.orgao"> · </template><template v-if="it.orgao">{{ it.orgao }}</template><template v-if="it.data">, registrada em {{ it.data }}</template>.
                        <span v-if="efeitoTexto({ tipo: it.tipo, texto: 'RENAJUD' })" class="rel__efeito">{{ efeitoTexto({ tipo: it.tipo, texto: 'RENAJUD' }) }}</span>
                      </li>
                    </ul>
                  </template>
                  <p><strong>{{ RENAJUD_EXPLICACAO.destaque }}</strong></p>
                  <p class="rel__renave-conf">{{ RENAJUD_EXPLICACAO.conferirTitulo }}</p>
                  <ul>
                    <li v-for="(c, ci) in RENAJUD_EXPLICACAO.conferir" :key="ci">{{ c }}</li>
                  </ul>
                </div>
                <p v-else class="rel__restr-explica">{{ r.explica }}</p>
              </div>
            </template>
            <!-- Cesar 28/out/2026: com multa ou debito em aberto, a secao nao diz
                 "Nada consta"; aponta para o card de multas e debitos logo abaixo. -->
            <p v-else-if="temDebitosAbertos" class="rel__nada">Sem restrições registradas. As multas e os débitos em aberto estão logo abaixo.</p>
            <p v-else class="rel__nada">Nada consta na data de emissão.</p>

            <!-- Anotacoes no cadastro (21/out/2026): alteracao de caracteristica
                 registrada e regularizada. Bloco neutro, nao e restricao. -->
            <div v-if="anotacoes.length" class="rel__anot">
              <p class="rel__anot-tit">{{ TITULO_ANOTACOES }}</p>
              <div v-for="(a, ai) in anotacoes" :key="'an' + ai" class="rel__restr rel__restr--anot">
                <div class="rel__restr-topo">
                  <span class="rel__tag rel__tag--anot">Anotação</span>
                  <strong>{{ a.titulo }}</strong>
                </div>
                <p class="rel__restr-explica">{{ a.texto }}</p>
              </div>
            </div>

            </template>

            <!-- Débitos/multas e recall vivem AQUI, no contexto de Restrições
                 (sao pendencias do veiculo), em vez de soltos apos a
                 Identificacao. Cada um e um subcard com sua propria moldura. -->

            <!-- Multas e débitos no órgão de trânsito do estado (SP): o
                 indicador de multa acende, e aqui vem o VALOR e o detalhe. -->
            <div v-if="(multaIndicadorSP || ehVeiculoSpTela || multasDetalhe) && !multasFalhaSilenciosa && (!isBasica || multasDetalhe)" class="rel__multas">
              <!-- Card no molde do recall (opcao 3 do Cesar, 26/out/2026):
                   cabecalho com icone, corpo branco por fonte, rodape de orientacao. -->
              <div class="rel__multas-top">
                <div class="rel__multas-ic" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8" /><path d="M8 12h8" /><path d="M8 16h5" /></svg>
                </div>
                <div>
                  <p class="rel__multas-tit">Multas e débitos</p>
                  <p v-if="procDebitos" class="rel__multas-proc">{{ procDebitos }}</p>
                </div>
              </div>
              <div class="rel__multas-corpo">
              <template v-if="multasDetalhe">
                <!-- Ordem (feedback do Cesar, 14/out): procedencia, caixa,
                     infracoes, IPVA, restricoes. A caixa ja diz o total, o que
                     trava (inclusive roubo/furto) e o licenciamento vencido. -->
                <DetranQuitar v-if="resumoDetran" :resumo="resumoDetran" />
                <!-- Plano B do SP (SEFAZ + DER, 11/nov/2026): de onde veio e o que nao foi consultado. -->
                <p v-if="ehPlanoBSefazDer(multasDetalhe as any)" class="rel__multas-nota">{{ NOTA_PLANO_B_SP }}</p>
                <!-- 612 da fonte = nada consta (nao e falha): mostra a frase dela (21/out/2026). -->
                <p v-if="multasDetalhe.mensagem_fonte" class="rel__multas-nota">Fonte informou: {{ multasDetalhe.mensagem_fonte }}</p>

                <!-- Infracoes: em aberto, em recurso e autuacoes em andamento. -->
                <p v-if="textoRenainfFora" class="rel__multas-nota">{{ textoRenainfFora }}</p>
                <!-- AL: o /infracoes falhou e o total veio do /veiculo, sem o detalhe de cada multa. -->
                <p v-if="multasDetalhe.multas_sem_detalhe && multasDetalhe.multas_total_centavos > 0" class="rel__multas-nota">
                  O DETRAN{{ ufDetranTela ? '-' + ufDetranTela : '' }} informou o total das multas em aberto, sem o detalhe de cada infração nesta consulta.
                </p>
                <template v-if="multasDetalhe.multas_itens && multasDetalhe.multas_itens.length">
                  <p class="rel__multas-sub">Multas em aberto</p>
                  <p v-if="multasDetalhe.multas_atualizado_centavos" class="rel__multas-item-meta">
                    Valores originais de cada multa. Com juros e correção, o DETRAN cobra {{ reais(multasDetalhe.multas_atualizado_centavos) }} no total.
                  </p>
                  <ul class="rel__multas-itens">
                    <li v-for="(mt, idx) in multasDetalhe.multas_itens" :key="'mi' + idx" class="rel__multas-item">
                      <div class="rel__multas-item-top">
                        <span>{{ mt.descricao || 'Infração de trânsito' }}</span>
                        <b v-if="Number(mt.valor) > 0">{{ reais(Math.round(Number(mt.valor) * 100)) }}</b>
                        <b v-else class="rel__multas-sem-valor">autuação em andamento, valor a definir</b>
                      </div>
                      <p class="rel__multas-item-meta">
                        <span v-if="mt.dataInfracao">{{ mt.dataInfracao }}<span v-if="mt.horaInfracao && !String(mt.horaInfracao).startsWith('00:00')"> às {{ String(mt.horaInfracao).slice(0, 5) }}</span></span>
                        <span v-if="mt.local"> · {{ mt.local }}<span v-if="mt.municipio">, {{ mt.municipio }}</span></span>
                        <span v-if="mt.orgao"> · {{ mt.orgao }}</span>
                        <span v-if="mt.auto"> · auto {{ mt.auto }}</span>
                        <span v-if="mt.dataVencimento"> · vencimento {{ mt.dataVencimento }}</span>
                      </p>
                    </li>
                  </ul>
                </template>
                <!-- Em recurso (nao somam no total). -->
                <template v-if="multasDetalhe.multas_em_recurso && multasDetalhe.multas_em_recurso.length">
                  <p class="rel__multas-sub">Multas em recurso</p>
                  <ul class="rel__multas-itens">
                    <li v-for="(mt, idx) in multasDetalhe.multas_em_recurso" :key="'mr' + idx" class="rel__multas-item">
                      <div class="rel__multas-item-top">
                        <span>{{ mt.descricao || 'Infração de trânsito' }}</span>
                        <b>{{ reais(Math.round((mt.valor || 0) * 100)) }}</b>
                      </div>
                      <p class="rel__multas-item-meta">
                        <span v-if="mt.dataInfracao">{{ mt.dataInfracao }}</span>
                        <span v-if="mt.local"> · {{ mt.local }}</span>
                        <span v-if="mt.orgao"> · {{ mt.orgao }}</span>
                        <span v-if="mt.auto"> · auto {{ mt.auto }}</span>
                        <span> · em recurso</span>
                      </p>
                    </li>
                  </ul>
                </template>
                <!-- Autuacoes em andamento: com o detalhe de cada uma quando o DETRAN manda (19/out/2026). -->
                <template v-if="autuacoesItens.length">
                  <p class="rel__multas-sub">{{ autuacoesItens.length === 1 ? 'Autuação em andamento' : 'Autuações em andamento' }}</p>
                  <p class="rel__multas-item-meta">
                    Ainda não {{ autuacoesItens.length === 1 ? 'é multa' : 'são multas' }}: {{ ehPlanoBSefazDer(multasDetalhe as any) ? 'o órgão autuador' : 'o DETRAN' }} registrou a infração, mas a cobrança só acontece se a penalidade for aplicada.
                  </p>
                  <ul class="rel__multas-itens">
                    <li v-for="(au, idx) in autuacoesItens" :key="'au' + idx" class="rel__multas-item">
                      <div class="rel__multas-item-top">
                        <span>{{ au.descricao || 'Infração de trânsito' }}</span>
                        <b class="rel__multas-sem-valor rel__autuacao-tag">em andamento</b>
                      </div>
                      <p class="rel__multas-item-meta">
                        <span v-if="au.data">{{ au.data }}<span v-if="au.hora && !String(au.hora).startsWith('00:00')"> às {{ String(au.hora).slice(0, 5) }}</span></span>
                        <span v-if="au.local || au.municipio">{{ au.data ? ' · ' : '' }}{{ [au.local, au.municipio].filter(Boolean).join(', ') }}</span>
                        <span v-if="au.orgao"> · {{ au.orgao }}</span>
                        <span v-if="au.ait"> · auto {{ au.ait }}</span>
                        <span v-if="au.situacao"> · {{ au.situacao.toLowerCase() }}</span>
                        <span v-if="au.prazo_defesa"> · {{ prazoPassou(au.prazo_defesa) ? 'prazo de defesa encerrado em' : 'prazo de defesa até' }} {{ au.prazo_defesa }}</span>
                      </p>
                    </li>
                  </ul>
                  <p v-if="multasDetalhe.autuacoes_em_andamento > autuacoesItens.length" class="rel__multas-nota">
                    E mais {{ multasDetalhe.autuacoes_em_andamento - autuacoesItens.length }} sem detalhe nesta consulta.
                  </p>
                </template>
                <p v-else-if="multasDetalhe.autuacoes_em_andamento" class="rel__multas-nota">
                  {{ multasDetalhe.autuacoes_em_andamento }}
                  {{ multasDetalhe.autuacoes_em_andamento === 1 ? 'autuação em andamento' : 'autuações em andamento' }}
                  no DETRAN (ainda sem multa).
                </p>

                <!-- IPVA em aberto, um item por exercicio. Total so com 2+ itens. -->
                <template v-if="ipvaLista.itens.length">
                  <p class="rel__multas-sub">IPVA em aberto</p>
                  <ul class="rel__multas-itens">
                    <li v-for="(ip, idx) in ipvaLista.itens" :key="'ip' + idx" class="rel__multas-item">
                      <div class="rel__multas-item-top">
                        <span>IPVA {{ ip.ano || '' }}</span>
                        <b>{{ reais(ip.valor_centavos) }}</b>
                      </div>
                      <p class="rel__multas-item-meta">
                        <span v-if="ip.vencimento">vencimento {{ ip.vencimento }}</span>
                        <span v-if="ip.sefaz">{{ ip.vencimento ? ' · ' : '' }}em aberto na SEFAZ</span>
                      </p>
                    </li>
                  </ul>
                  <div v-if="ipvaLista.itens.length >= 2" class="rel__multas-r rel__multas-ipvatotal">
                    <span>Total do IPVA em aberto</span>
                    <b>{{ reais(ipvaLista.total) }}</b>
                  </div>
                  <p v-if="ipvaLista.temSefaz" class="rel__multas-nota">Valores da SEFAZ são o valor original, sem juros e multa.</p>
                </template>

                <!-- Restrições do DETRAN: só as reais (classificadas); o que só
                     nega vira uma linha; dúvida sem veredito é informação neutra. -->
                <template v-if="restrDetran.reais.length">
                  <p class="rel__multas-sub">Restrições no DETRAN</p>
                  <ul class="rel__multas-restr">
                    <li v-for="(rs, idx) in restrDetran.reais" :key="'rs' + idx">
                      <b>{{ rotuloRestricao(rs.tipo) }}:</b> {{ rs.texto }}
                      <span v-if="efeitoTexto(rs)" class="rel__efeito">{{ efeitoTexto(rs) }}</span>
                    </li>
                  </ul>
                </template>
                <p v-else-if="restrDetran.semRestricao" class="rel__multas-kmok">DETRAN{{ ufDetranTela ? '-' + ufDetranTela : '' }}: sem impedimentos ou restrições.</p>
                <!-- Baixa (quitacao) do gravame: nao e restricao; verde/neutro (21/out/2026). -->
                <ul v-if="baixaGravame" class="rel__multas-restr rel__multas-restr--baixa">
                  <li v-for="(bx, bi) in restrDetran.baixas" :key="'bx' + bi">
                    <b>{{ ROTULO_GRAVAME_BAIXADO }}:</b> {{ bx.texto }}
                    <span class="rel__baixa-txt">{{ textoBaixaGravame(bx.data) }}</span>
                    <span v-if="alienacaoAtiva" class="rel__baixa-diverg">{{ textoDivergenciaBaixa(bx.data) }}</span>
                  </li>
                </ul>
                <template v-if="restrDetran.informativas.length">
                  <p class="rel__multas-sub">Informação do DETRAN</p>
                  <ul class="rel__multas-restr rel__multas-restr--info">
                    <li v-for="(rs, idx) in restrDetran.informativas" :key="'ri' + idx">{{ rs.texto || rotuloRestricao(rs.tipo) }}</li>
                  </ul>
                  <p class="rel__multas-nota">Texto como veio do DETRAN, sem indicação clara de restrição. Se tiver dúvida, confira no site do DETRAN.</p>
                </template>
              </template>
              <div v-else-if="multasProtegido" class="rel__multas-fonte">
                <div class="rel__multas-r">
                  <strong>DETRAN{{ ufMultasProtegido ? '-' + ufMultasProtegido : '' }}</strong>
                  <b class="rel__multas-st-bloq">{{ PROTEGIDO_STATUS }}</b>
                </div>
                <p class="rel__multas-nota">{{ PROTEGIDO_EXPLICA }}</p>
              </div>
              <p v-else-if="fonteDetran && fonteDetran.estado === 'chegando'" class="rel__multas-nota rel__multas-nota--consultando">Ainda chegando do DETRAN{{ ufDetranTela ? '-' + ufDetranTela : '' }}. Se chegar, o resultado entra aqui sozinho e avisamos por e-mail.</p>
              <p v-else-if="multasIndisponivel || multasSemRespostaAntigo" class="rel__multas-nota">A consulta de débitos e multas no DETRAN do estado não está disponível no momento. Confira direto no site do DETRAN.</p>
              <p v-else-if="multasSemResposta && acompanhamentoEsgotado" class="rel__multas-nota">O DETRAN{{ ufDetranTela ? '-' + ufDetranTela : '' }} ainda não respondeu. Recarregue esta página em alguns minutos para ver o resultado.</p>
              <p v-else-if="multasSemResposta" class="rel__multas-nota rel__multas-nota--consultando">Consultando o DETRAN{{ ufDetranTela ? '-' + ufDetranTela : '' }}, pode levar alguns minutos. O resultado aparece aqui sozinho.</p>
              <p v-else class="rel__multas-nota">Consultando débitos, multas e histórico no DETRAN. Aparece aqui em instantes.</p>
              <!-- Sem bloco estadual: status pela base nacional. -->
              <div v-if="!multasDetalhe && (multasProtegido || multasIndisponivel || multasSemRespostaAntigo) && statusNacional.length" class="rel__multas-bd">
                <div v-for="(r, idx) in statusNacional" :key="'n' + idx" class="rel__multas-r">
                  <span>{{ r.rotulo }}</span>
                  <b :class="{ 'rel__multas-ok': r.emDia, 'rel__multas-st-alerta': r.alerta }">{{ r.valor }}</b>
                </div>
              </div>
              </div>
              <p v-if="multasProtegido && !multasDetalhe" class="rel__multas-foot">{{ PROTEGIDO_ORIENTA }}</p>
            </div>

            <!-- Quilometragem: virou parte da linha do tempo (secao propria). -->

            <template v-if="!isBasica">

            <!-- Recall pendente: a primeira pergunta de quem ve o cartao
                 vermelho e "recall de que?". -->
            <!-- Recall da MONTADORA por chassi (Nissan/Mitsubishi): abertas e realizadas. -->
            <div v-if="recallMontadora" class="rel__recall" :class="{ 'rel__recall--ok': !campanhasAbertas.length }">
              <div class="rel__recall-top">
                <div class="rel__recall-ic">{{ campanhasAbertas.length ? '!' : '✓' }}</div>
                <div>
                  <p class="rel__recall-tit">{{ campanhasAbertas.length ? 'Recall em aberto neste veículo' : 'Recalls deste veículo já realizados' }}</p>
                  <p class="rel__recall-sub">
                    Consulta oficial da {{ nomeMontadora }} pelo chassi ·
                    <template v-if="campanhasAbertas.length">{{ campanhasAbertas.length === 1 ? '1 campanha em aberto' : `${campanhasAbertas.length} campanhas em aberto` }}</template>
                    <template v-else>{{ campanhasRealizadas.length === 1 ? '1 campanha' : `${campanhasRealizadas.length} campanhas` }}</template>
                    <template v-if="dadosRecallMontadora"> · {{ dadosRecallMontadora }}</template>
                  </p>
                </div>
              </div>
              <template v-if="campanhasAbertas.length">
                <p class="rel__recall-sub rel__recall-sub--item">Campanhas em aberto</p>
                <ul class="rel__recall-lista">
                  <li v-for="(c, idx) in campanhasAbertas" :key="'ab' + idx" class="rel__recall-item">
                    <div class="rel__recall-item-top">
                      <span>{{ c.titulo || 'Campanha de recall' }}</span>
                      <b class="rel__recall-st--pend">Em aberto</b>
                    </div>
                    <p v-if="c.codigo" class="rel__recall-item-meta">Campanha {{ c.codigo }}</p>
                  </li>
                </ul>
              </template>
              <template v-if="campanhasRealizadas.length">
                <p v-if="campanhasAbertas.length" class="rel__recall-sub rel__recall-sub--item">Campanhas já realizadas</p>
                <ul class="rel__recall-lista">
                  <li v-for="(c, idx) in campanhasRealizadas" :key="'re' + idx" class="rel__recall-item">
                    <div class="rel__recall-item-top">
                      <span>{{ c.titulo || 'Campanha de recall' }}</span>
                      <b class="rel__recall-st--ok">{{ c.status === 'excluido' ? 'Não se aplica' : 'Realizada' }}</b>
                    </div>
                    <p class="rel__recall-item-meta">
                      {{ metaCampanhaRealizada(c) }}
                    </p>
                  </li>
                </ul>
              </template>
              <p v-if="campanhasAbertas.length" class="rel__recall-foot">{{ RECALL_ORIENTACAO }}</p>
            </div>

            <!-- Hook de recall da consulta gratis + nada pendente hoje: qual campanha era. -->
            <div v-if="cardAssociado" class="rel__recall rel__recall--assoc">
              <div class="rel__recall-top">
                <div class="rel__recall-ic">i</div>
                <div>
                  <p class="rel__recall-tit">{{ cardAssociado.titulo }}</p>
                  <p class="rel__recall-sub">{{ cardAssociado.fonte }}</p>
                </div>
              </div>
              <ul v-if="cardAssociado.itens.length" class="rel__recall-lista">
                <li v-for="(c, idx) in cardAssociado.itens" :key="'as' + idx" class="rel__recall-item">
                  <div class="rel__recall-item-top"><span>{{ c.nome }}</span></div>
                  <p v-if="c.meta" class="rel__recall-item-meta">{{ c.meta }}</p>
                  <!-- Detalhe da campanha (leiloes-api, 15/out), so quando vier. -->
                  <p v-if="c.fabricacao" class="rel__recall-item-meta">{{ c.fabricacao }}.</p>
                  <!-- Long risk and what-to-do texts fold, closed by default (Cesar, 24/11/2026); they print open. -->
                  <details v-if="recallDetailsLabel(c)" class="rel__recall-grupo rel__recall-details">
                    <summary>{{ recallDetailsLabel(c) }}</summary>
                    <p v-if="c.risco" class="rel__recall-item-det"><span>Risco:</span> {{ c.risco }}</p>
                    <p v-if="c.oQueFazer" class="rel__recall-item-det"><span>O que fazer:</span> {{ c.oQueFazer }}</p>
                  </details>
                  <!-- Grupo de campanhas parecidas (agente, 20/out): frase leiga e a lista original. -->
                  <p v-if="c.resumo" class="rel__recall-item-det">{{ c.resumo }}</p>
                  <details v-if="c.campanhas && c.campanhas.length" class="rel__recall-grupo">
                    <summary>Ver as {{ c.campanhas.length }} campanhas</summary>
                    <ul>
                      <li v-for="(cc, j) in c.campanhas" :key="'asg' + idx + '-' + j">
                        <span>{{ cc.nome }}</span>
                        <small v-if="cc.meta"> · {{ cc.meta }}</small>
                      </li>
                    </ul>
                  </details>
                </li>
              </ul>
              <p v-else class="rel__recall-body">A consulta grátis indicou uma campanha de recall para este veículo; os detalhes da campanha não vieram da base agora.</p>
              <p class="rel__recall-foot">{{ cardAssociado.situacao }}</p>
            </div>

            <div v-if="!recallMontadora && (recallPendente || recallAbertoGM)" class="rel__recall">
              <!-- MODO AUTORITATIVO GM (Chevrolet + chassi cheio): a fonte da GM
                   confirma o recall ABERTO e QUAIS campanhas. Precede o
                   SENATRAN/local. -->
              <template v-if="recallAbertoGM">
                <div class="rel__recall-top">
                  <div class="rel__recall-ic">!</div>
                  <div>
                    <p class="rel__recall-tit">Recall aberto neste veículo</p>
                    <p class="rel__recall-sub">{{ recallCampanhasGM.length === 1 ? '1 campanha em aberto' : `${recallCampanhasGM.length} campanhas em aberto` }}</p>
                  </div>
                </div>
                <template v-for="(c, idx) in recallCampanhasGM" :key="'gm' + idx">
                  <p v-if="c.titulo" class="rel__recall-sub rel__recall-sub--item">{{ c.titulo }}</p>
                  <!-- The manufacturer's description is a long paragraph: folded like the risk above
                       while the title stays in view. With no title it is the only text, so it stays open. -->
                  <details v-if="c.titulo && c.descricao" class="rel__recall-grupo rel__recall-details">
                    <summary>{{ RECALL_DESCRIPTION_LABEL }}</summary>
                    <p class="rel__recall-body">{{ c.descricao }}</p>
                  </details>
                  <p v-else-if="c.descricao" class="rel__recall-body">{{ c.descricao }}</p>
                </template>
                <p class="rel__recall-foot">{{ RECALL_ORIENTACAO }}</p>
              </template>

              <!-- SENATRAN/local (fallback quando o autoritativo nao veio). -->
              <template v-else>
                <div class="rel__recall-top">
                  <div class="rel__recall-ic">!</div>
                  <div>
                    <p class="rel__recall-tit">Recall pendente de atendimento</p>
                    <p v-if="recallSubtitulo" class="rel__recall-sub">{{ recallSubtitulo }}</p>
                  </div>
                </div>
                <template v-if="recallCampanhas.length">
                  <template v-for="(c, idx) in recallCampanhas" :key="idx">
                    <p v-if="recallCampanhas.length > 1 && (c.campanha || c.data_inicio)" class="rel__recall-sub rel__recall-sub--item">
                      {{ legendaCampanha(c) }}
                    </p>
                    <p v-if="c.componente" class="rel__recall-body"><b>Componente: {{ c.componente }}.</b></p>
                    <!-- The component stays in view; the long description folds. -->
                    <details v-if="c.descricao" class="rel__recall-grupo rel__recall-details">
                      <summary>{{ RECALL_DESCRIPTION_LABEL }}</summary>
                      <p class="rel__recall-body">{{ c.descricao }}</p>
                    </details>
                  </template>
                  <p class="rel__recall-foot">{{ RECALL_ORIENTACAO }}</p>
                </template>
                <p v-else class="rel__recall-body">Recall pendente: buscando os detalhes da campanha.</p>
              </template>
            </div>

            <!-- Recall nos EUA (NHTSA): so chassi da America do Norte; informativo, colapsado. -->
            <details v-if="recallEua" class="rel__recall rel__recall--eua">
              <summary class="rel__recall-top">
                <div class="rel__recall-ic">i</div>
                <div>
                  <p class="rel__recall-tit">{{ recallEua.rotulo }}</p>
                  <p class="rel__recall-sub">{{ recallEua.campanhas.length === 1 ? '1 campanha' : `${recallEua.campanhas.length} campanhas` }}<template v-if="recallEua.modelo"> · {{ recallEua.marca }} {{ recallEua.modelo }} {{ recallEua.ano || '' }}</template></p>
                </div>
              </summary>
              <ul class="rel__recall-lista">
                <li v-for="c in recallEua.campanhas" :key="c.numero" class="rel__recall-item">
                  <div class="rel__recall-item-top"><span>{{ componenteEua(c.componente) }}</span></div>
                  <p class="rel__recall-item-meta">Campanha {{ c.numero }}<template v-if="c.data"> · {{ c.data }}</template></p>
                  <details v-if="c.resumo" class="rel__recall-eua-det">
                    <summary>ver detalhes</summary>
                    <p lang="en">{{ c.resumo }}</p>
                  </details>
                </li>
              </ul>
            </details>
            </template>
          </section>

          <!-- Roubo e furto: um cartao por EPISODIO, nao por registro. Roubo,
               recuperacao e devolucao do mesmo caso sao uma historia so, e o
               cabecalho colorido ja diz como ela terminou. -->
          <section v-if="episodiosRoubo.length" class="rel__card">
            <h2 class="rel__h2">{{ numSecao.ocorr }}. Ocorrências de roubo e furto</h2>
            <div v-for="ep in episodiosRoubo" :key="ep.chave" class="rel__caso">
              <div class="rel__caso-hd" :class="ep.encerrado ? 'rel__caso-hd--ok' : 'rel__caso-hd--bad'">
                <div>
                  <strong>{{ ep.titulo }}</strong>
                  <small>{{ ep.sub }}</small>
                </div>
                <span class="rel__tag" :class="ep.encerrado ? 'rel__tag--ok' : 'rel__tag--bad'">{{ ep.tag }}</span>
              </div>
              <table class="rel__caso-tab">
                <tbody>
                  <tr v-for="l in ep.linhas" :key="l.etapa" :class="{ 'rel__caso-linha--vazia': !l.data }">
                    <td>{{ l.rotulo }}</td>
                    <td>
                      <template v-if="l.data">
                        {{ l.data }}
                        <span v-if="l.detalhe" class="rel__caso-det">{{ l.detalhe }}</span>
                      </template>
                      <template v-else>Sem registro</template>
                    </td>
                  </tr>
                </tbody>
              </table>
              <p class="rel__ocorr-nota">
                <template v-if="ep.encerrado">
                  O registro do roubo permanece no histórico mesmo depois da devolução.
                  Peça ao vendedor o boletim de ocorrência e a baixa, e confira se o carro
                  voltou sem danos.
                </template>
                <template v-else>
                  Não há registro de recuperação nem de devolução. Sem a baixa da
                  ocorrência, o veículo pode ser apreendido numa blitz. Não feche negócio
                  sem esclarecer isto.
                </template>
              </p>
            </div>
          </section>

          <!-- Vehicle history partner (13/11/2026; prototype approved by Cesar):
               owners, previous use, insurance. Clean from the server: never a
               name, document or address of an owner (the city shows since
               17/11/2026). -->
          <section v-if="numSecao.donos" class="rel__card">
            <h2 class="rel__h2">{{ numSecao.donos }}. Histórico de proprietários</h2>
            <HistoricoDonos v-if="telaDonosRel" :tela="telaDonosRel" :nome-veiculo="nomeVeiculo" />
            <p v-else class="rel__multas-nota rel__multas-nota--consultando">Ainda chegando da base parceira. Se chegar, o histórico de donos, o uso anterior e o sinistro entram aqui sozinhos e avisamos por e-mail.</p>
          </section>
          <section v-if="numSecao.uso && telaUsoRel" class="rel__card">
            <h2 class="rel__h2">{{ numSecao.uso }}. Uso anterior</h2>
            <UsoAnterior :tela="telaUsoRel" />
          </section>
          <section v-if="numSecao.sinistro && telaSinistroRel" class="rel__card">
            <h2 class="rel__h2">{{ numSecao.sinistro }}. Sinistro e aceitação em seguro</h2>
            <SinistroSeguro :tela="telaSinistroRel" />
          </section>

          <!-- historico de leilao (so completa, so onde o servico existe) -->
          <section v-if="temSecaoLeilao" class="rel__card">
            <h2 class="rel__h2">{{ numSecao.leilao }}. Histórico de leilão</h2>
            <p v-if="dadosLeilao" class="rel__dados-de">{{ dadosLeilao }}</p>
            <p v-if="temIndicioReal || possiveisComFoto.length || possiveisSemFoto.length || passagensNotificadas.length" class="rel__leilao-base">Placa e chassi cruzados com uma base de {{ BASE_LEILAO_TEXTO }}, montada a partir de editais de DETRANs e catálogos de leiloeiras.<template v-if="consultouParceira"> Também consultamos uma base parceira de leilões e sinistros.</template></p>

            <!-- Sem nada com grau de certeza, a seção diz UMA coisa só. Antes
                 empilhava "nenhum indício", mais a contagem de lotes parecidos,
                 mais o rodapé explicando níveis, e o resultado era um bloco
                 confuso pra dizer que não há nada. -->
            <template v-if="!temIndicioReal && !possiveisComFoto.length && !possiveisSemFoto.length && !passagensNotificadas.length">
              <!-- Uma linha com tag por base consultada (Cesar, 21/out/2026). -->
              <ul class="rel__bases">
                <li v-for="l in linhasBasesSemRegistro(historicoLeilao)" :key="l.tag" class="rel__base" :class="`rel__base--${l.tom}`">
                  <span class="rel__base-tag">{{ l.tag }}</span>
                  <span class="rel__base-txt">{{ l.texto }}</span>
                </li>
              </ul>
              <p class="rel__bases-nota">Resultado na data da consulta.</p>
            </template>
            <!-- Indicio de sinistro da base parceira: so o indicador da grade e o
                 parecer (o card com a explicacao saiu, Cesar 21/out/2026). -->

            <template v-if="temIndicioReal">
              <!-- Sem o resumo em chips no topo (Cesar, 21/out/2026): o nivel fica
                   no selo de cada passagem e no indicador da grade. -->
              <p v-if="historicoLeilao?.recorrencia?.texto" class="rel__leilao-recorr">{{ historicoLeilao.recorrencia.texto }}<template v-if="numSecao.tempo">: veja a sequência na seção {{ numSecao.tempo }}</template>.</p>

              <div v-for="p in passagensFortes" :key="p.idx" class="rel__leilao">
                <!-- Ficha em linhas rotuladas (Cesar, 21/out/2026): components/LeilaoFicha.vue. -->
                <LeilaoFicha :p="p" />
                <LoteProvavel v-if="p.loteProvavel" :lp="p.loteProvavel" />
                <ul v-if="p.alertas.length" class="rel__leilao-alertas">
                  <li v-for="a in p.alertas" :key="a">{{ a }}</li>
                </ul>
                <p v-if="p.judicial" class="rel__leilao-jud">
                  {{ p.judicial }}<template v-if="p.judicialUrl">. <a :href="p.judicialUrl" target="_blank" rel="noopener noreferrer nofollow">Ver no site do leiloeiro</a></template>
                </p>
                <p v-if="p.lote" class="rel__leilao-lote">
                  <template v-if="p.lote.url"><a :href="p.lote.url" target="_blank" rel="noopener noreferrer nofollow">Ver o anúncio do lote na leiloeira</a></template>
                  <template v-else-if="p.lote.encerrado">Anúncio do lote já encerrado na leiloeira.</template>
                  <template v-else>Anúncio do lote no ar na leiloeira.</template>
                </p>
                <!-- Fotos do lote tambem em confirmado e provavel (18/out). -->
                <LoteCarrossel v-if="p.midias.length" :midias="p.midias" />
                <p v-else-if="p.fotosPendente" class="rel__lote-fotos-busca" role="status">Buscando fotos do anúncio…</p>

                <!-- Edital do orgao de transito: o documento que originou o
                     registro. E a resposta pra pergunta que toda passagem
                     levanta ("como voces sabem disso?"), na forma mais forte
                     possivel, que e o papel oficial. Aparece pra DETRAN e pra
                     leilao judicial de casa privada, quando o arquivo existe. -->
                <div v-if="p.edital_disponivel && p.edital_ref" class="rel__edital">
                  <button
                    type="button"
                    class="rel__btn rel__btn--mini"
                    :disabled="editalCarregando === p.edital_ref"
                    @click="baixarEdital(p.edital_ref)"
                  >
                    {{ editalCarregando === p.edital_ref ? 'Gerando o link...' : (p.editalDetran ? 'Baixar o edital do DETRAN (PDF)' : 'Baixar o edital do leilão judicial (PDF)') }}
                  </button>
                  <p class="rel__edital-aviso">{{ p.editalDetran ? 'Documento oficial publicado pelo DETRAN.' : 'Edital publicado pela leiloeira.' }}</p>
                  <p v-if="editalErro && editalCarregando === null" class="rel__hint rel__hint--erro">{{ editalErro }}</p>
                </div>
                <div v-else-if="p.paginaPublica" class="rel__edital">
                  <a class="rel__btn rel__btn--mini" :href="p.paginaPublica" target="_blank" rel="noopener noreferrer nofollow">
                    Ver o edital no site da {{ p.fonte }}
                  </a>
                  <p class="rel__edital-aviso">{{ AVISO_PAGINA_PUBLICA }}</p>
                </div>

                <button
                  v-if="!p.certeza"
                  type="button"
                  class="rel__leilao-mais"
                  :aria-expanded="passagemAberta === p.idx"
                  @click="alternarPassagem(p.idx)"
                >
                  {{ passagemAberta === p.idx ? 'Ocultar o que foi comparado' : 'Ver o que foi comparado' }}
                </button>

                <div v-if="!p.certeza && passagemAberta === p.idx" class="rel__leilao-evid">
                  <p v-if="p.gravidade?.motivo" class="rel__leilao-explica">{{ p.gravidade.motivo }}</p>
                  <p class="rel__leilao-explica">{{ p.explicaNivel }}</p>
                  <template v-if="p.evidencias.length">
                    <p class="rel__leilao-sub">Bateu</p>
                    <ul class="rel__leilao-lista">
                      <li v-for="(e, i) in p.evidencias" :key="`e${i}`">{{ e }}</li>
                    </ul>
                  </template>
                  <template v-if="p.conflitos.length">
                    <p class="rel__leilao-sub">Não bateu</p>
                    <ul class="rel__leilao-lista rel__leilao-lista--conflito">
                      <li v-for="(c, i) in p.conflitos" :key="`c${i}`">{{ c }}</li>
                    </ul>
                  </template>
                </div>
              </div>
            </template>

            <!-- Edital de NOTIFICACAO do DETRAN: o dono foi avisado de que o
                 veiculo iria a leilao. Nao prova que o leilao aconteceu, entao
                 fica cinza, fora da contagem de confirmados, sem data de
                 leilao, sem "edital" cru (o codigo interno do RJ as vezes traz
                 "sucata" no nome) e sem o texto de leilao fora do documento. -->
            <div v-if="passagensNotificadas.length" class="rel__notif-lista">
              <div v-for="p in passagensNotificadas" :key="`n${p.idx}`" class="rel__leilao rel__leilao--notif">
                <p class="rel__grav rel__grav--cinza">
                  <span class="rel__grav-barra" aria-hidden="true" />
                  <span class="rel__grav-rotulo">{{ p.tituloNotificacao }}</span>
                </p>
                <ul v-if="p.camposNotificacao.length" class="rel__leilao-detalhes">
                  <li v-for="c in p.camposNotificacao" :key="c.rotulo">
                    <span>{{ c.rotulo }}</span><strong>{{ c.valor }}</strong>
                  </li>
                </ul>
                <p class="rel__leilao-det">{{ EXPLICA_NOTIFICACAO }}</p>
              </div>
            </div>

            <!-- Lotes de perfil parecido COM FOTO. Não é indício e não acende
                 alerta: a fonte publica pouco do identificador, então quem
                 decide se é o veículo é a pessoa, comparando com o que ela tem
                 na garagem. Sem foto, esse bloco não existe: seria contagem
                 sem nada que a pessoa possa conferir. -->
            <!-- Possivel distinto (16/out/2026, decisao do Cesar): aparece, em
                 cinza, com o que bate e o que nao bate. Ambiguo continua fora. -->
            <template v-if="possiveisSemFoto.length">
              <p v-if="!temIndicioReal" class="rel__leilao-resumo">{{ resumoSoPossivel(possiveisSemFoto.length, esteVeiculo) }}</p>
              <p v-else class="rel__leilao-possiveis-tit">Também {{ possiveisSemFoto.length === 1 ? 'há 1 registro possível, que pode ser outro veículo do mesmo modelo e ano' : `há ${possiveisSemFoto.length} registros possíveis, que podem ser outros veículos do mesmo modelo e ano` }}:</p>
              <div v-for="p in possiveisSemFoto" :key="`p${p.idx}`" class="rel__leilao rel__leilao--possivel">
                <LeilaoFicha :p="p" />
                <LoteProvavel v-if="p.loteProvavel" :lp="p.loteProvavel" />
                <!-- Fotos e videos do lote em carrossel (27/out/2026), servidos do
                     nosso armazenamento: e o jeito de a pessoa conferir se e o veiculo dela. -->
                <LoteCarrossel v-if="p.midias.length" :midias="p.midias" />
                <p v-if="p.fotos.length" class="rel__leilao-det">Compare as fotos com o veículo: cor, rodas, adesivos, avarias e acessórios ajudam a dizer se é o mesmo.</p>
                <p v-else-if="p.fotosPendente" class="rel__lote-fotos-busca" role="status">Buscando fotos do anúncio…</p>
                <p class="rel__leilao-explica">{{ p.explicaNivel }}</p>
                <div class="rel__leilao-evid rel__leilao-evid--aberto">
                  <template v-if="p.evidencias.length">
                    <p class="rel__leilao-sub">Bate com {{ esteVeiculo }}</p>
                    <ul class="rel__leilao-lista">
                      <li v-for="(e, i) in p.evidencias" :key="`pe${i}`">{{ e }}</li>
                    </ul>
                  </template>
                  <template v-if="p.conflitos.length">
                    <p class="rel__leilao-sub">Não bate</p>
                    <ul class="rel__leilao-lista rel__leilao-lista--conflito">
                      <li v-for="(c, i) in p.conflitos" :key="`pc${i}`">{{ c }}</li>
                    </ul>
                  </template>
                </div>
              </div>
            </template>

            <div v-if="possiveisComFoto.length" class="rel__leilao-fotos">
              <p class="rel__leilao-fotos-txt">
                Encontramos {{ possiveisComFoto.length }}
                {{ possiveisComFoto.length > 1 ? 'lotes de leilão com perfil parecido' : 'lote de leilão com perfil parecido' }}
                com {{ esteVeiculo }} (marca, modelo, ano e final de placa), sem identificação completa.
                Não é indício: compare pelas fotos se é o seu veículo.
              </p>
              <div v-for="p in possiveisComFoto.slice(0, 3)" :key="`f${p.idx}`" class="rel__lote">
                <div class="rel__lote-fotos">
                  <a
                    v-for="(foto, i) in p.fotos.slice(0, 3)"
                    :key="`ft${i}`"
                    :href="foto"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <img :src="foto" :alt="`Foto ${i + 1} do lote de leilão com perfil parecido`" loading="lazy" class="rel__lote-foto">
                  </a>
                </div>
                <p class="rel__lote-det">
                  <template v-if="p.detalhe">{{ p.detalhe }}</template>
                  <template v-if="p.gravidade"> · {{ p.gravidade.rotulo }}</template>
                </p>
              </div>
            </div>

          </section>

          <!-- Revenda de frota: NAO e leilao. Carro anunciado numa revenda de
               frota, com km, condicao declarada e preco vs FIPE (so %, nunca R$). -->
          <section v-if="numSecao.frota" class="rel__card">
            <h2 class="rel__h2">{{ numSecao.frota }}. Revenda de frota</h2>
            <p class="rel__frota-sub">Este veículo apareceu à venda numa revenda de carros de frota (empresa ou locadora). Isso não é leilão.</p>
            <div v-for="(r, i) in revendasFrota" :key="'fr' + i" class="rel__frota">
              <div class="rel__frota-topo">
                <span class="rel__frota-fonte">{{ r.fonte }}</span>
                <span v-if="r.data" class="rel__frota-data">anunciado em {{ dataBRFrota(r.data) }}</span>
              </div>
              <ul class="rel__frota-dados">
                <li v-if="textoStatusRevenda(r)"><span>Situação</span><strong>{{ textoStatusRevenda(r) }}</strong></li>
                <li v-if="r.km"><span>Km no anúncio</span><strong>{{ r.km.toLocaleString('pt-BR') }} km</strong></li>
                <li v-if="r.condicao"><span>Condição declarada</span><strong>{{ r.condicao }}</strong></li>
                <li v-if="textoPrecoVsFipe(r)"><span>Preço x FIPE</span><strong>{{ textoPrecoVsFipe(r) }}</strong></li>
              </ul>
              <p v-if="r.videoUrl" class="rel__frota-link"><a :href="r.videoUrl" target="_blank" rel="noopener noreferrer nofollow">Ver o vídeo do anúncio</a></p>
              <p class="rel__frota-nota">Condição e km são os declarados no anúncio. Compare o km com o painel e confira a pintura na vistoria.</p>
            </div>
          </section>

          <!-- ficha -->
          <section class="rel__card">
            <h2 class="rel__h2">{{ numSecao.ficha }}. Ficha cadastral e técnica</h2>

            <div v-if="licenciamento" class="rel__lic" :class="`rel__lic--${licenciamento.tom}`">
              <span class="rel__lic-pill">{{ licenciamento.rotulo }}</span>
              <span class="rel__lic-txt">
                Último licenciamento <strong>{{ licenciamento.ano }}</strong><template v-if="licenciamento.fonte">{{ licenciamento.fonte }}</template><template v-if="licenciamento.licenciadoEm"> · licenciado em {{ licenciamento.licenciadoEm }}</template><template v-if="licenciamento.emissao"> · documento emitido em {{ licenciamento.emissao }}</template><template v-if="licenciamento.nota"> · {{ licenciamento.nota }}</template>
              </span>
            </div>

            <!-- Ficha em DUAS colunas EXPLICITAS (nao grid 2xN): grid
                 alinha as row-tracks entre as colunas (cada linha fica da
                 altura do bloco mais alto), entao um bloco curto deixava
                 buraco branco ate o vizinho da linha terminar. Cada
                 .rel__ficha-col e flex column independente — os blocos
                 dela empacotam colados, sem alinhamento cruzado nenhum com
                 a outra coluna.

                 A distribuicao dos blocos entre as colunas vem de
                 fichaColunas (computed): balanceia caso a caso pra
                 minimizar a diferenca de altura, em vez de uma distribuicao
                 fixa — o numero de blocos e de linhas varia por relatorio. -->
            <div class="rel__ficha">
              <div class="rel__ficha-col">
                <div v-for="bloco in fichaColunas.esquerda" :key="bloco.key">
                  <span class="rel__sub">{{ bloco.titulo }}</span>
                  <p v-if="bloco.nota" class="rel__ficha-nota">{{ bloco.nota }}</p>
                  <table class="rel__tab">
                    <tbody>
                      <tr v-for="([k, val]) in bloco.linhas" :key="k"><td>{{ k }}</td><td>{{ val }}</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
              <div class="rel__ficha-col">
                <div v-for="bloco in fichaColunas.direita" :key="bloco.key">
                  <span class="rel__sub">{{ bloco.titulo }}</span>
                  <p v-if="bloco.nota" class="rel__ficha-nota">{{ bloco.nota }}</p>
                  <table class="rel__tab">
                    <tbody>
                      <tr v-for="([k, val]) in bloco.linhas" :key="k"><td>{{ k }}</td><td>{{ val }}</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          <!-- valor e custo: saiu da consulta gratis e agora e o que a basica
               entrega de imediato, antes da ficha tecnica -->
          <section v-if="temValor" class="rel__card">
            <h2 class="rel__h2">{{ numSecao.valor }}. Valor de mercado e custo de propriedade</h2>
            <!-- Sem versao identificada com seguranca, nada de numero: valor,
                 seguro e custo em cinco anos saem todos do mesmo valor FIPE, e
                 um valor errado contamina os tres. Prefiro dizer que nao sei a
                 dizer que uma scooter vale R$58 mil. -->
            <!-- Camada 3: so o cambio separa as versoes. O cliente toca no do
                 carro dele. -->
            <!-- Only the doors separate the two versions (2026-12-05). -->
            <div v-if="(fipeIncerta || fipeEstimada) && opcaoPortas" class="rel__cambio">
              <p class="rel__cambio-tit">Seu carro tem 2 ou 4 portas?</p>
              <p class="rel__cambio-txt">A tabela FIPE tem as duas versões deste modelo e o cadastro não informa as portas. Toque na resposta certa: o valor, o histórico e o seguro passam a ser os dessa versão. Conte só as portas laterais, sem a tampa do porta-malas.</p>
              <div class="rel__cambio-ops">
                <button type="button" class="rel__cambio-op" :disabled="!!escolhendoCambio" @click="escolherCambio(opcaoPortas.duas.codigo_fipe)">
                  <span>2 portas</span><strong>{{ opcaoPortas.duas.valor ? brl(opcaoPortas.duas.valor) : '-' }}</strong>
                  <small v-if="escolhendoCambio === opcaoPortas.duas.codigo_fipe">Atualizando…</small>
                </button>
                <button type="button" class="rel__cambio-op" :disabled="!!escolhendoCambio" @click="escolherCambio(opcaoPortas.quatro.codigo_fipe)">
                  <span>4 portas</span><strong>{{ opcaoPortas.quatro.valor ? brl(opcaoPortas.quatro.valor) : '-' }}</strong>
                  <small v-if="escolhendoCambio === opcaoPortas.quatro.codigo_fipe">Atualizando…</small>
                </button>
              </div>
              <p v-if="erroEscolhaCambio" class="rel__cambio-erro">{{ erroEscolhaCambio }}</p>
            </div>
            <div v-if="fipeIncerta && opcaoCambio" class="rel__cambio">
              <p class="rel__cambio-tit">Seu carro é manual ou automático?</p>
              <p class="rel__cambio-txt">A tabela FIPE tem as duas versões deste modelo e o cadastro não informa o câmbio. Toque no do seu carro: o valor, o histórico e o seguro passam a ser os dessa versão.</p>
              <div class="rel__cambio-ops">
                <button type="button" class="rel__cambio-op" :disabled="!!escolhendoCambio" @click="escolherCambio(opcaoCambio.manual.codigo_fipe)">
                  <span>Manual</span><strong>{{ opcaoCambio.manual.valor ? brl(opcaoCambio.manual.valor) : '-' }}</strong>
                  <small v-if="escolhendoCambio === opcaoCambio.manual.codigo_fipe">Atualizando…</small>
                </button>
                <button type="button" class="rel__cambio-op" :disabled="!!escolhendoCambio" @click="escolherCambio(opcaoCambio.automatico.codigo_fipe)">
                  <span>Automático</span><strong>{{ opcaoCambio.automatico.valor ? brl(opcaoCambio.automatico.valor) : '-' }}</strong>
                  <small v-if="escolhendoCambio === opcaoCambio.automatico.codigo_fipe">Atualizando…</small>
                </button>
              </div>
              <p v-if="erroEscolhaCambio" class="rel__cambio-erro">{{ erroEscolhaCambio }}</p>
            </div>
            <div v-else-if="fipeIncerta && !opcaoPortas" class="rel__fipe-incerta">
              <p class="rel__fipe-incerta-tit">Não foi possível identificar a versão FIPE com segurança</p>
              <p class="rel__fipe-incerta-txt">
                <template v-if="versoesCompativeis.length > 1">A tabela FIPE tem mais de uma versão compatível com a configuração deste veículo, e nenhuma bate o suficiente para afirmarmos qual é a certa. Confira no documento qual versão é a sua e use o valor correspondente na lista abaixo.</template>
                <template v-else>Nenhuma versão da tabela FIPE bate o suficiente com a configuração deste veículo para afirmarmos o valor. Preferimos não mostrar um valor que pode estar errado.</template>
              </p>
            </div>

            <div v-else-if="!fipeIncerta" class="rel__valores">
              <div v-if="fipeNaoLocalizada" class="rel__valor">
                <span class="rel__valor-k">Valor FIPE</span>
                <span class="rel__valor-v rel__valor-v--nl">{{ fipeAnteriorATabela ? 'não existe para este ano' : 'não localizado para esta versão' }}</span>
                <span v-if="fipeAnteriorATabela" class="rel__valor-nota">{{ MENSAGEM_FIPE_ANTERIOR }}</span>
              </div>
              <div v-if="vc?.fipe" class="rel__valor">
                <span class="rel__valor-k">Valor FIPE</span>
                <span class="rel__valor-v">{{ vc.fipe }}</span>
                <span v-if="vc.fipeModelo" class="rel__valor-nota">{{ vc.fipeModelo }}<span v-if="fipeEstimada" class="rel__estimada-tag">versão estimada</span></span>
                <span v-if="faixaFipe" class="rel__valor-nota rel__faixa">FIPE entre {{ brl(faixaFipe.min) }} e {{ brl(faixaFipe.max) }}</span>
                <span v-if="fipeEstimada" class="rel__valor-nota">Valor FIPE estimado pela versão mais provável. Confira a versão abaixo.</span>
                <span v-if="codigoFipe" class="rel__valor-nota">Código FIPE: {{ codigoFipe }}</span>
                <span v-if="dadosFipe" class="rel__valor-nota rel__dados-de">{{ dadosFipe }}</span>
                <span v-if="escolhaCambio?.cambio && !escolhaPortas" class="rel__valor-nota">
                  Câmbio indicado por você: {{ escolhaCambio.cambio === 'manual' ? 'manual' : 'automático' }}.
                  <button v-if="outraOpcaoCambio" type="button" class="rel__cambio-trocar" :disabled="!!escolhendoCambio" @click="escolherCambio(outraOpcaoCambio.c.codigo_fipe)">
                    {{ escolhendoCambio ? 'Atualizando…' : `Trocar para ${outraOpcaoCambio.rotulo}` }}
                  </button>
                </span>
                <span v-if="escolhaPortas" class="rel__valor-nota">
                  Portas indicadas por você: {{ escolhaPortas }}.
                  <button v-if="outraOpcaoPortas" type="button" class="rel__cambio-trocar" :disabled="!!escolhendoCambio" @click="escolherCambio(outraOpcaoPortas.c.codigo_fipe)">
                    {{ escolhendoCambio ? 'Atualizando…' : `Trocar para ${outraOpcaoPortas.rotulo}` }}
                  </button>
                </span>
                <span v-if="erroEscolhaCambio && !fipeIncerta" class="rel__cambio-erro">{{ erroEscolhaCambio }}</span>
              </div>
              <div v-if="vc?.seguroAnual" class="rel__valor">
                <span class="rel__valor-k">Seguro estimado</span>
                <span class="rel__valor-v">{{ brl(vc.seguroAnual) }} / ano</span>
                <span v-if="vc.percentualFipe" class="rel__valor-nota">{{ vc.percentualFipe }}% do valor {{ segmento === 'moto' ? 'da moto' : 'do veículo' }}</span>
              </div>
              <div v-if="vc?.custo5anos" class="rel__valor">
                <span class="rel__valor-k">Custo em 5 anos</span>
                <span class="rel__valor-v">{{ brl(vc.custo5anos) }}</span>
                <span class="rel__valor-nota">IPVA e manutenção (sem seguro e combustível)</span>
              </div>
            </div>

            <!-- Custo de ter este carro em 12 meses (Relatorio 2.0, item 9). -->
            <div v-if="custo12" class="rel__c12">
              <div class="rel__c12-top">
                <span class="rel__sub">Custo de ter este carro em 12 meses</span>
                <span class="rel__c12-tag">Estimativa</span>
              </div>
              <p class="rel__c12-num"><strong>{{ brl(custo12.mensal) }}</strong> por mês <span>({{ brl(custo12.anual) }} em 12 meses)</span></p>
              <ul class="rel__c12-lista">
                <li v-for="l in custo12.linhas" :key="l.chave">
                  <span class="rel__c12-k">{{ l.rotulo }}<small v-if="l.nota">{{ l.nota }}</small></span>
                  <span class="rel__c12-v">{{ brl(l.mensal) }}/mês</span>
                </li>
              </ul>
              <p v-for="o in custo12.observacoes" :key="o" class="rel__c12-nota">{{ o }}</p>
              <p v-if="custo12.foraDaConta.length" class="rel__c12-nota">Fora da conta por falta de dado: {{ custo12.foraDaConta.join('; ') }}.</p>
              <p class="rel__c12-nota">{{ custo12.premissas.join(' ') }} {{ fonteCusto12 }}</p>
            </div>

            <!-- Versao FIPE ambigua: em vez de afirmar uma versao especifica
                 com risco de erro, mostra as versoes compativeis com a
                 configuracao do veiculo (cilindrada/carroceria) e deixa a
                 decisao final com quem esta lendo. -->
            <div v-if="(fipeIncerta || fipeEstimada) && versoesCompativeis.length > 1" class="rel__fipe-ambiguo">
              <span class="rel__sub">Versões compatíveis</span>
              <VersoesCompativeis
                :versoes="versoesCompativeis"
                :token="token"
                :estimada="fipeEstimada ? (vc?.fipeCodigo ?? null) : null"
                :pode-escolher="fipeEstimada"
                :escolhendo="escolhendoCambio"
                @escolher="escolherCambio"
              />
              <p v-if="fipeEstimada && erroEscolhaCambio" class="rel__cambio-erro">{{ erroEscolhaCambio }}</p>
            </div>

            <div v-if="temGrafico && !fipeIncerta" class="rel__dep">
              <span class="rel__sub">Evolução do valor de mercado</span>
              <div v-if="variacao12 || variacao24" class="rel__var">
                <div v-for="v in [variacao12, variacao24].filter(Boolean)" :key="v!.meses" class="rel__var-item" :class="v!.delta < 0 ? 'rel__var-item--queda' : 'rel__var-item--alta'">
                  <span class="rel__var-k">Em {{ v!.meses }} meses</span>
                  <span class="rel__var-v">{{ fraseVariacao(v!) }}</span>
                  <span class="rel__var-n">de {{ brl(v!.de) }} em {{ v!.deRotulo }} para {{ brl(v!.ate) }} em {{ v!.ateRotulo }}</span>
                </div>
              </div>
              <GraficoValor :historico="historicoGrafico" />
              <button v-if="graficoTemMais" type="button" class="rel__var-toggle" @click="graficoCompleto = !graficoCompleto">
                {{ graficoCompleto ? 'Ver só os últimos 24 meses' : `Ver o histórico completo (desde ${vc.historico[0].label})` }}
              </button>
              <p v-if="historicoDesde" class="rel__dep-nota">Histórico disponível a partir de {{ historicoDesde }}.</p>
              <!-- As barras sao escaladas pela faixa da serie, nao pelo zero:
                   sem isso, oito barras iguais. Em troca, a legenda diz os
                   valores das pontas, senao a variacao parece maior do que e. -->
              <p v-if="vc.quedaAno !== null" class="rel__dep-txt">
                No histórico completo, de {{ brl(vc.historico[0].price) }} em {{ vc.historico[0].label }}
                para {{ brl(vc.historico[vc.historico.length - 1].price) }} em
                {{ vc.historico[vc.historico.length - 1].label }}:
                <strong>{{ vc.quedaAno < 0 ? 'queda' : 'alta' }} de {{ Math.abs(vc.quedaAno).toLocaleString('pt-BR') }}%</strong>.
              </p>
            </div>
            <!-- Link interno pra pagina que assume "placa FIPE" (plano de growth nov/2026). -->
            <p class="rel__fipe-link"><NuxtLink to="/tabela-fipe-por-placa">Placa FIPE: consulte o valor de outro carro pela placa</NuxtLink></p>
          </section>

          <!-- Checklist de vistoria e transferencia (Relatorio 2.0, item 5). -->
          <section class="rel__card rel__check">
            <h2 class="rel__h2">{{ numSecao.check }}. O que conferir antes de fechar negócio</h2>
            <p class="rel__check-sub rel__check-tela">Leve esta lista na hora de ver o carro. Os itens em destaque vêm do que consta neste relatório. Marque o que já conferiu: fica salvo neste relatório, em qualquer aparelho.</p>
            <!-- No papel: lista simples com caixa vazia pra riscar a caneta (Cesar, 20/out). -->
            <p class="rel__check-sub rel__check-papel">Leve esta lista na hora de ver o carro e marque à caneta o que já conferiu. Os itens em destaque vêm do que consta neste relatório.</p>
            <p class="rel__check-cont" role="status" aria-live="polite">{{ checklistMarcados }} de {{ checklistTotal }} conferidos</p>
            <div class="rel__check-cols">
              <div v-for="bloco in [{ t: 'Na vistoria do carro', itens: checklist.vistoria }, { t: 'Na transferência', itens: checklist.transferencia }]" :key="bloco.t" class="rel__check-col">
                <h3 class="rel__check-h3">{{ bloco.t }}</h3>
                <ul class="rel__check-lista">
                  <li v-for="it in bloco.itens" :key="it.id" :class="{ 'rel__check-item--rel': it.doRelatorio, 'rel__check-item--ok': !!marcadosChecklist[it.id] }">
                    <label class="rel__check-label" :for="`chk-${it.id}`">
                      <input
                        :id="`chk-${it.id}`"
                        type="checkbox"
                        class="rel__check-input"
                        :checked="!!marcadosChecklist[it.id]"
                        :disabled="!entregue"
                        @change="marcarChecklist(it.id, ($event.target as HTMLInputElement).checked)"
                      >
                      <span>
                        <small v-if="it.doRelatorio" class="rel__check-tag">Deste relatório</small>
                        {{ it.texto }}
                      </span>
                    </label>
                  </li>
                </ul>
              </div>
            </div>
            <p v-if="erroChecklist" class="rel__check-erro" role="alert">{{ erroChecklist }}</p>
          </section>

          <!-- upsell da basica -->
          <section v-if="isBasica" class="rel__card rel__card--up">
            <h2 class="rel__h2">Faltam os dados de risco</h2>
            <p class="rel__hint">
              A consulta básica mostra o que o veículo é. O relatório completo mostra se dá
              pra confiar nele:
              <template v-if="restantes">são <strong>{{ restantes }}</strong> informações a mais, com</template>
              <template v-else>traz</template>
              restrições nacionais e estaduais, roubo e furto, registro de leilão, gravame,
              RENAJUD e indicador de multas.
            </p>
            <NuxtLink class="rel__btn rel__btn--primario" :to="linkUpsellCompleta">
              Relatório completo · <span v-if="!upsellResolvido" style="visibility: hidden">{{ precoBRL(precoUpsellCompleta) }}</span><template v-else>{{ precoBRL(precoUpsellCompleta) }}</template>
            </NuxtLink>
          </section>

          <!-- Pedido acoplado (04/nov/2026): segunda placa por R$ 29,90. Foi para
               o fim do relatorio a pedido do Cesar (19/11/2026): primeiro o laudo,
               depois a oferta. O servidor decide se ha oferta (e-mail, 24 h, 1 uso). -->
          <OfertaSegundaPlaca v-if="token && !isCapacitor" :token="token" onde="relatorio" @oferta="bumpAtivo = $event" />

          <!-- Nova consulta: incentivo pra voltar depois de ver o relatorio
               pronto. So tela (mesmo tratamento do upsell da basica acima,
               .rel__card--up some na impressao: e conversa de produto, nao
               parte do laudo). -->
          <!-- Enquanto a segunda placa por R$ 29,90 vale (24 h), so ela aparece: a
               recompra e o card simples somem (Cesar, 19/11/2026). -->
          <template v-if="!bumpAtivo">
            <!-- Cupom de recompra (10% desde 20/out/2026, 7 dias, qualquer placa, pode compartilhar).
                 Opcao 1 do Cesar + botao de WhatsApp. Sem cupom (vencido ou
                 relatorio antigo): card simples. -->
            <section v-if="cupomCard" class="rel__card rel__card--up rel__recompra">
              <p class="rel__recompra-eyebrow">Vai ver outro carro?</p>
              <h2 class="rel__recompra-tit">Sua próxima consulta sai com {{ pctDoCupom(cupomCard) }}% de desconto</h2>
              <div class="rel__recompra-chip">
                <span ref="codigoCupomEl" class="rel__recompra-codigo">{{ cupomCard.codigo }}</span>
                <button type="button" class="rel__recompra-copiar" @click="copiarCupom">{{ cupomCopiado ? 'Copiado' : 'Copiar' }}</button>
              </div>
              <p class="rel__recompra-meta">{{ metaCupomRecompra(cupomCard) }}</p>
              <div class="rel__recompra-botoes">
                <NuxtLink class="rel__btn rel__btn--primario" to="/">Consultar outra placa</NuxtLink>
                <a class="rel__btn rel__btn--wa" :href="linkWhatsappRecompra(cupomCard)" target="_blank" rel="noopener" @click="cliqueWhatsappCupom">Enviar no WhatsApp</a>
              </div>
            </section>
            <section v-else class="rel__card rel__card--up rel__recompra">
              <h2 class="rel__recompra-tit">Precisa consultar outro veículo?</h2>
              <NuxtLink class="rel__btn rel__btn--primario" to="/">Consultar outra placa</NuxtLink>
            </section>
          </template>

          <footer class="rel__aut">
            <div v-if="qrSvg" class="rel__aut-qr" aria-hidden="true" v-html="qrSvg" />
            <div class="rel__aut-txt">
              <strong>Verificação de autenticidade</strong>
              <span>
                Aponte a câmera para o código ou acesse o endereço deste relatório para
                conferir o documento original.
              </span>
              <span class="rel__aut-id">Documento {{ numeroDoc }} · placa {{ data.placa }} · placacompleta.com.br</span>
            </div>
          </footer>

          <section v-if="data?.nfse" class="rel__nfse">
            <strong>Nota fiscal de serviço (NFS-e)</strong>
            <span v-if="data.nfse.status === 'cancelada'">
              Nota fiscal{{ data.nfse.numero ? ` nº ${data.nfse.numero}` : '' }} cancelada em {{ dataNfse(data.nfse.cancelada_em) }}.
            </span>
            <span v-else>
              Nota fiscal de serviço (NFS-e){{ data.nfse.numero ? ` nº ${data.nfse.numero},` : '' }} emitida em {{ dataNfse(data.nfse.emitida_em) }}, valor {{ valorNfse(data.nfse.valor_centavos) }}.
            </span>
            <a :href="data.nfse.pdf" target="_blank" rel="noopener">Baixar nota fiscal (PDF)</a>
          </section>

          <!-- so na impressao: marca d'agua e rodape corrido de cada folha -->
          <img src="/logo-horizontal-600.png" alt="" class="rel__print-marca" aria-hidden="true">
          <div class="rel__print-pe" aria-hidden="true">
            Relatório de Consulta Veicular · Documento {{ numeroDoc }} · placa {{ data.placa }} · verifique em placacompleta.com.br
          </div>
        </template>
      </template>
    </div>
  </div>
</template>

<style lang="scss" scoped>
// Mesma paleta e mesmas medidas da home v2 (guia HP).
$c-canvas: #ffffff;
$c-cloud: #f7f7f7;
$c-hair: #e8e8e8;
$c-ink: #1a1a1a;
$c-charcoal: #3d3d3d;
$c-graphite: #636363;
$c-blue: #1f6feb;
$c-blue-deep: #17539f;
$c-green: #1e9e4a;
$c-red: #d33a3a;
$c-slab: #0B1F3A;
$c-steel: #c2c2c2;
$fonte: 'Manrope', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;

.rel {
  // Escala de fonte do LAUDO (pedido do Cesar, 02/out: +10%). Um ponto so:
  // todo font-size deste arquivo e calc(Npx * var(--rel-fs)). Vale so com o
  // relatorio entregue na tela (rel__wrap--laudo); impressao volta a 1.
  --rel-fs: 1;
  .rel__wrap--laudo { --rel-fs: 1.1; }
  @media print { .rel__wrap--laudo { --rel-fs: 1; } }

  min-height: 100vh;
  background: $c-cloud;
  font-family: $fonte;
  color: $c-ink;
  line-height: 1.4;
  padding: 24px 16px 64px;

  &__wrap { max-width: 860px; margin: 0 auto; }
  &__doc-placa { display: none; }

  &__navband {
    background: $c-canvas;
    border-bottom: 1px solid $c-hair;
    margin: -24px -16px 24px;
    padding: 0 16px;
  }

  // Esta pagina nao decide NADA sobre o header: ele vem inteiro do parcial
  // global. Chegou a ter max-width de 860px pra casar com a coluna do
  // relatorio, mas nessa largura os cinco links quebravam em duas linhas e a
  // barra ia a 112px contra 80px da home.

  &__tipo-fora {
    display: block;
    font-size: calc(12px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: $c-graphite;
    margin-bottom: 12px;
  }

  &__tipo {
    font-size: calc(12px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: $c-graphite;
  }

  &__acoes { display: flex; gap: 8px; justify-content: flex-end; margin-bottom: 16px; }

  &__card {
    background: $c-canvas;
    border: 1px solid $c-hair;
    border-radius: 16px;
    padding: 20px;
    margin-bottom: 16px;

    &--centro {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
      text-align: center;
      padding: 32px 20px;
    }

    &--up { border-color: $c-blue; }
  }

  &__kick {
    font-size: calc(12px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: $c-graphite;
  }

  &__h {
    font-size: calc(clamp(22px, 3vw, 28px) * var(--rel-fs, 1));
    font-weight: 500;
    letter-spacing: 0;
    line-height: 1.1;
    margin: 0;
  }

  &__h2 {
    font-size: calc(11px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: $c-graphite;
    margin: 0 0 12px;
  }

  &__hint {
    font-size: calc(15px * var(--rel-fs, 1)); line-height: 1.45; color: $c-charcoal; margin: 0;
    strong { color: $c-ink; }
    &--erro { color: $c-red; margin-top: 12px; }
  }

  // ---- cabecalho de documento ----
  &__doc {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
    padding: 4px 2px 14px;
    border-bottom: 2px solid $c-slab;
  }

  &__doc-logo,
  &__doc-logo :deep(.placa-logo) { height: 48px; width: auto; flex-shrink: 0; }

  &__doc-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    text-align: right;
  }

  &__doc-titulo {
    font-size: calc(15px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: $c-slab;
  }

  &__doc-linha {
    font-size: calc(12.5px * var(--rel-fs, 1));
    color: $c-graphite;
  }

  // Faixa de entrega por e-mail: discreta de proposito. Ela nao pode competir
  // com o relatorio, que e o que a pessoa veio ver; e um servico oferecido, nao
  // um passo pendente.
  &__email {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    margin-bottom: 16px;
    padding: 12px 14px;
    border: 1px solid $c-hair;
    border-radius: 12px;
    background: $c-cloud;
  }

  &__email-txt {
    display: flex;
    flex-direction: column;
    min-width: 0;
    font-size: calc(13.5px * var(--rel-fs, 1));
    line-height: 1.4;

    strong { color: $c-ink; font-weight: 600; }
    span { color: $c-graphite; }
  }

  &__email-form {
    display: flex;
    gap: 8px;
    flex: 1 1 260px;
    min-width: 0;
  }

  &__email-input {
    flex: 1 1 auto;
    min-width: 0;
    padding: 8px 10px;
    border: 1px solid $c-steel;
    border-radius: 4px;
    font-family: inherit;
    font-size: calc(14px * var(--rel-fs, 1));
    color: $c-ink;
    background: $c-canvas;

    &:focus-visible { outline: 2px solid $c-blue; outline-offset: 1px; border-color: $c-blue; }
  }

  // Rotulo so pra leitor de tela: o campo tem placeholder e a frase ao lado ja
  // diz o que ele e. A classe global visually-hidden nao existe fora da home.
  &__sr {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  &__email-ok {
    margin: 0;
    font-size: calc(13.5px * var(--rel-fs, 1));
    line-height: 1.4;
    color: $c-ink;
  }

  &__doc-validade {
    margin: 8px 2px 0;
    font-size: calc(12.5px * var(--rel-fs, 1));
    color: $c-graphite;
  }

  &__atualizacao {
    margin-top: 12px;
    padding: 10px 14px;
    border: 1px solid $c-hair;
    border-radius: 12px;
    background: $c-cloud;
    font-size: calc(13.5px * var(--rel-fs, 1));
    line-height: 1.45;
    color: $c-graphite;

    p { margin: 0; }
    p + p { margin-top: 6px; }
    strong { color: $c-ink; font-weight: 600; }
  }

  @media (max-width: 640px) {
    &__doc { flex-direction: column; align-items: flex-start; }
    &__doc-meta { align-items: flex-start; text-align: left; }
  }

  &__parecer-rotulo {
    display: block;
    margin: 16px 0 6px;
    font-size: calc(11px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: $c-graphite;
  }

  &__nada {
    margin: 0;
    font-size: calc(14px * var(--rel-fs, 1));
    color: $c-charcoal;
  }

  // ---- verificacao de autenticidade ----
  &__recompra { display: flex; flex-direction: column; gap: 12px; }
  &__recompra-eyebrow {
    margin: 0;
    font-size: calc(11.5px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: $c-graphite;
  }
  &__recompra-tit {
    margin: 0;
    font-size: calc(19px * var(--rel-fs, 1));
    font-weight: 700;
    line-height: 1.3;
    color: $c-ink;
  }
  &__recompra-chip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    background: #eaf1ff;
    border: 1.5px dashed $c-blue;
    border-radius: 10px;
  }
  &__recompra-codigo {
    font-family: $font-mono;
    font-weight: 700;
    letter-spacing: 0.06em;
    font-size: calc(18px * var(--rel-fs, 1));
    color: $c-blue-deep;
    overflow-wrap: anywhere;
    user-select: all;
  }
  &__recompra-copiar {
    flex-shrink: 0;
    font-family: $fonte;
    font-size: calc(13px * var(--rel-fs, 1));
    font-weight: 600;
    background: $c-canvas;
    color: $c-blue-deep;
    border: 1px solid $c-blue;
    border-radius: 6px;
    padding: 6px 12px;
    min-height: 36px;
    cursor: pointer;
    &:focus-visible { outline: 2px solid $c-blue; outline-offset: 2px; }
  }
  &__recompra-meta { margin: 0; font-size: calc(13px * var(--rel-fs, 1)); color: $c-graphite; }
  &__recompra-botoes {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    .rel__btn { flex: 1 1 200px; }
  }

  &__aut {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-top: 8px;
    padding: 14px 16px;
    border: 1px solid $c-hair;
    border-radius: 4px;
    background: $c-canvas;
  }

  &__aut-qr {
    width: 76px;
    height: 76px;
    flex-shrink: 0;

    :deep(svg) { width: 100%; height: 100%; display: block; }
  }

  &__aut-txt {
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: calc(12.5px * var(--rel-fs, 1));
    line-height: 1.45;
    color: $c-graphite;

    strong {
      font-size: calc(11px * var(--rel-fs, 1));
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: $c-ink;
    }
  }

  &__aut-id { color: $c-charcoal; }

  &__nfse {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin-top: 8px;
    padding: 12px 16px;
    border: 1px solid $c-hair;
    border-radius: 4px;
    background: $c-canvas;
    font-size: calc(12.5px * var(--rel-fs, 1));
    line-height: 1.45;
    color: $c-graphite;

    strong {
      font-size: calc(11px * var(--rel-fs, 1));
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: $c-ink;
    }
    a { color: $c-charcoal; text-decoration: underline; }
  }

  // so existem no papel
  &__print-marca,
  &__print-pe { display: none; }

  // ---- veiculo + veredito ----
  &__veh {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-bottom: 16px;
    border-bottom: 1px solid $c-hair;

    // No celular os tres blocos nao cabem lado a lado: espremido, o nome do
    // veiculo quebrava palavra a palavra. A placa desce pra linha de baixo.
    @media (max-width: 640px) {
      flex-wrap: wrap;
    }
  }

  &__restr-topo {
    display: flex;
    gap: 10px;
    align-items: center;

    strong { color: $c-ink; font-weight: 600; }
  }

  &__restr-explica {
    margin: 6px 0 0;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-graphite;
  }

  // Tooltip dos indicadores: botao de foco de verdade, entao funciona por
  // hover no mouse e por toque/Tab no resto. O texto vem de data-dica via
  // content: attr(), sem JS.
  &__ind-glue { white-space: nowrap; }

  &__info {
    // Tooltip e coisa de ponteiro: no celular nao ha hover e o toque ja tem
    // dono (o cartao). O icone so existe do desktop pra cima.
    display: none;

    @media (min-width: 1024px) { display: inline-flex; }
    align-items: center;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    margin-left: 4px;
    padding: 0;
    border: 0;
    background: transparent;
    color: $c-steel;
    cursor: help;
    position: relative;
    vertical-align: middle;

    svg { width: 15px; height: 15px; display: block; }

    &:hover, &:focus { color: $c-graphite; }

    &::after {
      content: attr(data-dica);
      position: absolute;
      bottom: calc(100% + 8px);
      left: 50%;
      transform: translateX(-50%);
      width: max-content;
      max-width: min(220px, 58vw);
      padding: 8px 10px;
      border-radius: 4px;
      background: $c-slab;
      color: #fff;
      font-size: calc(11.5px * var(--rel-fs, 1));
      font-weight: 400;
      font-style: normal;
      line-height: 1.45;
      text-align: left;
      white-space: normal;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.12s ease;
      z-index: 30;
    }

    &::before {
      content: '';
      position: absolute;
      bottom: calc(100% + 3px);
      left: 50%;
      transform: translateX(-50%);
      border: 5px solid transparent;
      border-top-color: $c-slab;
      opacity: 0;
      transition: opacity 0.12s ease;
    }

    &:hover::after, &:focus::after,
    &:hover::before, &:focus::before { opacity: 1; }

    &:focus-visible { outline: 2px solid $c-blue; outline-offset: 2px; }
  }

  // Ocorrencias: cada uma e um bloco datado; a nota final orienta o que fazer.
  &__ocorr {
    padding: 12px 14px;
    border: 1px solid rgba(211, 58, 58, 0.35);
    background: #fdf1f1;
    border-radius: 4px;

    & + & { margin-top: 10px; }
  }

  &__ocorr-topo {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  &__ocorr-data {
    font-size: calc(13px * var(--rel-fs, 1));
    font-weight: 700;
    color: #8c2323;
    white-space: nowrap;
  }

  &__ocorr-det {
    margin: 8px 0 0;
    font-size: calc(14px * var(--rel-fs, 1));
    line-height: 1.45;
    color: $c-charcoal;
  }

  // ---- cartao do caso (roubo e furto) ----
  // O cabecalho colorido carrega o veredito; a tabela embaixo e a ficha das
  // datas. `break-inside: avoid` porque este relatorio e impresso e mostrado
  // pro vendedor, e um episodio partido em duas paginas perde o sentido.
  &__caso {
    border: 1px solid #e8e8e8;
    border-radius: 8px;
    overflow: hidden;
    break-inside: avoid;
    page-break-inside: avoid;

    & + & { margin-top: 14px; }
  }

  &__caso-hd {
    padding: 12px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;

    strong { font-size: calc(15px * var(--rel-fs, 1)); }

    small {
      display: block;
      font-size: calc(12px * var(--rel-fs, 1));
      font-weight: 600;
      color: $c-charcoal;
      margin-top: 2px;
    }

    &--ok { background: #eaf7ee; strong { color: #14622f; } }
    &--bad { background: #fdf1f1; strong { color: #a32020; } }
  }

  &__caso-tab {
    width: 100%;
    border-collapse: collapse;
    font-size: calc(13.5px * var(--rel-fs, 1));

    td {
      padding: 9px 14px;
      border-top: 1px solid #eee;
      vertical-align: top;
    }

    td:first-child {
      width: 44%;
      font-weight: 600;
      color: $c-graphite;
    }

    td:last-child {
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
  }

  // A etapa que falta e o que mantem o caso em aberto: ela precisa ser a
  // unica coisa vermelha da tabela.
  &__caso-linha--vazia td:last-child { color: #a32020; }

  &__caso-det {
    display: block;
    margin-top: 2px;
    font-size: calc(12.5px * var(--rel-fs, 1));
    font-weight: 600;
    color: $c-graphite;
  }

  &__ocorr-nota {
    margin: 12px 0 0;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-graphite;
  }

  // ---- historico de leilao ----
  // Regra visual: o NIVEL manda. Confirmado usa a mesma tinta de alerta dos
  // indicadores ruins (e fato); provavel usa ambar (pede conferencia);
  // possivel fica cinza, quase nota de rodape, porque pode ser outro carro.
  &__nivel {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    font-size: calc(11px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    padding: 4px 9px;
    border-radius: 4px;
    border: 1px solid;
  }
  &__nivel--confirmado { color: #a32020; border-color: rgba(211, 58, 58, 0.4); background: rgba(211, 58, 58, 0.08); }
  &__nivel--provavel { color: #8a5200; border-color: rgba(180, 83, 9, 0.4); background: rgba(180, 83, 9, 0.08); }
  &__nivel--possivel { color: $c-graphite; border-color: $c-hair; background: $c-cloud; }
  &__leilao.rel__leilao--possivel { background: $c-cloud; border-color: $c-hair; }
  &__leilao-possiveis-tit { margin: 14px 0 6px; font-size: calc(13.5px * var(--rel-fs, 1)); color: $c-graphite; }
  &__leilao-evid--aberto { margin-top: 8px; }

  &__leilao-resumo {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 0 14px;
    font-size: calc(14px * var(--rel-fs, 1));
    color: $c-charcoal;
  }

  &__leilao {
    border: 1px solid $c-hair;
    border-radius: 8px;
    padding: 14px;
    margin-bottom: 10px;

    &:last-of-type { margin-bottom: 0; }
  }

  &__leilao-topo {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 8px;
  }

  &__leilao-fonte { font-size: calc(15px * var(--rel-fs, 1)); font-weight: 600; color: $c-ink; }
  &__leilao-tipo { font-size: calc(12px * var(--rel-fs, 1)); color: $c-graphite; }

  &__leilao-det {
    margin: 0 0 4px;
    font-size: calc(14px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-charcoal;
  }

  // Contexto, nao alerta: explica por que o documento pode nao trazer isto,
  // em tom menor que a passagem em si.
  &__leilao-ctx {
    margin: 6px 0 4px;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.45;
    color: $c-graphite;
  }

  &__edital {
    margin: 10px 0 4px;
    padding: 10px 12px;
    border: 1px solid $c-hair;
    border-radius: 8px;
    background: $c-cloud;
  }

  &__edital-aviso {
    margin: 8px 0 0;
    font-size: calc(12.5px * var(--rel-fs, 1));
    line-height: 1.45;
    color: $c-graphite;
  }

  &__leilao-mais {
    margin-top: 6px;
    padding: 4px 0;
    background: none;
    border: 0;
    font: inherit;
    font-size: calc(13px * var(--rel-fs, 1));
    color: $c-blue;
    text-decoration: underline;
    cursor: pointer;

    &:focus-visible { outline: 2px solid $c-blue; outline-offset: 2px; }
  }

  // ---- termometro de gravidade ----
  // A cor vem pronta da API (verde/amarelo/laranja/vermelho/cinza) e e o sinal
  // mais rapido da secao: diz se a passagem foi sinistro feio, sinistro leve ou
  // so retomada de financiamento. Barra curta a esquerda + rotulo, pra ler de
  // relance sem depender so de cor (o texto diz a mesma coisa).
  // 18/out: chip com fundo na cor da gravidade (o rotulo pequeno passava batido).
  &__grav {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin: 2px 0 8px;
    padding: 7px 12px;
    border-radius: 999px;
    border: 1px solid currentColor;
    font-size: calc(15px * var(--rel-fs, 1));
    font-weight: 700;
  }
  &__grav-k { font-size: calc(11px * var(--rel-fs, 1)); font-weight: 700; letter-spacing: .05em; text-transform: uppercase; opacity: .8; }
  &__grav-explica {
    margin: 0 0 10px;
    padding: 8px 12px;
    border-left: 3px solid $c-steel;
    border-radius: 4px;
    background: #f6f7f9;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-charcoal;
  }
  &__grav-explica--amarelo { border-left-color: #e0a800; background: #fff8e1; }
  &__grav-explica--laranja { border-left-color: #e07a00; background: #fff1e3; }
  &__grav-explica--vermelho { border-left-color: $c-red; background: #fdecec; }
  &__grav-explica--verde { border-left-color: $c-green; background: #edf7ef; }

  &__grav-barra {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    flex-shrink: 0;
    background: $c-steel;
  }

  &__leilao-quem { margin: 6px 0 2px; }
  &__leilao-comit {
    margin: 0;
    font-size: calc(14px * var(--rel-fs, 1));
    font-weight: 600;
    color: $c-ink;
    span { font-weight: 500; color: $c-graphite; }
  }
  &__leilao-comit-frase {
    margin: 2px 0 0;
    font-size: calc(13px * var(--rel-fs, 1));
    color: $c-charcoal;
  }
  &__grav--verde { color: #14622f; background: #edf7ef; .rel__grav-barra { background: $c-green; } }
  &__grav--amarelo { color: #8a6100; background: #fff8e1; .rel__grav-barra { background: #e0a800; } }
  &__grav--laranja { color: #8a4b00; background: #fff1e3; .rel__grav-barra { background: #e07a00; } }
  &__grav--vermelho { color: #a32020; background: #fdecec; .rel__grav-barra { background: $c-red; } }
  &__grav--cinza { color: $c-graphite; background: #f3f4f6; .rel__grav-barra { background: $c-steel; } }
  // Notificacao para leilao: mesmo cartao da passagem, sem peso de alerta.
  &__notif-lista { margin-top: 12px; }
  &__leilao--notif { background: #f6f7f9; .rel__leilao-detalhes { margin-bottom: 10px; } }

  &__leilao-detalhes {
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;

    li {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      font-size: calc(13px * var(--rel-fs, 1));
      color: $c-graphite;
      // Rotulo numa linha so; o valor longo (km comparado) quebra a direita.
      > span:first-child { white-space: nowrap; flex-shrink: 0; }
      border-bottom: 1px dashed $c-hair;
      padding: 4px 0;

      &:last-child { border-bottom: 0; }
    }

    strong {
      font-weight: 600;
      color: $c-charcoal;
      text-align: right;
    }
  }

  &__leilao-toggle {
    display: inline-block;
    margin: 4px 0 8px;
    padding: 9px 14px;
    background: $c-cloud;
    border: 1px solid $c-hair;
    border-radius: 6px;
    font: inherit;
    font-size: calc(14px * var(--rel-fs, 1));
    font-weight: 600;
    color: $c-charcoal;
    cursor: pointer;

    &:hover { border-color: $c-steel; }
    &:focus-visible { outline: 2px solid $c-blue; outline-offset: 2px; }
  }

  &__leilao-evid {
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid $c-hair;
  }

  &__leilao-explica {
    margin: 0 0 10px;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-graphite;
  }

  &__leilao-sub {
    margin: 0 0 4px;
    font-size: calc(11px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: $c-graphite;
  }

  &__leilao-lista {
    list-style: none;
    margin: 0 0 10px;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;

    li {
      position: relative;
      padding-left: 16px;
      font-size: calc(13px * var(--rel-fs, 1));
      line-height: 1.45;
      color: $c-charcoal;

      &::before {
        content: '';
        position: absolute;
        left: 2px;
        top: 7px;
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: $c-green;
      }
    }

    &:last-child { margin-bottom: 0; }
  }

  &__leilao-lista--conflito li::before { background: $c-red; }

  // "Dados de dd/mm": bloco que veio do cache de outro dia.
  &__dados-de {
    margin: -4px 0 10px;
    font-size: calc(12px * var(--rel-fs, 1));
    color: $c-graphite;
  }

  &__leilao-base {
    margin: 0 0 12px;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-graphite;
  }

  &__bases { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  &__base { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 10px; font-size: calc(14.5px * var(--rel-fs, 1)); line-height: 1.45; }
  &__base-tag { flex-shrink: 0; font-size: calc(11.5px * var(--rel-fs, 1)); font-weight: 700; letter-spacing: .03em; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; border: 1px solid; }
  &__base--ok .rel__base-tag { color: #14622f; border-color: #b7dcc4; background: #edf7f1; }
  &__base--ok .rel__base-txt { color: #14622f; }
  &__base--cinza .rel__base-tag { color: $c-graphite; border-color: $c-hair; background: $c-cloud; }
  &__base--cinza .rel__base-txt { color: $c-graphite; }
  &__base--alerta .rel__base-tag { color: #8a1c1c; border-color: #f2c9c9; background: #fdf1f1; }
  &__base--alerta .rel__base-txt { color: #8a1c1c; font-weight: 600; }
  &__bases-nota { margin: 8px 0 0; font-size: calc(12px * var(--rel-fs, 1)); color: $c-graphite; }
  &__leilao-limpo {
    margin: 0;
    font-size: calc(15px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-charcoal;
  }

  &__leilao-fotos {
    border: 1px solid $c-hair;
    border-radius: 8px;
    padding: 14px;
    margin-top: 12px;
  }

  &__leilao-fotos-txt {
    margin: 0 0 12px;
    font-size: calc(14px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-charcoal;
  }

  &__lote {
    padding-top: 12px;
    border-top: 1px solid $c-hair;
    margin-top: 12px;

    &:first-of-type { border-top: 0; padding-top: 0; margin-top: 0; }
  }

  &__lote-fotos-busca {
    margin: 10px 0 4px;
    font-size: calc(14px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-graphite;
    font-style: italic;
  }
  &__lote-fotos {
    display: flex;
    gap: 8px;
    overflow-x: auto;
  }
  // Card do possivel: ate 4 fotos em grade (2 no celular, 4 no desktop).
  &__lote-fotos--possivel {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin: 10px 0 4px;
    overflow: visible;
    .rel__lote-foto { width: 100%; height: auto; aspect-ratio: 4 / 3; }
  }
  @media (min-width: 720px) { &__lote-fotos--possivel { grid-template-columns: repeat(4, minmax(0, 1fr)); } }

  &__lote-foto {
    width: 132px;
    height: 99px;
    object-fit: cover;
    border-radius: 6px;
    border: 1px solid $c-hair;
    display: block;
  }

  &__lote-det {
    margin: 8px 0 0;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.45;
    color: $c-graphite;
  }


  &__leilao-aviso {
    margin: 12px 0 0;
    font-size: calc(12px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-graphite;
  }

  // Faixa do licenciamento: mesmo vocabulario dos indicadores (verde bom,
  // ambar confira, vermelho problema), acima das colunas da ficha.
  &__lic {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border: 1px solid;
    border-radius: 4px;
    margin-bottom: 16px;
    font-size: calc(14px * var(--rel-fs, 1));
    line-height: 1.45;

    strong { font-weight: 700; }

    &--ok      { background: #eef9f1; border-color: rgba(30, 158, 74, 0.35); color: #14622f; }
    &--atencao { background: #fdf8ec; border-color: rgba(154, 100, 0, 0.35); color: #6d4a05; }
    &--alerta  { background: #fdf1f1; border-color: rgba(211, 58, 58, 0.35); color: #8c2323; }
  }

  &__lic-pill {
    font-size: calc(11px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    white-space: nowrap;
    padding: 3px 8px;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.75);
  }

  &__veh-txt {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;

    // No celular o texto exige largura minima de verdade: com min-width 0 ele
    // encolhia ate caber espremido ao lado da placa em vez de empurra-la pra
    // linha de baixo, e o nome quebrava palavra a palavra.
    @media (max-width: 640px) {
      min-width: 200px;
    }

    strong { font-size: calc(18px * var(--rel-fs, 1)); font-weight: 500; }
    span { font-size: calc(13.5px * var(--rel-fs, 1)); color: $c-graphite; }
  }

  // A mesma placa simulada do hero, em miniatura: o cliente reconhece o objeto
  // que digitou. Largura fixa porque o dimensionamento interno e por container
  // query, entao a proporcao se resolve sozinha a partir dela.
  // A placa e o identificador do laudo: 132px sumia ao lado do logo de 56px.
  // 190px poe os caracteres na mesma escala do nome do veiculo. No celular
  // encolhe, senao logo + placa nao deixam largura pro texto.
  //
  // A largura BASE (190px) agora vem da prop `width` do PlacaMercosul (style
  // inline no proprio componente) e nao mais desta classe: essa classe e o
  // CSS de escopo do PROPRIO PlacaMercosul (.cb-plate{width:100%}) ficavam
  // com a MESMA especificidade no elemento raiz (Vue funde a class externa
  // nele), entao quem vencia era so questao de qual chunk de CSS carregava
  // primeiro — causava o flash reportado (placa nascia grande, 460px, e so
  // encolhia quando o CSS da pagina terminava de carregar). Style inline
  // resolve isso de vez, sem depender de ordem de carga.
  //
  // O media query do celular PRECISA de !important: e a UNICA forma de uma
  // regra de classe vencer um style inline (que sempre tem prioridade maior
  // que qualquer classe, com ou sem !important do outro lado).
  &__placa-tag {
    @media (max-width: 640px) {
      width: 178px !important;
      // Sem recuo: a placa alinha na borda esquerda da propria linha. (Um
      // margin-left aqui perderia mesmo: .cb-plate.is-mini zera margin com
      // duas classes de especificidade.)
    }
  }

  // Valor e custo: tres numeros grandes lado a lado, mesma logica dos cartoes
  // de indicador, sem cor de destaque (o guia reserva o acento pra acao).
  &__valores {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 12px;
  }

  &__valor {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px 14px;
    border: 1px solid $c-hair;
    border-radius: 4px;
  }

  &__valor-k {
    font-size: calc(11px * var(--rel-fs, 1));
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: $c-graphite;
  }

  &__valor-v {
    font-size: calc(22px * var(--rel-fs, 1));
    font-weight: 500;
    line-height: 1;
    color: $c-ink;

    &--nl { font-size: calc(15px * var(--rel-fs, 1)); line-height: 1.3; color: $c-graphite; }
  }

  &__valor-nota {
    font-size: calc(12px * var(--rel-fs, 1));
    color: $c-graphite;
  }

  // Versao estimada (mesma familia): selo ao lado do modelo e a faixa.
  &__estimada-tag {
    display: inline-block;
    margin-left: 6px;
    padding: 1px 6px;
    border-radius: 999px;
    background: #fff4d6;
    color: #7a5600;
    font-size: calc(11px * var(--rel-fs, 1));
    font-weight: 600;
    vertical-align: 1px;
  }

  &__faixa { color: $c-ink; font-weight: 500; }

  &__dep {
    margin-top: 20px;
  }

  &__dep-nota {
    margin: 6px 0 0;
    font-size: calc(13px * var(--rel-fs, 1));
    color: $c-charcoal;
    font-style: italic;
  }

  &__dep-txt {
    margin-top: 10px;
    font-size: calc(13px * var(--rel-fs, 1));
    color: $c-charcoal;
  }

  &__fipe-incerta {
    border: 1px solid rgba(180, 83, 9, 0.35);
    background: #fdf8ec;
    border-radius: 8px;
    padding: 14px;
    margin-bottom: 16px;
  }

  &__fipe-incerta-tit {
    margin: 0 0 6px;
    font-size: calc(15px * var(--rel-fs, 1));
    font-weight: 700;
    color: #8a5200;
  }

  &__fipe-incerta-txt {
    margin: 0;
    font-size: calc(14px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-charcoal;
  }

  &__cambio {
    margin: 4px 0 18px;
    padding: 16px;
    border: 1px solid $c-hair;
    border-radius: 12px;
    background: #f7f9fc;
  }
  &__cambio-tit { margin: 0 0 4px; font-weight: 700; font-size: calc(16px * var(--rel-fs, 1)); color: $c-ink; }
  &__cambio-txt { margin: 0 0 12px; font-size: calc(13.5px * var(--rel-fs, 1)); color: $c-graphite; line-height: 1.5; }
  &__cambio-ops { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  &__cambio-op {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-height: 64px;
    min-width: 0;
    box-sizing: border-box;
    padding: 12px 14px;
    border: 1.5px solid #1f6feb;
    border-radius: 10px;
    background: #fff;
    color: $c-ink;
    font: inherit;
    text-align: left;
    cursor: pointer;

    span { font-size: calc(13px * var(--rel-fs, 1)); color: $c-graphite; }
    strong { font-size: calc(18px * var(--rel-fs, 1)); font-variant-numeric: tabular-nums; }
    small { font-size: 12px; color: #1f6feb; }
    &:disabled { opacity: .6; cursor: wait; }
    &:focus-visible { outline: 2px solid #1f6feb; outline-offset: 2px; }
  }
  &__cambio-erro { margin: 10px 0 0; font-size: 13px; color: #b42318; }
  &__cambio-trocar {
    background: none; border: 0; padding: 0; margin-left: 4px;
    color: #1f6feb; font: inherit; text-decoration: underline; cursor: pointer;
  }

  &__fipe-ambiguo {
    margin-top: 20px;
  }

  &__fipe-ambiguo-txt {
    margin: 6px 0 10px;
    font-size: calc(13px * var(--rel-fs, 1));
    color: $c-charcoal;
  }

  &__veredito {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    margin-top: 16px;
    padding: 12px 14px;
    border-radius: 8px;
    border: 1px solid;
    font-size: calc(14px * var(--rel-fs, 1));
    line-height: 1.4;

    svg { width: 20px; height: 20px; flex-shrink: 0; margin-top: 1px; }
    strong { display: block; font-weight: 700; }

    &--alerta { background: #fdf5e6; border-color: #e6c07a; color: #9a6400; strong { color: #7a4d00; } }
    &--ok { background: #edf7f1; border-color: #c3e4d1; color: #1b6b3a; strong { color: #14522c; } }
  }

  // ---- indicadores ----
  &__inds {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 8px;
  }

  // Quieto quando esta bem, alto quando nao esta: doze caixas verdes gritando
  // deixavam o problema sem contraste. O ok e neutro com ponto verde; so o
  // problema ganha fundo e borda de cor.
  &__ind {
    border: 1px solid $c-hair;
    border-radius: 4px;
    padding: 10px 12px;
    background: $c-canvas;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  &__ind-lab { font-size: calc(11.5px * var(--rel-fs, 1)); color: $c-graphite; }

  &__ind-val {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: calc(12px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.03em;

    &::before {
      content: '';
      width: 7px;
      height: 7px;
      border-radius: 50%;
      flex-shrink: 0;
    }
  }

  // ---- linha do tempo do veiculo ----
  &__tempo-sub { margin: 0 0 10px; font-size: calc(13px * var(--rel-fs, 1)); color: #555; }
  &__tempo { list-style: none; margin: 0; padding: 0; }
  &__tempo-item {
    display: grid;
    grid-template-columns: 86px 18px 1fr;
    gap: 8px;
    align-items: start;
    position: relative;
    padding: 0 0 12px;
    break-inside: avoid;
  }
  &__tempo-item:not(:last-child)::after {
    content: '';
    position: absolute;
    left: calc(86px + 8px + 8px);
    top: 14px;
    bottom: -2px;
    width: 2px;
    background: #e3e6ea;
  }
  &__tempo-quando { font-size: calc(12.5px * var(--rel-fs, 1)); color: #555; text-align: right; padding-top: 1px; font-variant-numeric: tabular-nums; }
  &__tempo-ponto { width: 12px; height: 12px; margin: 3px 0 0 3px; border-radius: 50%; background: #9aa4b2; position: relative; z-index: 1; }
  &__tempo-txt { min-width: 0; font-size: calc(13.5px * var(--rel-fs, 1)); line-height: 1.35; }
  &__tempo-txt b { display: block; font-weight: 600; color: #1a1a1a; }
  &__tempo-txt small { display: block; color: #555; font-size: calc(12.5px * var(--rel-fs, 1)); }
  &__tempo-ver { color: #1f5fbf !important; }
  &__tempo-item--alerta .rel__tempo-ponto { background: #c62828; }
  &__tempo-item--alerta b { color: #a01d1d; }
  &__tempo-item--atencao .rel__tempo-ponto { background: #d98a00; }
  &__tempo-item--ok .rel__tempo-ponto { background: #1f8a4c; }

  // ---- checklist de vistoria e transferencia ----
  &__check-sub { margin: 0 0 12px; font-size: calc(13px * var(--rel-fs, 1)); color: #555; }
  &__check-papel { display: none; }
  &__check-cols { display: grid; grid-template-columns: 1fr; gap: 16px; }
  @media (min-width: 900px) { &__check-cols { grid-template-columns: 1fr 1fr; gap: 24px; } }
  &__check-h3 { margin: 0 0 8px; font-size: calc(14px * var(--rel-fs, 1)); font-weight: 700; color: #1a1a1a; }
  &__check-lista { list-style: none; margin: 0; padding: 0; }
  &__check-lista li {
    border-bottom: 1px solid #eef0f3;
    font-size: calc(13.5px * var(--rel-fs, 1)); line-height: 1.4; color: #222;
    break-inside: avoid;
  }
  // Label inteira clicavel e area de toque grande (min. 44 px) no celular.
  &__check-label { display: grid; grid-template-columns: 22px 1fr; gap: 10px; align-items: start; padding: 10px 0; min-height: 44px; cursor: pointer; }
  &__check-input { width: 20px; height: 20px; margin: 1px 0 0; accent-color: #1f8a4c; cursor: pointer; }
  &__check-input:focus-visible { outline: 2px solid #1f5fbf; outline-offset: 2px; }
  &__check-item--ok span { color: #555; }
  &__check-cont { margin: -4px 0 12px; font-size: calc(13px * var(--rel-fs, 1)); font-weight: 700; color: #1f8a4c; }
  &__check-erro { margin: 10px 0 0; font-size: calc(12.5px * var(--rel-fs, 1)); color: #a01d1d; }
  &__check-lista li:last-child { border-bottom: 0; }
  &__check-item--rel { background: #fff8e6; margin: 0 -8px; padding-left: 8px !important; padding-right: 8px !important; border-radius: 6px; }
  &__check-item--rel .rel__check-input { accent-color: #b26b00; }
  &__check-tag { display: block; font-size: calc(11px * var(--rel-fs, 1)); font-weight: 700; letter-spacing: .03em; text-transform: uppercase; color: #a86a00; margin-bottom: 1px; }
  @media print {
    &__check-cols { grid-template-columns: 1fr 1fr; gap: 18px; }
    // A caixa sai na impressao como esta na tela (marcada ou nao).
    &__check-input { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    &__check-label { min-height: 0; padding: 6px 0; }
  }

  // ---- custo de 12 meses ----
  &__c12 { margin: 16px 0 0; padding: 14px; border: 1px solid #e3e6ea; border-radius: 12px; background: #fafbfc; break-inside: avoid; }
  &__c12-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  &__c12-tag { font-size: calc(11px * var(--rel-fs, 1)); font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: #6b5200; background: #fff3cd; border-radius: 999px; padding: 2px 8px; white-space: nowrap; }
  &__c12-num { margin: 8px 0 10px; font-size: calc(14px * var(--rel-fs, 1)); color: #333; }
  &__c12-num strong { font-size: calc(24px * var(--rel-fs, 1)); color: #111; }
  &__c12-num span { color: #666; white-space: nowrap; }
  &__c12-lista { list-style: none; margin: 0; padding: 0; }
  &__c12-lista li { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 7px 0; border-top: 1px solid #eceef1; font-size: calc(13.5px * var(--rel-fs, 1)); }
  &__c12-k { min-width: 0; color: #222; }
  &__c12-k small { display: block; color: #666; font-size: calc(12px * var(--rel-fs, 1)); }
  &__c12-v { white-space: nowrap; font-weight: 600; font-variant-numeric: tabular-nums; }
  &__c12-nota { margin: 8px 0 0; font-size: calc(12px * var(--rel-fs, 1)); color: #666; line-height: 1.45; }

  // ---- variacao da FIPE em 12/24 meses (13a) ----
  &__var { display: grid; grid-template-columns: 1fr; gap: 8px; margin: 8px 0 10px; }
  @media (min-width: 640px) { &__var { grid-template-columns: 1fr 1fr; } }
  &__var-item { border: 1px solid #e3e6ea; border-radius: 10px; padding: 10px 12px; background: #fff; break-inside: avoid; }
  &__var-k { display: block; font-size: calc(11.5px * var(--rel-fs, 1)); font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: #666; }
  &__var-v { display: block; margin-top: 2px; font-size: calc(15px * var(--rel-fs, 1)); font-weight: 700; color: #1a1a1a; }
  &__var-item--queda .rel__var-v { color: #a01d1d; }
  &__var-item--alta .rel__var-v { color: #14622f; }
  &__var-n { display: block; margin-top: 2px; font-size: calc(12px * var(--rel-fs, 1)); color: #666; }
  &__var-toggle { margin: 6px 0 0; padding: 0; border: 0; background: none; color: #1f5fbf; font: inherit; font-size: calc(13px * var(--rel-fs, 1)); cursor: pointer; text-decoration: underline; }
  @media print { &__var-toggle { display: none; } }

  // ---- leilao: campos do Relatorio 2.0 ----
  &__leilao-recorr { margin: 6px 0 10px; padding: 8px 12px; border-left: 3px solid #c62828; background: #fdf1f1; color: #8a1c1c; font-weight: 600; font-size: calc(13.5px * var(--rel-fs, 1)); border-radius: 4px; }
  &__leilao-origem, &__leilao-desf, &__leilao-jud, &__leilao-lote { margin: 6px 0 0; font-size: calc(13px * var(--rel-fs, 1)); color: #333; }
  &__leilao-origem span, &__leilao-desf span { color: #666; }
  &__leilao-jud a, &__leilao-lote a { color: #1f5fbf; }
  &__leilao-alertas { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  &__leilao-alertas li { padding: 3px 9px; border-radius: 999px; background: #fff3cd; color: #6b4e00; font-size: calc(12px * var(--rel-fs, 1)); font-weight: 600; }

  // ---- revenda de frota ----
  &__frota-sub { margin: 0 0 10px; font-size: calc(13px * var(--rel-fs, 1)); color: #555; }
  &__frota { border: 1px solid #e3e6ea; border-radius: 12px; padding: 12px 14px; margin: 0 0 10px; background: #fafbfc; break-inside: avoid; }
  &__frota-topo { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; }
  &__frota-fonte { font-weight: 700; font-size: calc(14px * var(--rel-fs, 1)); color: #1a1a1a; }
  &__frota-data { font-size: calc(12.5px * var(--rel-fs, 1)); color: #666; }
  &__frota-dados { list-style: none; margin: 8px 0 0; padding: 0; }
  &__frota-dados li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-top: 1px solid #eceef1; font-size: calc(13.5px * var(--rel-fs, 1)); }
  &__frota-dados li span { color: #666; }
  &__frota-dados li strong { font-weight: 600; text-align: right; }
  &__frota-link { margin: 8px 0 0; font-size: calc(13px * var(--rel-fs, 1)); }
  &__frota-link a { color: #1f5fbf; }
  &__frota-nota { margin: 8px 0 0; font-size: calc(12px * var(--rel-fs, 1)); color: #666; }

  // ---- recall pendente (Opcao 1 "Alerta classico") ----
  // Cartao vermelho com icone, titulo, subtitulo da campanha, corpo com o
  // componente em negrito + descricao, e a linha verde do reparo gratuito.
  &__recall {
    margin: 14px 0 0;
    padding: 14px;
    border: 1px solid #f2c9c9;
    background: #fdf1f1;
    border-radius: 12px;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  // Recall associado (hook positivo, nada pendente hoje): neutro, nem alerta nem "resolvido".
  &__recall--assoc {
    border-color: #cfd9ec;
    background: #f3f6fb;

    .rel__recall-ic { background: #3a5a99; }
    .rel__recall-tit { color: #1f3a6b; }
    .rel__recall-sub { color: #44597f; }
    // Situacao: "confirme", nao "resolvido" (o verde do foot padrao sugeriria feito).
    .rel__recall-foot { color: #7a5200; background: #fff4dc; }
  }

  // ---- recall nos EUA (informativo, colapsado; neutro, nao e alerta) ----
  &__recall--eua {
    border-color: #dfe5ee;
    background: #f6f8fb;

    .rel__recall-ic { background: #5b6b82; }
    .rel__recall-tit { color: #2b3a50; font-size: calc(14px * var(--rel-fs, 1)); }
    .rel__recall-sub { color: #55657d; }
    > summary { list-style: none; cursor: pointer; flex-wrap: wrap; }
    > summary::-webkit-details-marker { display: none; }
    > summary > div:nth-child(2) { flex: 1 1 0; min-width: 0; }
    > summary::after { content: 'ver campanhas'; flex-basis: 100%; padding-left: 44px; font-size: calc(12.5px * var(--rel-fs, 1)); color: #1f5fbf; }
    &[open] > summary::after { content: 'ocultar'; }
  }
  @media (min-width: 700px) { &__recall--eua > summary::after { flex-basis: auto; padding-left: 0; margin-left: auto; white-space: nowrap; } }
  &__recall-eua-det { margin-top: 4px; font-size: calc(12.5px * var(--rel-fs, 1)); }
  &__recall-eua-det summary { cursor: pointer; color: #1f5fbf; }
  &__recall-eua-det p { margin: 4px 0 0; color: #444; }
  @media print { &__recall--eua > summary::after { content: none; } }

  &__recall--ok {
    border-color: #cfe8d6;
    background: #f1faf3;

    .rel__recall-ic { background: #1f8a4c; }
    .rel__recall-tit { color: #14622f; }
    .rel__recall-sub { color: #2f6b45; }
  }

  &__multas-k3fonte { display: block; font-size: calc(11px * var(--rel-fs, 1)); color: #777; }

  &__recall-lista { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 8px; }
  &__recall-item { background: rgba(255, 255, 255, 0.7); border-radius: 8px; padding: 8px 10px; }
  &__recall-item-top { display: flex; justify-content: space-between; gap: 10px; font-size: calc(13.5px * var(--rel-fs, 1)); color: #1a1a1a; }
  &__recall-item-det { margin: 6px 0 0; font-size: calc(13px * var(--rel-fs, 1)); line-height: 1.45; color: #2a2a2a; }
  &__recall-item-det span { font-weight: 700; }
  &__recall-grupo { margin-top: 6px; font-size: calc(13px * var(--rel-fs, 1)); }
  &__recall-grupo summary { cursor: pointer; color: #1d4ed8; font-weight: 600; }
  &__recall-grupo ul { margin: 6px 0 0; padding-left: 18px; }
  &__recall-grupo li { margin: 2px 0; }
  &__recall-grupo small { color: #6b7280; }
  // Folded long texts (24/11/2026): same look as the group list; the description
  // inside sits as close to the summary as the risk lines do.
  &__recall-details > .rel__recall-body { margin-top: 6px; }
  &__recall-item-meta { margin: 3px 0 0; font-size: calc(12px * var(--rel-fs, 1)); color: #555; }
  &__recall-st--pend { color: #a32020; white-space: nowrap; }
  &__recall-st--ok { color: #14622f; white-space: nowrap; }

  &__recall-top {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  &__recall-ic {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: #d33a3a;
    color: #fff;
    display: grid;
    place-items: center;
    font-weight: 800;
    font-size: calc(18px * var(--rel-fs, 1));
    flex: 0 0 auto;
  }

  &__recall-tit {
    margin: 0;
    font-size: calc(15px * var(--rel-fs, 1));
    font-weight: 800;
    color: #a32020;
  }

  &__recall-sub {
    margin: 1px 0 0;
    font-size: calc(12px * var(--rel-fs, 1));
    color: #8a3030;

    &--item {
      margin-top: 11px;
      font-weight: 700;
    }
  }

  &__recall-body {
    margin: 11px 0 0;
    font-size: calc(13.5px * var(--rel-fs, 1));
    line-height: 1.5;
    color: #3d3d3d;

    b { color: #1a1a1a; }
  }

  &__recall-foot {
    margin: 11px 0 0;
    font-size: calc(12.5px * var(--rel-fs, 1));
    color: #14622f;
    background: #eaf7ee;
    border-radius: 8px;
    padding: 8px 10px;
    font-weight: 600;
  }

  // ---- multas / débitos e restrições (SP) ----
  // ---- multas e débitos (Total grande) + quilometragem (Extrato) ----
  &__multas {
    margin: 14px 0 0;
    padding: 14px;
    border: 1px solid #dfe3ea;
    background: #f7f8fa;
    border-radius: 12px;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  &__multas-top { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; }
  &__multas-ic {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: #2b3a50;
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  &__multas-tit {
    margin: 0;
    font-size: calc(16.5px * var(--rel-fs, 1));
    font-weight: 800;
    color: #2b3a50;
  }
  &__multas-top &__multas-proc { margin: 2px 0 0; font-size: calc(13px * var(--rel-fs, 1)); color: #55657d; }
  &__multas-corpo { background: #fff; border-radius: 10px; padding: 12px 14px; }
  &__multas-fonte { padding-bottom: 10px; margin-bottom: 10px; border-bottom: 1px solid #eef0f3; }
  &__multas-fonte .rel__multas-nota { margin: 4px 0 0; }
  &__multas-st-bloq { color: #8a5a00 !important; font-weight: 800; }
  &__multas-foot {
    margin: 12px 0 0;
    padding: 12px 14px;
    border-radius: 10px;
    background: #fff4dc;
    color: #7a5200;
    font-size: calc(14px * var(--rel-fs, 1));
    font-weight: 600;
    line-height: 1.45;
  }

  // cartao "Para regularizar" + breakdown
  &__multas-cap {
    background: #fdf1f1;
    border-radius: 10px;
    padding: 12px 14px;
    text-align: center;
    margin-bottom: 12px;

    span {
      display: block;
      font-size: calc(11px * var(--rel-fs, 1));
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #8a3030;
      font-weight: 700;
    }
    b {
      font-size: calc(28px * var(--rel-fs, 1));
      font-weight: 800;
      color: #a32020;
      font-variant-numeric: tabular-nums;
    }
  }

  &__multas-bd { display: grid; gap: 7px; }

  &__multas-r {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: calc(13px * var(--rel-fs, 1));

    span { color: #3d3d3d; }
    b { font-variant-numeric: tabular-nums; color: #1a1a1a; text-align: right; }
  }

  &__multas-r--texto { flex-direction: column; gap: 4px; }
  &__multas-rtexto {
    margin: 0;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.5;
    color: #1a1a1a;
  }

  &__multas-ok { color: #14622f !important; font-weight: 700; }
  // "valor original R$ X" embaixo do valor atualizado pelo DETRAN.
  &__multas-rnota {
    display: block;
    font-size: calc(11.5px * var(--rel-fs, 1));
    font-weight: 400;
    color: #636363;
    text-align: right;
  }

  // total embaixo da lista de IPVA por exercicio
  &__multas-ipvatotal {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid #e5e7eb;
    b { font-weight: 800; }
  }

  &__multas-sub {
    margin: 16px 0 8px;
    font-size: calc(11px * var(--rel-fs, 1));
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #6b7280;
  }

  // lista de multas em aberto (uma a uma)
  &__multas-itens { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
  &__multas-item {
    padding: 10px 12px;
    background: #fafafa;
    border: 1px solid #eee;
    border-radius: 8px;
  }
  &__multas-item-top {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.35;

    span { color: #1a1a1a; font-weight: 600; }
    b { color: #a32020; white-space: nowrap; }
    // Multa sem valor definido (autuacao em andamento): texto, nao R$ 0,00.
    b.rel__multas-sem-valor { color: #6b7280; font-weight: 500; white-space: normal; text-align: right; }
    b.rel__autuacao-tag { white-space: nowrap; flex-shrink: 0; }
  }
  &__multas-st-alerta { color: #a32020 !important; font-weight: 700; }
  &__efeito { display: block; margin-top: 2px; font-size: calc(12px * var(--rel-fs, 1)); color: #6b4e00; font-weight: 600; }
  &__multas-proc { margin: -2px 0 8px; font-size: calc(11.5px * var(--rel-fs, 1)); color: #6b7280; }
  &__multas-item-meta { margin: 4px 0 0; font-size: calc(12px * var(--rel-fs, 1)); line-height: 1.4; color: #6b7280; }

  // restricoes do DETRAN
  &__multas-restr {
    list-style: none; margin: 0; padding: 0; display: grid; gap: 6px;
    font-size: calc(13px * var(--rel-fs, 1)); line-height: 1.4; color: #1a1a1a;

    b { color: #6b7280; }

    // Baixa do gravame: verde neutro, nao e restricao.
    &--baixa {
      margin-top: 8px;
      padding: 8px 10px;
      background: #eef7f1;
      border: 1px solid #cfe7d8;
      border-radius: 8px;
      b { color: #14622f; }
    }
  }
  &__baixa-txt { display: block; margin-top: 3px; color: #2f4a3a; }
  &__baixa-diverg { display: block; margin-top: 3px; color: #8a5a00; font-weight: 600; }

  // extrato de quilometragem
  &__multas-k3 {
    width: 100%;
    border-collapse: collapse;
    font-size: calc(13px * var(--rel-fs, 1));

    td { padding: 8px 4px; border-top: 1px solid #f0f1f3; }
    tr:first-child td { border-top: 0; }
  }

  &__multas-k3head td {
    font-size: calc(10.5px * var(--rel-fs, 1));
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #9098a3;
    font-weight: 700;
    border: 0 !important;
    padding-bottom: 2px;
  }

  &__multas-k3km {
    text-align: right;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
  }

  &__multas-k3dl {
    text-align: right;
    color: #14622f;
    font-weight: 700;
    font-size: calc(12px * var(--rel-fs, 1));
    font-variant-numeric: tabular-nums;
    width: 74px;
  }

  // leitura que caiu (km menor que a anterior): destaca vermelho
  &__multas-k3caiu {
    td, .rel__multas-k3km { color: #a32020; }
    .rel__multas-k3dl { color: #a32020; }
  }

  &__multas-kmok {
    margin: 10px 0 0;
    font-size: calc(12.5px * var(--rel-fs, 1));
    color: #3d3d3d;

    b { color: #1a1a1a; }
  }

  &__multas-kmalerta {
    margin: 10px 0 0;
    padding: 8px 10px;
    font-size: calc(12.5px * var(--rel-fs, 1));
    line-height: 1.5;
    font-weight: 600;
    color: #a32020;
    background: #fbe3e3;
    border-radius: 8px;
  }

  &__multas-nota {
    margin: 6px 0 0;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-graphite;
  }

  &__ind-nota {
    font-size: calc(12px * var(--rel-fs, 1));
    line-height: 1.5;
    color: #636363;
    margin: 12px 0 0;
  }

  // Terceiro estado: aceso, mas sem afirmar problema. Nasceu do indicio
  // "possivel" de leilao, que pode ser outro carro do mesmo modelo: pintar de
  // verde esconderia o achado, e de vermelho condenaria o veiculo por
  // semelhanca.
  &__ind--atencao {
    border-color: rgba(180, 83, 9, 0.35);
    // Mesmo bege de atencao do parecer e do aviso "pode ja ter sido atendido".
    background: #fdf5e6;
    .rel__ind-val { color: #8a5200; &::before { background: #e0a800; } }
  }

  // Quarto estado, cinza: notificacao para leilao. Existe o registro, mas ele
  // nao afirma leilao nem condicao do veiculo.
  &__ind--neutro .rel__ind-val { color: $c-graphite; &::before { background: $c-steel; } }

  &__ind--ok .rel__ind-val { color: #14622f; &::before { background: $c-green; } }

  &__ind--bad {
    background: #fdf1f1;
    border-color: rgba(211, 58, 58, 0.35);
    .rel__ind-val { color: $c-red; &::before { background: $c-red; } }
  }

  // ---- restricoes ----
  &__restr {
    padding: 10px 0;
    border-bottom: 1px solid $c-hair;
    font-size: calc(14px * var(--rel-fs, 1));
    line-height: 1.4;
    color: $c-charcoal;

    &:last-child { border-bottom: 0; }
  }

  &__renave {
    margin-top: 6px;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.5;
    color: $c-graphite;
    p { margin: 4px 0 0; }
    ul { margin: 4px 0 0; padding-left: 18px; }
    li { margin-top: 4px; }
  }
  &__renave-tit { display: block; color: $c-charcoal; }
  &__renave-conf { font-weight: 600; }

  &__tag {
    font-size: calc(10.5px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    background: #fdeeec;
    color: $c-red;
    border-radius: 4px;
    padding: 3px 7px;
    white-space: nowrap;
    flex-shrink: 0;

    // No cartao do caso a tag e o veredito em uma palavra, entao ela segue a
    // cor do cabecalho em vez do vermelho padrao de restricao.
    &--ok { background: #d7efdf; color: #14622f; }
    &--bad { background: #fdeeec; color: #a32020; }
    // Item informativo (principal condutor): neutro, nao e alerta nem "ok".
    &--info { background: #e8eef7; color: #2b4a75; }
    // Anotacao no cadastro: cinza, sem alarme.
    &--anot { background: #eceef1; color: #4a5260; }
  }

  // Anotacoes no cadastro: bloco neutro (cinza), separado das restricoes.
  &__anot {
    margin-top: 14px;
    padding: 10px 14px;
    background: #f5f6f8;
    border: 1px solid #e1e4e9;
    border-radius: 8px;
  }
  &__anot-tit {
    margin: 0 0 2px;
    font-size: calc(12px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #4a5260;
  }

  // ---- ficha ----
  // Duas colunas EXPLICITAS (flex), nao mais grid: grid alinha as row-tracks
  // entre colunas (linha vira a altura do bloco mais alto), deixando buraco
  // branco sob um bloco curto ate o vizinho da linha terminar. Cada coluna
  // aqui e independente — os blocos dela empacotam colados.
  &__ficha {
    display: flex;
    gap: 28px;
    align-items: flex-start;

    @media (max-width: 640px) { flex-direction: column; gap: 20px; }
  }

  &__ficha-col {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  &__sub {
    display: block;
    font-size: calc(10.5px * var(--rel-fs, 1));
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: $c-blue;
    border-bottom: 1px solid $c-blue;
    padding-bottom: 6px;
    margin-bottom: 4px;
  }

  // Frase da fabrica, acima da tabela de origem do chassi. Uma linha, tom de
  // texto normal: e informacao boa de ler, nao alerta.
  &__ficha-nota {
    margin: 0 0 4px;
    font-size: calc(13px * var(--rel-fs, 1));
    line-height: 1.45;
    color: $c-ink;
  }

  &__tab {
    width: 100%;
    border-collapse: collapse;

    td { padding: 8px 0; border-bottom: 1px solid $c-hair; font-size: calc(13.5px * var(--rel-fs, 1)); }
    td:first-child { color: $c-graphite; width: 48%; }
    td:last-child { font-weight: 500; text-align: right; word-break: break-word; }
    tr:last-child td { border-bottom: 0; }
  }

  // ---- retomada do Pix ----
  &__resumo {
    width: 100%;
    max-width: 380px;
    display: flex;
    flex-direction: column;
    border: 1px solid $c-hair;
    border-radius: 8px;
    overflow: hidden;
  }

  &__resumo-linha {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 14px;
    border-bottom: 1px solid $c-hair;
    font-size: calc(14px * var(--rel-fs, 1));
    color: $c-graphite;

    &:last-child { border-bottom: 0; }
    strong { font-size: calc(15px * var(--rel-fs, 1)); font-weight: 500; color: $c-ink; }

    &--total { background: $c-cloud; strong { font-size: calc(20px * var(--rel-fs, 1)); } }
  }

  &__placa-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 12px 20px;
    border: 2px solid $c-ink;
    border-radius: 8px;

    span { font-size: calc(12px * var(--rel-fs, 1)); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: $c-graphite; }
    strong { font-size: calc(28px * var(--rel-fs, 1)); font-weight: 800; letter-spacing: 0.12em; }
  }

  &__qr {
    width: 200px;
    height: 200px;
    border: 1px solid $c-hair;
    border-radius: 8px;
    background: #fff;
  }

  &__brcode {
    width: 100%;
    max-width: 420px;
    font-size: calc(11px * var(--rel-fs, 1));
    line-height: 1.4;
    color: $c-graphite;
    word-break: break-all;
    background: $c-cloud;
    border: 1px solid $c-hair;
    border-radius: 8px;
    padding: 10px;
    margin: 0;
    text-align: left;
  }

  &__espera { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 6px; text-align: left; font-size: calc(14px * var(--rel-fs, 1)); }
  &__espera-ok { color: #14622f; }
  &__espera-ativa { font-weight: 700; }
  &__espera-depois { color: $c-graphite; }

  &__barra { width: 100%; max-width: 320px; height: 4px; border-radius: 999px; background: $c-hair; overflow: hidden; }
  &__barra-fill {
    height: 100%;
    width: 40%;
    border-radius: 999px;
    background: $c-blue;
    animation: rel-desliza 1.1s ease-in-out infinite;
  }
  @keyframes rel-desliza {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(350%); }
  }

  // ---- botoes ----
  &__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    padding: 12px 24px;
    font-family: $fonte;
    font-size: calc(14px * var(--rel-fs, 1));
    font-weight: 600;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    color: $c-ink;
    background: $c-canvas;
    border: 1px solid $c-ink;
    border-radius: 4px;
    text-decoration: none;
    cursor: pointer;

    &:hover { background: $c-cloud; }
    &:focus-visible { outline: 2px solid $c-blue; outline-offset: 2px; }

    &--primario {
      background: $c-blue;
      border-color: $c-blue;
      color: #fff;
      &:hover { background: $c-blue-deep; border-color: $c-blue-deep; }
    }

    &--wa {
      background: #1f9d55;
      border-color: #1f9d55;
      color: #fff;
      &:hover { background: #17824a; border-color: #17824a; }
    }

    &--mini { min-height: 40px; padding: 8px 16px; font-size: calc(13px * var(--rel-fs, 1)); }
  }

  &__rodape { font-size: calc(12px * var(--rel-fs, 1)); color: $c-graphite; text-align: center; margin: 20px 0 0; }
}

// Impressao (Cesar, 20/out/2026): o relatorio e um documento. A4 com margem
// pequena, largura total (sem a coluna estreita da tela), so o laudo: nada de
// botao, faixa de e-mail, venda, checklist interativo ou menu. Cards podem
// quebrar entre folhas (antes, card inteiro "evitando quebra" deixava meia
// folha em branco); quem nao quebra sao os itens de dentro, e o titulo de cada
// secao fica preso ao conteudo. Fundo colorido so onde e sinal (vermelho e
// amarelo), com print-color-adjust: exact; o resto sai sem fundo.
// Numero de pagina e endereco do relatorio: margin boxes do @page, montadas
// por useHead (o endereco e dinamico).
@page { size: A4; margin: 11mm 10mm 13mm; }
@media print {
  .rel { background: #fff; padding: 0; min-height: 0; --rel-fs: 0.94; }
  .rel__wrap { max-width: none; width: auto; margin: 0; padding: 0; }

  // Fora do papel: acoes, navegacao, dicas, faixa de e-mail, venda (upsell e
  // recompra), checklist interativo, alternancias de grafico, o QR de
  // autenticidade fica (e o que confere o documento).
  .rel__acoes, .rel__navband, .rel__info, .rel__email, .rel__card--up,
  .rel__var-toggle, .rel__btn, .rel__print-pe, .rel__doc-validade { display: none !important; }

  // Checklist: no papel e lista simples, com caixa vazia (☐) pra riscar a
  // caneta. Sem as caixinhas interativas, contador nem texto de "fica salvo".
  .rel__check-input, .rel__check-cont, .rel__check-erro, .rel__check-tela { display: none !important; }
  .rel__check-papel { display: block !important; }
  .rel__check-label { min-height: 0; padding: 4px 0; grid-template-columns: 16px 1fr; gap: 6px; cursor: auto; }
  .rel__check-label::before { content: '☐'; font-size: 13px; line-height: 1.2; color: #333; }
  .rel__check-item--ok span { color: inherit; }
  .rel__check-item--rel { background: none !important; }
  button { display: none !important; }

  // Marca d'agua: position fixed repete em toda folha no Chromium.
  .rel__print-marca {
    display: block !important;
    position: fixed;
    top: 50%;
    left: 50%;
    width: 380px;
    height: auto;
    transform: translate(-50%, -50%);
    opacity: 0.04;
    z-index: 0;
    pointer-events: none;
  }

  // Cabecalho da 1a folha: logo, titulo, numero, emissao e a placa.
  .rel__doc { margin: 0 0 6px; padding: 0 0 6px; }
  .rel__doc-placa { display: block !important; }

  // Cards: borda fina, sem sombra, e podem quebrar entre folhas.
  .rel__card {
    border: 1px solid #cfd3d8; box-shadow: none; border-radius: 6px;
    padding: 10px 12px; margin: 0 0 8px;
    break-inside: auto;
  }
  .rel__h2 { break-after: avoid; page-break-after: avoid; margin-bottom: 6px; }
  .rel__h2 + * { break-before: avoid; page-break-before: avoid; }
  h3, .rel__multas-sub, .rel__leilao-sub, .rel__parecer-rotulo { break-after: avoid; page-break-after: avoid; }

  // O que nao pode partir no meio.
  .rel__veh, .rel__veredito, .rel__inds, .rel__ind, .rel__tempo-item, .rel__restr, .rel__resumo-linha,
  .rel__multas-item, .rel__multas-r, .rel__recall, .rel__recall-item, .rel__recall-top,
  .rel__leilao, .rel__lote, .rel__var-item, .rel__c12, .rel__valor, .rel__renave, .rel__espera,
  .rel__fipe-link, .rel__aut, .rel__nfse, .rel__dep, .rel__fipe-ambiguo, svg, table, tr, figure, li {
    break-inside: avoid; page-break-inside: avoid;
  }
  // Card de leilao muito grande (muitas fotos) pode quebrar; as fotos nao.
  .rel__leilao { break-inside: auto; }
  .rel__lote-fotos { break-inside: avoid; }

  // Fotos: ate 2 por linha, tamanho controlado.
  .rel__lote-fotos, .rel__lote-fotos--possivel {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 6px;
    overflow: visible;
  }
  .rel__lote-foto { width: 100% !important; height: 52mm !important; object-fit: cover; aspect-ratio: auto; }

  // Fundo: so sinal sai colorido. O resto vira papel branco.
  .rel__card, .rel__leilao, .rel__recall, .rel__var-item, .rel__c12 { background: #fff !important; }
  .rel__ind--bad, .rel__ind--atencao, .rel__veredito--alerta, .rel__veredito--risco, .rel__tag,
  .rel__leilao-recorr, .rel__recall:not(.rel__recall--assoc):not(.rel__recall--eua),
  .rel__ind-val::before, .rel__grav, .rel__multas-restr, .rel__anot {
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }

  // Secoes expansiveis saem abertas (o JS tambem abre os <details> no beforeprint).
  details > summary { list-style: none; }
  details > summary::after, details > summary::marker { content: none; }
  details::details-content { content-visibility: visible; display: block; }
  // Recall texts folded on screen (24/11/2026) print open; the "Ver ..." line
  // means nothing on paper.
  .rel__recall-details > summary { display: none; }

  // Graficos e tabelas: largura do papel.
  svg, canvas, img { max-width: 100%; }

  // O rodape e os overlays vivem no app.vue e no body (Teleport): CSS escopado
  // nao os alcanca. O body:has(...) prende o efeito a paginas com o relatorio.
  :global(body:has(.rel__wrap) .footer) { display: none !important; }
  :global(body:has(.rel__wrap) .pch-overlay) { display: none !important; }
  :global(body:has(.rel__wrap) .pch-card) { display: none !important; }
  :global(body:has(.rel__wrap) .home-header) { display: none !important; }
  :global(body:has(.rel__wrap) .home-header__gaveta) { display: none !important; }
  :global(body:has(.rel__wrap) .home-header__scrim) { display: none !important; }
  :global(body:has(.rel__wrap) .wa-flutuante) { display: none !important; }
  :global(body:has(.rel__wrap) header:not(.rel__doc)) { display: none !important; }
  :global(body:has(.rel__wrap) nav) { display: none !important; }
}
.rel__fipe-link { margin: 14px 0 0; font-size: 14px; }
.rel__fipe-link a { color: #1f6feb; font-weight: 600; text-decoration: underline; }
</style>
