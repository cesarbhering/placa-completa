import { createHash } from 'node:crypto'
import { emVoo } from '../../utils/tarefas-em-voo'
import { promoverSeSnapshotPronto } from '../../utils/entrega-pedido'
import { registrarAbertura } from '../../utils/relatorio-aberturas'
import { pedidoQueFicou } from '../../utils/compra-repetida'
import { sanearRenajud } from '../../utils/renajud-detalhe'
import { restricoesDetranParaTela, type VereditosRevisor } from '../../../shared/restricao-detran-classe'
import { revisarRestricoesDetran } from '../../utils/revisor-restricao-detran'
import { historicoLgpd } from '../../../shared/leilao-lgpd'
import { sanearRecallEua } from '../../../shared/recall-eua'
import { garantirRecallBase } from '../../utils/recall-associado'
import { avisarRestricaoSemCopy } from '../../utils/aviso-restricao'
import { fontesAplicaveis } from '../../utils/premium-jobs'
import { situacaoDasFontes } from '../../../shared/fontes-relatorio'
import { cupomRecompraDoPedido } from '../../utils/cupom-recompra'
import { filtrarPorPlano, camposRestantes, PLANOS, fonteNoPlano } from '../../../shared/planos'
import { getValorCusto } from '../../utils/valor-custo'
import { sanearBlocoMultas, consultaComDocumentoVencida, retomarConsultaComDocumento } from '../../utils/infosimples-detran'
import { retentarDetranSeValer } from '../../utils/detran-retentativa'
import { logoProxyDe } from '../../utils/logo-marca'
import { blocoNfse, colunasNfseRelatorio } from '../../utils/nfse-bloco'
import { colunaAbPrecoSelect } from '../../utils/ab-preco'
import { lerPlacaCacheParaRelatorio, motorDoPayload } from '../../utils/placa-lookup'
import { cfgHistorico } from '../../utils/parceiro-historico-env'
import { historicoLeilaoComHistorico, historicoVeicularParaTela, historicoDoVeiculo } from '../../../shared/historico-veicular'
import { atualizacoesParaExibir } from '../../../shared/atualizacoes-relatorio'

// Dados do relatorio premium pelo token (superficie PAGA, token e a credencial).
// O corte por plano acontece AQUI, no servidor: o que a basica nao comprou nunca
// chega ao cliente. Borrar no CSS deixaria o dado no DOM.
// Cache do valor/custo por amostra: cada getValorCusto gasta um credito da
// fonte de FIPE, e a pagina de amostra recarrega o tempo todo em dev.
const amostraValorCusto: Record<string, Awaited<ReturnType<typeof getValorCusto>>> = {}

// Estado "versao FIPE nao identificada": os numeros aqui sao os do caso real
// que originou o cuidado (uma scooter 150 que apareceu valendo R$58 mil por
// ter sido casada com uma CB 1000R). Serve pra conferir que a tela NAO exibe
// valor, seguro nem custo de cinco anos quando a identificacao falhou.
const VALOR_CUSTO_FIPE_INCERTA: any = {
  fipe: 'R$ 58.380,00',
  fipeModelo: 'CB 1000R/ABS',
  historico: null,
  quedaAno: null,
  seguroAnual: 4200,
  percentualFipe: 7.2,
  custo5anos: 23000,
  fipeCandidato: {
    decididoPor: 'ambiguo',
    confianca: 'baixa',
    candidatos: [
      { codigo_fipe: '811100-6', modelo: 'CB 1000R/ABS', valor: 58380 },
      { codigo_fipe: '811101-4', modelo: 'NC 750X ABS', valor: 42100 },
      { codigo_fipe: '811116-2', modelo: 'PCX 150/DLX', valor: 15328 },
    ],
  },
}

// Amostra "_amostra-fipe-estimada" (dev): duvida so de acabamento, a tela
// mostra a faixa e a versao do meio como estimada (valorCusto.fipeEstimada).
// Valores sinteticos, so pra revisar a tela.
const VALOR_CUSTO_FIPE_ESTIMADA: any = {
  fipe: 'R$ 55.200,00',
  fipeModelo: 'Gol Track 1.0 Flex 12V 5p',
  fipeCodigo: '005480-1',
  historico: [
    { label: 'Nov/24', price: 58900 }, { label: 'Mai/25', price: 57600 }, { label: 'Nov/25', price: 56500 }, { label: 'Mai/26', price: 55800 }, { label: 'Out/26', price: 55200 },
  ],
  quedaAno: -6.3,
  seguroAnual: 3100,
  percentualFipe: 5.6,
  custo5anos: 26000,
  fipeEstimada: true,
  fipeFaixa: { min: 52400, max: 57900 },
  fipeCandidato: {
    decididoPor: 'ambiguo',
    confianca: 'baixa',
    candidatos: [
      { codigo_fipe: '005479-8', modelo: 'Gol 1.0 Flex 12V 5p', valor: 52400 },
      { codigo_fipe: '005480-1', modelo: 'Gol Track 1.0 Flex 12V 5p', valor: 55200 },
      { codigo_fipe: '005481-0', modelo: 'Gol Last Edition 1.0 Flex 12V 5p', valor: 57900 },
    ],
  },
}

// Perfil do veiculo da amostra pra consulta de leilao. O payload as vezes vem
// como array de um elemento (mesmo formato cru da consulta), entao normaliza
// antes de ler os campos.
function perfilDaAmostra(amostra: { placa: string; uf: string; payload: any }) {
  const bruto = Array.isArray(amostra.payload) ? amostra.payload[0] : amostra.payload
  const desc = String(bruto?.descricaoMarcaModelo || '')
  return {
    placa: amostra.placa,
    chassi: bruto?.chassi ?? null,
    renavam: bruto?.renavam ?? null,
    marca: desc ? desc.split('/')[0] : null,
    modelo: desc || null,
    ano: bruto?.anoModelo ?? bruto?.anoFabricacao ?? null,
    cor: bruto?.descricaoCor ?? null,
    uf: bruto?.ufJurisdicao ?? amostra.uf,
  }
}

export default defineEventHandler(async (event) => {
  const { token } = getQuery(event)
  if (!token) throw createError({ statusCode: 400, message: 'token obrigatorio' })

  // /premium/_amostra*: relatorios de desenvolvimento com payloads reais (o
  // catalogo vive em server/dev/amostra-relatorio.ts). So em dev: em producao
  // cai no fluxo normal e vira 404.
  if (import.meta.dev && String(token).startsWith('_amostra')) {
    const { AMOSTRAS } = await import('../../dev/amostra-relatorio')
    const amostra = AMOSTRAS[String(token)]
    if (!amostra) throw createError({ statusCode: 404, message: 'Amostra desconhecida' })
    if (!(String(token) in amostraValorCusto)) {
      amostraValorCusto[String(token)] =
        await getValorCusto(amostra.placa, amostra.uf, amostra.municipio).catch(() => null)
    }
    return {
      status: 'entregue',
      placa: amostra.placa,
      plano: 'completa',
      valorCentavos: PLANOS.completa.valorCentavos,
      camposRestantes: 0,
      preview: null,
      entregue_em: new Date().toISOString(),
      consulta: { placa: amostra.placa, response: filtrarPorPlano(amostra.payload, 'completa') },
      segmento: detectarSegmento({
        senatran: Array.isArray(amostra.payload) ? amostra.payload[0] : amostra.payload,
      }),
      // A amostra "_amostra-fipe-incerta" existe pra revisar a tela de quando a
      // versao FIPE NAO foi identificada com seguranca, sem depender de topar
      // com um pedido real nesse estado. Dev-only, como todo este ramo.
      valorCusto: String(token) === '_amostra-fipe-incerta'
        ? VALOR_CUSTO_FIPE_INCERTA
        : String(token) === '_amostra-fipe-estimada'
          ? VALOR_CUSTO_FIPE_ESTIMADA
          : amostraValorCusto[String(token)],
      // A amostra tambem consulta o historico de leilao quando o servico esta
      // configurado: e por aqui que da pra ver a secao renderizada sem gerar
      // pedido pago. Sem env, volta null e a secao nao aparece.
      historicoLeilao: await consultarHistoricoLeilao(perfilDaAmostra(amostra), { pago: true }).catch(() => null),
      // A amostra finge um pedido SEM e-mail, pra dar pra revisar a faixa de
      // entrega por e-mail sem precisar de um pedido real nesse estado.
      temEmail: false,
      brCode: null,
      expiraEm: null,
      expirado: false,
    }
  }
  const supabase = usePremiumSupabase()
  const { data: pedido } = await supabase
    .from('pedidos_premium')
    .select('id,status,placa,plano,valor_centavos,preview,consulta_id,entregue_em,criado_em,br_code,expira_em,relatorio_snapshot,snapshot_em,email,erro,forma_pagamento,recall_sinal,recall_marca,ambiente,ip_address,dispositivo,sistema,canal,obref' + colunasNfseRelatorio(useRuntimeConfig()) + colunaAbPrecoSelect(useRuntimeConfig()))
    .eq('token_entrega', String(token))
    .single()
  if (!pedido) throw createError({ statusCode: 404, message: 'Relatorio nao encontrado' })

  // Preso em 'consultando' com o snapshot completo (a gravacao da entrega
  // falhou, incidente 04/nov/2026): promove a 'entregue' aqui. Nao chama nada
  // pago; so le a consulta que ja existe pra recuperar o consulta_id.
  const promovido = await promoverSeSnapshotPronto(supabase, pedido)
  if (promovido) {
    pedido.status = 'entregue'
    pedido.entregue_em = pedido.entregue_em || pedido.snapshot_em
    if (!pedido.consulta_id && promovido.consultaId) pedido.consulta_id = promovido.consultaId
  }

  // Abertura do relatorio pago (quem abriu e de onde): solta, nunca atrasa a
  // resposta. ?o=email (link do e-mail) / o=pdf vira a origem; dedupe de 30 min.
  void emVoo('relatorio-abertura', () => registrarAbertura(supabase, event, pedido as any, String(token), getQuery(event).o))

  // Pedido duplicado reembolsado (mesma pessoa pagou duas vezes): o link dele
  // abre o relatorio da compra que ficou. A pagina faz o 302 (server/utils/compra-repetida.ts).
  const queFicou = pedido.status === 'reembolsado' ? await pedidoQueFicou(supabase, pedido) : null
  if (queFicou) return { status: 'reembolsado', redirecionarPara: queFicou.token_entrega }

  // pedido ainda nao pago: devolve o copia-e-cola pra retomar o pagamento
  // (o "Concluir" do historico local cai aqui). Nao roda consulta nenhuma.
  const pendente = pedido.status === 'aguardando_pagamento'
  const expirado = pendente && pedido.expira_em ? new Date(pedido.expira_em).getTime() < Date.now() : false

  const plano = pedido.plano || 'completa'

  // Snapshot imutavel: pedido entregue ja tem o relatorio congelado (gravado
  // na entrega, ver premium-processar.ts) — serve ELE, sem nenhuma chamada
  // externa (nem vin-decoder nem FIPE). So monta na hora (e tenta gravar,
  // fail-open) quando o pedido e velho e nunca ganhou snapshot. NUNCA
  // remonta por cima de um snapshot ja existente: e a fonte da verdade fixa
  // do que a pessoa comprou, mesmo que uma nova consulta atualize os dados
  // (isso vira um pedido novo, nao reescreve este).
  let valorCusto: Awaited<ReturnType<typeof getValorCusto>> = null
  let consulta: any = null
  let restantes = 0
  let chassiOrigem: Awaited<ReturnType<typeof decodificarChassi>> = null
  let historicoLeilao: Awaited<ReturnType<typeof consultarHistoricoLeilao>> = null
  let segmento: Segmento = 'outro'
  // Detalhe do recall: vem do snapshot, igual ao resto. Snapshot antigo nao
  // tem o campo, e ai a tela mostra so o indicador, como sempre mostrou.
  let recall: any = null
  // Modo autoritativo GM (Chevrolet + chassi cheio): vem do snapshot, igual ao recall.
  let recallAutoritativo: any = null
  // Recall da montadora por chassi (Nissan/Mitsubishi, status por campanha): vem do snapshot.
  let recallMontadora: any = null
  let recallEua: any = null
  // Campanhas da base de recalls quando a consulta gratis mostrou o hook (recall_sinal firme/suave).
  let recallBase: any = null
  // Debitos e restricoes do orgao estadual: vem do snapshot, igual ao recall.
  // Snapshot antigo (ou sem multa) nao tem o campo e a secao some.
  let multas: any = null
  // Detalhe do RENAJUD (AL/GO): so tribunal, orgao, processo, tipo e data.
  let renajudDetalhe: any = null
  // Numero do motor (basica e completa, 09/nov/2026). undefined = snapshot
  // gravado antes do campo existir; ai vem do placa_cache, so leitura.
  let motor: string | null | undefined
  // Vehicle history partner block (owners, previous use, insurance), clean,
  // from the snapshot. Its auction part is merged into historicoLeilao below.
  let historicoVeicular: any = null
  // Correcoes feitas depois da entrega (shared/atualizacoes-relatorio.ts).
  let atualizacoes: unknown = null

  if (!pendente && pedido.status === 'entregue') {
    if (pedido.relatorio_snapshot) {
      const snap = pedido.relatorio_snapshot as any
      consulta = snap.consulta ?? null
      restantes = snap.camposRestantes ?? 0
      valorCusto = snap.valorCusto ?? null
      chassiOrigem = snap.chassiOrigem ?? null
      motor = snap.motor
      // Snapshot gravado antes da feature existir simplesmente nao tem o
      // campo: a secao some, e nao ha remontagem por cima do que a pessoa
      // comprou (a regra do snapshot imutavel vale aqui tambem).
      historicoLeilao = snap.historicoLeilao ?? null
      historicoVeicular = snap.historicoVeicular ?? null
      atualizacoes = snap.atualizacoes ?? null
      recall = snap.recall ?? null
      recallAutoritativo = snap.recallAutoritativo ?? null
      recallMontadora = snap.recallMontadora ?? null
      recallEua = snap.recallEua ?? null
      multas = snap.multas ? sanearBlocoMultas(snap.multas) : null
      renajudDetalhe = snap.renajudDetalhe ? sanearRenajud(snap.renajudDetalhe) : null
      // Self-heal: a entrega busca recall/multas UMA vez e, se a raspagem deu
      // timeout, o campo ficou null "pra sempre". Ao SERVIR um pedido entregue,
      // se o INDICADOR diz que ha recall/multa mas o bloco esta null, redispara
      // a busca em BACKGROUND (fire-and-forget: o relatorio sai como esta agora,
      // o proximo acesso pega o bloco preenchido). Debounce por tipo+placa (90s)
      // mata o storm de poll/reabertura; os freios de custo
      // (podeGastar/TETO/MAX_TENTATIVAS dentro de buscar*) valem por cima,
      // checados ANTES do run caro -- placa esgotada/acima do teto nao gasta.
      const respostaSnap = (consulta as any)?.response
      // Restricao que cairia no texto generico: e-mail pra helena@ (1 por codigo por dia).
      void avisarRestricaoSemCopy(respostaSnap, { placa: pedido.placa, token_entrega: String(token) })
      if (recall == null && temRecallPendente(respostaSnap) && podeReprocessar(`recall:${pedido.placa}`)) {
        completarRecallDepois(
          supabase,
          { id: pedido.id, placa: pedido.placa, plano: pedido.plano, preview: pedido.preview, token_entrega: String(token) },
          pedido.consulta_id,
        )
      }
      // Multas/DETRAN: retentativa na Infosimples (fonte primaria de todas as
      // UFs, SP inclusive) quando o bloco ficou indisponivel ou nunca chegou.
      // Freios em server/utils/detran-retentativa.ts (espera a chamada da
      // entrega, 20 min entre tentativas, teto de chamadas por pedido).
      // Basica: sem DETRAN (shared/planos.ts, fonteNoPlano).
      const comDetran = fonteNoPlano('detran', pedido.plano)
      if (comDetran && multas?.status !== 'ok' && multas?.status !== 'sem_debito' && multas?.status !== 'protegido'
        && podeReprocessar(`detran:${pedido.placa}`, 5 * 60 * 1000)) {
        void retentarDetranSeValer(supabase, pedido, snap.multas ?? null, respostaSnap)
      }
      // Consulta com o documento do dono (IPVA na SEFAZ-MG, multas do RJ)
      // pendente ha mais de 15 min: a chamada se perdeu (processo caiu,
      // gravacao final perdida). Retoma solta; o lock por pedido garante uma
      // chamada so (revisao do PR #762).
      if (comDetran && consultaComDocumentoVencida(snap.multas) && podeReprocessar(`documento:${pedido.id}`, 5 * 60 * 1000)) {
        void emVoo('consulta-documento', () => retomarConsultaComDocumento(supabase, pedido.id, snap.multas))
      }
      // Worker gov.br (browser-use) so como RESERVA e so com a flag ligada:
      // nao loga no gov.br desde 06/out e cada tentativa custa. Desligado por
      // padrao (NUXT_DETRAN_WORKER_SP=on liga de volta).
      if (comDetran && String(useRuntimeConfig().detranWorkerSp || '') === 'on'
        && multas == null && temMultaSP(respostaSnap) && podeReprocessar(`multas:${pedido.placa}`)) {
        completarMultasDepois(
          supabase,
          { id: pedido.id, placa: pedido.placa },
          { consultaId: pedido.consulta_id, response: respostaSnap },
        )
      }
      // Snapshot antigo nao tem segmento gravado: recalcula na leitura a partir
      // da propria consulta, pra copy e checagens valerem no que ja foi vendido.
      segmento = snap.segmento ?? 'outro'
      // Correcao de EXIBICAO no snapshot antigo (gravado antes do ajuste de
      // ciclo de 30 anos): o snapshot no banco fica intacto, so o ano do
      // chassi e reconciliado com o ano do registro antes de ir pra tela.
      const brutoSnap = Array.isArray(consulta?.response) ? consulta?.response?.[0] : consulta?.response

      // Campo vazio por falha de servico auxiliar na hora da entrega nao e o
      // que a pessoa comprou: e o que a nossa infra deixou de entregar. Tenta
      // preencher agora, uma vez por campo, e grava so aquele campo no
      // snapshot. Fail-open: se nao der, o relatorio sai como esta hoje.
      const pendentes = camposLazyPendentes(snap, plano)
      if (pendentes.length) {
        const preenchido = await preencherCamposLazy(supabase, {
          token: String(token),
          snap,
          plano,
          placa: pedido.placa,
          consulta_id: pedido.consulta_id,
          preview: pedido.preview,
          campos: pendentes,
          pedidoId: pedido.id,
        })
        if (preenchido.chassiOrigem !== undefined) chassiOrigem = preenchido.chassiOrigem
        if (preenchido.valorCusto !== undefined) valorCusto = preenchido.valorCusto
        if (preenchido.historicoLeilao !== undefined) historicoLeilao = preenchido.historicoLeilao
      }

      // Relatorio vendido antes da tabela de fabricas existir: o decode e
      // refeito uma vez, so pra ganhar a planta. Mesmo veiculo, mesma fonte.
      if (faltaPlanta(snap) && String(brutoSnap?.chassi || '').trim().length === 17) {
        const enriquecido = await enriquecerPlanta(supabase, {
          token: String(token),
          chassi: String(brutoSnap.chassi).trim(),
          anoReferencia: brutoSnap?.anoModelo ?? brutoSnap?.anoFabricacao ?? null,
          modelo: brutoSnap?.descricaoMarcaModelo ?? null,
        })
        if (enriquecido !== undefined) chassiOrigem = enriquecido
      }

      chassiOrigem = corrigirAnoChassi(
        chassiOrigem,
        brutoSnap?.anoModelo ?? brutoSnap?.anoFabricacao ?? null,
      )
    } else {
      // Relê o pedido antes de montar. Sem isso, quando a pessoa abre o
      // relatorio no mesmo instante em que a entrega esta gravando o snapshot,
      // as duas montagens acontecem em paralelo e o relatorio consulta os
      // servicos auxiliares duas vezes (visto em producao: duas chamadas a
      // leiloes-api com 0,1s de diferenca pro mesmo pedido). A consulta paga
      // nunca duplica, porque ela tem claim atomico; o desperdicio e so de
      // chamada interna, mas nao custa nada evita-lo.
      const { data: recente } = await supabase
        .from('pedidos_premium')
        .select('relatorio_snapshot')
        .eq('token_entrega', String(token))
        .maybeSingle()
      if (recente?.relatorio_snapshot) {
        const snap = recente.relatorio_snapshot as any
        consulta = snap.consulta ?? null
        restantes = snap.camposRestantes ?? 0
        valorCusto = snap.valorCusto ?? null
        chassiOrigem = snap.chassiOrigem ?? null
        motor = snap.motor
        historicoLeilao = snap.historicoLeilao ?? null
        historicoVeicular = snap.historicoVeicular ?? null
        recall = snap.recall ?? null
        recallAutoritativo = snap.recallAutoritativo ?? null
        recallMontadora = snap.recallMontadora ?? null
        recallEua = snap.recallEua ?? null
        multas = snap.multas ? sanearBlocoMultas(snap.multas) : null
        renajudDetalhe = snap.renajudDetalhe ? sanearRenajud(snap.renajudDetalhe) : null
        segmento = snap.segmento ?? 'outro'
      } else {
        const snapshot = await montarRelatorioSnapshot(supabase, {
          placa: pedido.placa, plano, consulta_id: pedido.consulta_id, preview: pedido.preview,
          token: String(token), id: pedido.id,
        })
        consulta = snapshot.consulta
        restantes = snapshot.camposRestantes
        valorCusto = snapshot.valorCusto
        chassiOrigem = snapshot.chassiOrigem
        motor = snapshot.motor
        historicoLeilao = snapshot.historicoLeilao
        recall = snapshot.recall ?? null
        recallAutoritativo = snapshot.recallAutoritativo ?? null
        recallEua = (snapshot as any).recallEua ?? null
        multas = snapshot.multas ? sanearBlocoMultas(snapshot.multas) : null
        segmento = snapshot.segmento
        // Backfill lazy: grava pra proxima visita ja vir do snapshot. Fail-open
        // — se der erro (corrida com outra leitura, rede etc), so tenta de novo
        // na proxima visualizacao, o relatorio desta ja saiu montado do jeito certo.
        await supabase
          .from('pedidos_premium')
          .update({ relatorio_snapshot: snapshot, snapshot_em: new Date().toISOString() })
          .eq('token_entrega', String(token))
          .is('relatorio_snapshot', null)
          .then(() => {}, () => {})
      }
    }
  }

  // Leituras finais: todas independentes entre si, entao saem juntas (antes
  // eram ~7 idas ao banco em serie, ~0,75 s por abertura). O placa_cache e
  // lido no maximo uma vez e compartilhado entre motor e logo.
  const entregue = pedido.status === 'entregue'
  let placaCacheP: Promise<any | null> | null = null
  // No TTL here: a report already sold keeps the engine and the logo the
  // cache had (lerPlacaCacheParaRelatorio never calls a source).
  const placaCache = () => (placaCacheP ??= lerPlacaCacheParaRelatorio(pedido.placa).catch(() => null))

  // Logo da montadora (fallback do MarcaLogo): o "logo" da apiplacas, do
  // snapshot quando tiver, senao do placa_cache (so leitura, sem chamada paga).
  // Sai so o caminho do NOSSO proxy, nunca a URL deles.
  const respConsulta = Array.isArray(consulta?.response) ? consulta?.response?.[0] : consulta?.response
  const logoLocal = logoProxyDe(respConsulta?.logo) || logoProxyDe((pedido.preview as any)?.logo)

  // Vehicle history partner: Completa only (never Basica nor the free lookup).
  // It applies to this order when the switch is on or the order already has
  // the block (the switch may have been turned off since).
  if (!fonteNoPlano('historico_veicular', plano)) historicoVeicular = null
  // Another VIN than this vehicle's: nothing of it, only the state (review 1 of PR #752).
  historicoVeicular = historicoDoVeiculo(historicoVeicular, respConsulta?.chassi)
  const historicoAplica = fonteNoPlano('historico_veicular', plano) && (cfgHistorico(useRuntimeConfig()).ligado || historicoVeicular != null)

  const [motorCache, logoMarca, situacaoFontes, detranConsultadoEm, restricoesDetranRevisor, cupomRecompra, recallBaseLido] = await Promise.all([
    // Motor de relatorio vendido antes do campo: le do placa_cache (sem chamada
    // paga). So pedido entregue com consulta; nunca sai pra pedido pendente.
    motor === undefined && !pendente && entregue && consulta
      ? placaCache().then((c) => motorDoPayload(c))
      : Promise.resolve(undefined),
    !logoLocal && consulta
      ? placaCache().then((c) => logoProxyDe(c?.logo))
      : Promise.resolve(logoLocal),
    // Relatorio 2.0: estado de cada fonte lenta (a tela espera ate 5 min e
    // mostra o progresso; depois marca o que ainda esta "chegando" pela fila).
    (async (): Promise<{ fontes: any[] | null; aguardarAte: string | null }> => {
      if (!entregue || !consulta) return { fontes: null, aguardarAte: null }
      try {
        const aplicaveis = fontesAplicaveis((consulta as any)?.response, { historicoVeicular: historicoAplica }).filter((f) => fonteNoPlano(f.fonte, pedido.plano))
        if (!aplicaveis.length) return { fontes: null, aguardarAte: null }
        const { data: jobs } = await supabase.from('premium_jobs').select('fonte,status').eq('pedido_id', pedido.id)
        const sit = situacaoDasFontes({
          entregueEm: pedido.entregue_em, aplicaveis, jobs: Array.isArray(jobs) ? jobs : [],
          snapshot: { multas, recall, recallMontadora, renajudDetalhe, historicoVeicular },
        })
        return { fontes: sit.fontes, aguardarAte: sit.aguardarAte ? new Date(sit.aguardarAte).toISOString() : null }
      } catch { return { fontes: null, aguardarAte: null } /* sem fontes: a tela usa a espera antiga */ }
    })(),
    // Quando o DETRAN foi consultado (ultima chamada paga deste pedido, ok ou
    // nao): procedencia e data no bloco do relatorio (14/out). Fail-open.
    (async (): Promise<string | null> => {
      if (!entregue) return null
      try {
        const { data: cst } = await supabase.from('premium_custos').select('criado_em')
          .eq('pedido_id', pedido.id).like('fonte', 'infosimples_detran_%')
          .order('criado_em', { ascending: false }).limit(1)
        return Array.isArray(cst) && cst[0]?.criado_em ? String(cst[0].criado_em) : null
      } catch { return null /* sem data: a linha sai so com a fonte */ }
    })(),
    // Restricoes do DETRAN que o classificador nao decide: revisor final (Haiku),
    // cacheado por texto normalizado (fonte_cache, 365 d). So exibicao: o
    // snapshot nao muda. Falha = sem veredito = "informacao do DETRAN" neutra.
    (async (): Promise<VereditosRevisor> => {
      const pendRevisor = restricoesDetranParaTela((multas as any)?.restricoes_detran).pendentesRevisor
      if (!pendRevisor.length || !entregue) return {}
      return revisarRestricoesDetran(pendRevisor, { sb: supabase, chaveApi: String(useRuntimeConfig().anthropicApiKey || '') || null })
        .catch(() => ({}))
    })(),
    // Cupom de recompra do pedido (faixa no relatorio) enquanto valido.
    entregue ? cupomRecompraDoPedido(supabase, pedido.id) : Promise.resolve(null),
    // Hook de recall positivo na consulta gratis: diz QUAL campanha, mesmo sem
    // pendencia hoje. Busca uma vez (ate 6 s) e grava no snapshot; depois vem dele.
    (async (): Promise<any> => {
      if (pendente || !entregue) return null
      const snapAtual: any = pedido.relatorio_snapshot || { consulta }
      if (snapAtual.recallBase !== undefined) return snapAtual.recallBase
      if ((pedido.recall_sinal === 'firme' || pedido.recall_sinal === 'suave') && podeReprocessar(`recallbase:${pedido.placa}`, 10 * 60 * 1000)) {
        // Base fora do ar nao grava nada: o debounce (10 min por placa) segura o poll da tela.
        try {
          return await garantirRecallBase(supabase, { id: pedido.id, placa: pedido.placa, recall_sinal: pedido.recall_sinal, recall_marca: pedido.recall_marca }, snapAtual, { chaveApi: String(useRuntimeConfig().anthropicApiKey || '') || null })
        } catch { return null }
      }
      return null
    })(),
  ])
  if (motorCache !== undefined) motor = motorCache
  const { fontes, aguardarAte } = situacaoFontes
  // A failed or capped vehicle history call that the queue may still bring
  // ("consultando"/"chegando") does not say "could not consult" in the auction section.
  const estadoHistorico = Array.isArray(fontes) ? fontes.find((f: any) => f?.fonte === 'historico_veicular')?.estado : null
  const historicoParaLeilao = historicoVeicular?.status !== 'ok' && (estadoHistorico === 'consultando' || estadoHistorico === 'chegando') ? null : historicoVeicular
  recallBase = recallBaseLido

  return {
    status: pedido.status,
    placa: pedido.placa,
    plano,
    nfse: blocoNfse(pedido, String(token), useRuntimeConfig()),
    // usado na tela de retomada do Pix, pra pessoa reconferir o que esta pagando
    valorCentavos: pedido.valor_centavos,
    // quantos campos a completa ainda entregaria alem deste plano (upsell)
    camposRestantes: restantes,
    // Price A/B arm of this order (null outside the test / flag off): the basic
    // report's upsell shows the Completa price of the same arm.
    abPreco: (pedido as any).ab_preco === 'A' || (pedido as any).ab_preco === 'B' ? (pedido as any).ab_preco : null,
    valorCusto,
    chassiOrigem,
    // Dado do veiculo, so no relatorio pago (basica e completa).
    motor: !pendente && pedido.status === 'entregue' ? (motor ?? null) : null,
    cupomRecompra,
    logoMarca,
    // Snapshot antigo pode ter processo/comitente PF: filtra na saida tambem.
    // The vehicle history partner part ("Base parceira") is merged here, on
    // read, so the snapshot keeps our base as it came.
    historicoLeilao: historicoLgpd(historicoLeilaoComHistorico(historicoLeilao, historicoParaLeilao, { chassi: respConsulta?.chassi ?? null })),
    // Owners, previous use and insurance: allow-list of fields, never a name or document.
    historicoVeicular: historicoVeicularParaTela(historicoVeicular),
    // "Atualizado em dd/mm/aaaa": correcao gravada por nos depois da entrega.
    atualizacoes: atualizacoesParaExibir(atualizacoes),
    recall,
    recallAutoritativo,
    recallMontadora,
    // Recall NHTSA (EUA), so chassi da America do Norte; informativo (shared/recall-eua.ts).
    recallEua: sanearRecallEua(recallEua),
    recallBase,
    recallSinal: pedido.recall_sinal ?? null,
    multas,
    restricoesDetranRevisor,
    detranConsultadoEm,
    fontes,
    aguardarAte,
    renajudDetalhe,
    segmento: segmento === 'outro' ? detectarSegmento({
      wdapi: pedido.preview,
      senatran: Array.isArray(consulta?.response) ? consulta?.response?.[0] : consulta?.response,
      chassi: (Array.isArray(consulta?.response) ? consulta?.response?.[0] : consulta?.response)?.chassi,
    }) : segmento,
    preview: pedido.preview,
    // So o FLAG, nunca o e-mail: quem tem o token da pagina nao precisa
    // descobrir o e-mail de quem comprou, e um token que vaze nao pode virar
    // vazamento de contato.
    temEmail: !!pedido.email,
    // Enhanced conversions (Google Ads/UET): so o sha256 do e-mail normalizado
    // e so com o pedido pago, que e quando a pagina dispara a conversao. O
    // e-mail em claro continua sem sair daqui.
    emailSha256: pedido.email && ['pago', 'consultando', 'entregue'].includes(pedido.status)
      ? createHash('sha256').update(String(pedido.email).trim().toLowerCase(), 'utf8').digest('hex')
      : null,
    // Por que o pedido nao foi adiante, em uma palavra. O texto do erro
    // (mensagem interna, trace) NUNCA vai pra tela: aqui sai so o codigo que a
    // pagina sabe transformar em explicacao. Sem isto, quem comprou um veiculo
    // que o registro nacional nao conhece lia "nao foi possivel concluir" e
    // ficava achando que o site quebrou.
    motivoFalha: /HTTP 404/.test(String(pedido.erro || '')) ? 'veiculo_nao_encontrado' : null,
    entregue_em: pedido.entregue_em,
    consulta,
    brCode: pendente && !expirado ? pedido.br_code : null,
    expiraEm: pendente ? pedido.expira_em : null,
    expirado,
    // Meio de pagamento: a tela usa pra NUNCA mostrar QR de Pix num pedido de
    // cartao (mostra "confirmando o cartao" ate o status virar) e pra nao tentar
    // renovar Pix nele.
    formaPagamento: (pedido as any).forma_pagamento || 'pix',
    // Pixel da OpenAI no navegador pula pedido de teste, como a CAPI (useAnalytics.trackOrderCreatedOpenAI).
    ambiente: (pedido as any).ambiente ?? null,
  }
})
