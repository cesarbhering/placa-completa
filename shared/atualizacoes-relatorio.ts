/**
 * Correcao feita num relatorio depois da entrega (03/12/2026). A gente grava
 * em relatorio_snapshot.atualizacoes uma linha por correcao, { em, texto }, e
 * a pagina mostra "Atualizado em dd/mm/aaaa" com o texto logo abaixo da data
 * de emissao. Assim quem volta ao link (ou imprime) sabe o que mudou e quando,
 * mesmo sem e-mail para receber aviso.
 *
 * So entra linha com data ISO e texto: data solta ("2023 (estimado)") vira
 * outra data no Date do JavaScript, e texto vazio nao diz nada.
 */
export interface AtualizacaoExibida {
  data: string
  texto: string
}

const MAX_ATUALIZACOES = 3
const MAX_TEXTO = 400
const RE_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

export function atualizacoesParaExibir(lista: unknown): AtualizacaoExibida[] {
  if (!Array.isArray(lista)) return []
  return lista
    .map((a: any) => {
      const em = typeof a?.em === 'string' && RE_ISO.test(a.em) ? new Date(a.em) : null
      const texto = typeof a?.texto === 'string' ? a.texto.trim() : ''
      return { em, texto }
    })
    .filter((a): a is { em: Date; texto: string } => !!a.em && !Number.isNaN(a.em.getTime()) && !!a.texto)
    .sort((x, y) => y.em.getTime() - x.em.getTime())
    .slice(0, MAX_ATUALIZACOES)
    .map((a) => ({
      data: a.em.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }),
      texto: a.texto.slice(0, MAX_TEXTO),
    }))
}
