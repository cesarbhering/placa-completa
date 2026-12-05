import { describe, expect, it } from 'vitest'
import { comitentePublico, historicoLgpd, passagemLgpd, refEhProcesso, semProcesso } from './leilao-lgpd'

// Names and numbers are 100% synthetic.
describe('LGPD for the auction history', () => {
  it('strips CNJ numbers with and without punctuation and "Processo nº"', () => {
    expect(semProcesso('Veiculo GOL 1.0 - Processo nº 0001234-56.2019.8.26.0100')).toBe('Veiculo GOL 1.0')
    expect(semProcesso('Leilao judicial 00012345620198260100 lote 3')).toBe('Leilao judicial lote 3')
    expect(semProcesso('Autos n. 123/2019, 1a Vara')).toBe('1a Vara')
    expect(semProcesso('Fiat Uno 2010 prata')).toBe('Fiat Uno 2010 prata')
  })

  it('a court case ref becomes null; a regular notice ref stays', () => {
    expect(refEhProcesso('0001234-56.2019.8.26.0100')).toBe(true)
    expect(refEhProcesso('Processo 123/2018')).toBe(true)
    expect(refEhProcesso('12345')).toBe(false)
    expect(passagemLgpd({ fonte: 'sodre', ref: '12345' }).ref).toBe('12345')
    expect(passagemLgpd({ fonte: 'superbid', ref: '0001234-56.2019.8.26.0100' }).ref).toBeNull()
    expect(passagemLgpd({ fonte: 'eleiloes', ref: '1234567' }).ref).toBeNull()
  })

  it('consignor only when a company or public body; a natural person becomes null', () => {
    expect(comitentePublico('FULANO DE TAL BELTRANO')).toBeNull()
    expect(comitentePublico('Maria Exemplo Frota Camara')).toBeNull()
    expect(comitentePublico('Laurentino Ficticio Silva')).toBeNull()
    expect(comitentePublico('BANCO EXEMPLO S/A')).toBe('BANCO EXEMPLO S/A')
    expect(comitentePublico('Seguradora Ficticia SA')).toBe('Seguradora Ficticia SA')
    expect(comitentePublico('LOCADORA TESTE LTDA')).toBe('LOCADORA TESTE LTDA')
    expect(comitentePublico('DETRAN-SP')).toBe('DETRAN-SP')
    expect(comitentePublico('Tribunal de Justiça do Estado X')).toBe('Tribunal de Justiça do Estado X')
    expect(comitentePublico('PARTICULAR/EMPRESA')).toBe('PARTICULAR/EMPRESA')
    expect(comitentePublico('')).toBeNull()
  })

  it('passage: drops processo_judicial and parties, cleans nested texts, keeps control fields', () => {
    const p = passagemLgpd({
      nivel: 'confirmado', fonte: 'superbid', ref: '0001234-56.2019.8.26.0100', comitente: 'FULANO FICTICIO',
      edital_ref: 'abc.123', fotos: ['https://fotos.placacompleta.com.br/a.jpg'],
      detalhes: { processo_judicial: '0001234-56.2019.8.26.0100', judicial: true, monta: 'media', executado: 'FULANO', comitente_nome: 'CICRANO FICTICIO' },
      veiculo_na_fonte: { titulo: 'VW GOL 2012 - Proc. 0001234-56.2019.8.26.0100' },
      evidencias: ['placa', 'CNJ 00012345620198260100'],
    })
    expect(p.ref).toBeNull()
    expect(p.comitente).toBeNull()
    expect(p.detalhes).toEqual({ judicial: true, monta: 'media', comitente_nome: null })
    expect(p.veiculo_na_fonte.titulo).toBe('VW GOL 2012')
    expect(p.evidencias).toEqual(['placa', 'CNJ'])
    expect(p.edital_ref).toBe('abc.123')
    expect(p.fotos).toEqual(['https://fotos.placacompleta.com.br/a.jpg'])
    expect(JSON.stringify(p)).not.toMatch(/0001234|00012345620198260100|FULANO/)
  })

  it('internal keys of the index never reach the browser: source document URL, host and storage keys (25/11/2026)', () => {
    const p = {
      fonte: 'canhao:exemplo.gov.br', fonte_tipo: 'privado', nivel: 'confirmado',
      detalhes: {
        url_documento: 'https://exemplo.gov.br/editais/lista.pdf', host_origem: 'exemplo.gov.br', r2_key: 'canhao/abc.pdf',
        r2_key_retido: 'canhao/restrito/abc.pdf', anexo: 'vlance/x/edital.pdf', r2_edital: 'mega/e.pdf', r2_laudo: 'mega/l.pdf', km: '45000', cor: 'PRATA', fotos_pendente: true,
      },
    }
    const out: any = passagemLgpd(p)
    for (const k of ['url_documento', 'host_origem', 'r2_key', 'r2_key_retido', 'anexo', 'r2_edital', 'r2_laudo']) expect(out.detalhes).not.toHaveProperty(k)
    expect(out.detalhes).toMatchObject({ km: '45000', cor: 'PRATA', fotos_pendente: true })
    expect(JSON.stringify(historicoLgpd({ passagens: [p] }))).not.toMatch(/url_documento|host_origem|r2_key|exemplo\.gov\.br\/editais/)
  })
  it('lot title and house lot URL never reach the browser either (26/11/2026)', () => {
    const p = {
      fonte: 'suporte_classico', fonte_tipo: 'privado', nivel: 'provavel',
      detalhes: {
        titulo_lote: 'GM ONIX DE FULANO FICTICIO 2023', url_lote: 'https://casa.example/lote/gm-onix-de-fulano-ficticio-2023-123',
        km: '45000', cor: 'PRATA',
      },
    }
    const out: any = passagemLgpd(p)
    expect(out.detalhes).not.toHaveProperty('titulo_lote')
    expect(out.detalhes).not.toHaveProperty('url_lote')
    expect(out.detalhes).toMatchObject({ km: '45000', cor: 'PRATA' })
    expect(JSON.stringify(historicoLgpd({ passagens: [p] }))).not.toMatch(/FULANO|fulano|casa\.example/)
  })
  it('history: unknown shape comes back unchanged; passages are sanitized', () => {
    expect(historicoLgpd(null)).toBeNull()
    expect(historicoLgpd({ x: 1 })).toEqual({ x: 1 })
    const h = historicoLgpd({ resumo: {}, passagens: [{ fonte: 'superbid', comitente: 'PESSOA FICTICIA', ref: null }] })
    expect(h.passagens[0].comitente).toBeNull()
  })
})

describe('probable Sodre lot on a newspaper auction passage (2026-12-04)', () => {
  const ref = 'ref1.abcdefABCDEF0123456789'
  const passagem = {
    fonte: 'primeiro_lance', nivel: 'possivel',
    detalhes: { lote_provavel: {
      nivel: 'provavel', casa: 'Sodre Santoro', leilao: '29135', lote: '0200', data_leilao: '2025-03-22', km: 84210,
      situacao: 'vendido', url_lote: 'https://www.sodresantoro.com.br/leilao/29135/lote/123456', criterio: 'Chassi igual ao do jornal.',
      fotos: [{ ordem: 1, foto_ref: ref, url_origem: 'https://cdn.sodre/1.jpg' }], fotos_pendente: false, campo_novo: 'x',
    } },
  }
  it('passes only the closed field list; url_lote becomes pagina when it is a Sodre lot page', () => {
    const lp: any = (passagemLgpd(passagem) as any).detalhes.lote_provavel
    expect(lp).toMatchObject({ leilao: '29135', lote: '0200', data_leilao: '2025-03-22', km: 84210, situacao: 'vendido', pagina: 'https://www.sodresantoro.com.br/leilao/29135/lote/123456', fotos_pendente: false })
    expect(lp.fotos).toEqual([{ ordem: 1, foto_ref: ref }])
    expect(lp.url_lote).toBeUndefined()
    expect(lp.campo_novo).toBeUndefined()
  })
  it('a link that is not a Sodre lot page does not pass', () => {
    const outro = { ...passagem, detalhes: { lote_provavel: { ...passagem.detalhes.lote_provavel, url_lote: 'https://arquivo.exemplo/edital.pdf' } } }
    expect((passagemLgpd(outro) as any).detalhes.lote_provavel.pagina).toBeUndefined()
  })
  it('old Sodre lot route (/lote/N, now a 404 page) does not pass', () => {
    const oldRoute = { ...passagem, detalhes: { lote_provavel: { ...passagem.detalhes.lote_provavel, url_lote: 'https://www.sodresantoro.com.br/lote/123456' } } }
    expect((passagemLgpd(oldRoute) as any).detalhes.lote_provavel.pagina).toBeUndefined()
  })
})
