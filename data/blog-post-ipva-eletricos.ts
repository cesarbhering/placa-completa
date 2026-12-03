import type { BlogPost } from './blog-posts'

// Estudo do IPVA 2027 do carro elétrico (3/dez/2026): a lei em vigor de cada uma das
// 27 UFs, lida na fonte oficial (Assembleia, Secretaria da Fazenda ou diário oficial).
// Estilo do Cesar: fato e número na abertura, opinião assumida, comparação com o
// cotidiano, fecho curto. Sem travessão, sem ponto de exclamação, sem preço do
// produto. Todo número tem fonte na seção Fontes e está em
// placa-completa-marketing/seo/reports/ipva-eletricos-2026-12/dados.json.

export const postIpva2027Eletrico: BlogPost = {
  slug: 'ipva-2027-carro-eletrico-estados',
  title: 'IPVA 2027 do carro elétrico: quem isenta, quem dá desconto e quem cobra tudo',
  seoTitles: [
    'IPVA 2027 de carro elétrico: a regra de cada estado',
    'Carro elétrico paga IPVA em 2027? Veja os 27 estados',
    'Isenção de IPVA para carro elétrico em 2027, estado por estado',
  ],
  metaDescription: 'Lemos a lei dos 27 estados. Em 2027, 3 isentam qualquer carro elétrico, 6 isentam com condição, 6 cobram menos e 11 cobram como carro comum.',
  publishedAt: '2026-12-03',
  categoria: 'Estudos',
  capa: {
    src: '/images/blog/ipva-2027-carro-eletrico-estados.png',
    og: '/images/blog/ipva-2027-carro-eletrico-estados-1200.png',
    alt: 'Mapa do Brasil em quadrados, um por estado, pintado pela regra do IPVA 2027 do carro elétrico, ao lado do título do estudo.',
    largura: 1600,
    altura: 836,
  },
  content: [
    {
      type: 'intro',
      text: 'Pegue o mesmo carro elétrico, com a mesma nota fiscal, e emplaque em dois endereços. Em São Paulo, o IPVA de 2027 vai ser de 4% do valor do carro, igual ao de um sedã a gasolina. Em Pernambuco, zero. Não existe regra nacional, cada estado decide a sua e muda quando quer. Lemos a lei em vigor dos 27, na fonte oficial, e o resultado parece sorteio de quermesse: **3 estados isentam qualquer carro elétrico, 6 isentam com condição, 6 cobram menos que do carro comum e 11 cobram como se fosse um carro qualquer.** Mato Grosso do Sul ficou de fora da conta, porque a lei de lá permite um desconto que não encontramos aplicado. Para o IPVA do carro a combustão, a conta de cada estado está na nossa [calculadora do IPVA 2027](/ipva-2027).',
    },
    {
      type: 'heading',
      heading: 'Isenção de verdade, só em três',
      text: 'Isenção sem teto de valor e sem perguntar onde o carro foi comprado existe na Paraíba, em Pernambuco e no Rio Grande do Sul. Nos dois primeiros, a lei fala em motor "unicamente elétrico", então o híbrido fica de fora e paga a alíquota normal, 2,5% na Paraíba e 2,4% em Pernambuco. No Rio Grande do Sul, a lei do IPVA isenta o veículo de força motriz elétrica e a Receita Estadual concede o benefício sozinha, sem pedido.\n\nDois são vizinhos no Nordeste e o terceiro fica no extremo Sul, cada um com a sua lei e sem combinação nenhuma entre eles. É o retrato do IPVA no Brasil: 27 donos para o mesmo imposto.',
    },
    {
      type: 'heading',
      heading: 'Isenta, mas leia o contrato',
      text: 'Em outros seis lugares a isenção existe, só que com letra miúda, como promoção de supermercado que vale só para quem leva três.\n\n- **Bahia:** isento o carro 100% elétrico de até R$ 300 mil.\n- **Pará:** isento o carro só elétrico de até R$ 150 mil, pelo valor da nota da primeira compra.\n- **Maranhão:** isento se o carro foi comprado em concessionária do estado.\n- **Tocantins:** isento em 2026 e 2027 se comprado em concessionária do estado, e depois o desconto vai diminuindo até 2030.\n- **Distrito Federal:** isento o elétrico e o híbrido comprados em revendedor do DF, e a lei que dá a isenção vale até 31 de dezembro de 2027.\n- **Minas Gerais:** isento só o carro novo fabricado em Minas, até 36.000 Ufemgs. O elétrico feito fora de Minas paga 4%.\n\nNo Maranhão, no Tocantins e no DF, quem compra elétrico usado de particular deve confirmar com a Secretaria da Fazenda antes de contar com a isenção, porque a lei amarra o benefício à compra em loja do próprio estado.',
    },
    {
      type: 'heading',
      heading: 'Quem cobra menos, e quanto',
      text: 'O Rio de Janeiro cobra 0,5% do elétrico, contra 4% do carro comum, sem teto e sem prazo. Entre os estados que cobram alguma coisa do elétrico, é a maior distância para o carro comum, 3,5 pontos. O Piauí cobra 1% e o Amazonas, 1,5%. Em Alagoas, o elétrico novo não paga no ano da compra, paga 0,5% no ano seguinte e 1% depois disso.\n\nNo Rio Grande do Norte o caminho é o inverso: a isenção acabou em 2025 e a alíquota do elétrico sobe meio ponto por ano até 1,5%, a metade da cobrada do carro comum. No Amapá, a lei em vigor dá isenção para compras até o fim de 2026 e cobra 0,5% em 2027, mas a Assembleia aprovou em 27 de novembro estender a isenção até 2029. Até a data desta conferência, não encontramos a sanção publicada.',
    },
    {
      type: 'heading',
      heading: 'Quem cobra como carro comum',
      text: 'São onze: Acre, Ceará, Espírito Santo, Goiás, Mato Grosso, Paraná, Rondônia, Roraima, Santa Catarina, Sergipe e São Paulo. Em três deles o elétrico já teve vantagem e perdeu. No Paraná, a isenção acabou em 31 de dezembro de 2023 e hoje o elétrico paga 1,9%, a mesma alíquota de qualquer carro. Em Roraima, a isenção criada em 2024 foi derrubada pelo STF. No Ceará, a alíquota do elétrico começou em 0,5% em 2021 e subiu meio ponto por ano até a alíquota cheia de cada faixa de potência. Em 2027, a última faixa chega lá, e o elétrico paga de 2,5% a 3,5%, como o carro comum.\n\nEm Mato Grosso não há regra para o elétrico, mas qualquer carro novo comprado em concessionária do estado não paga IPVA no primeiro emplacamento, benefício prorrogado até o fim de 2028. Em São Paulo, quem tem desconto é o híbrido com motor a etanol de até R$ 250 mil, valor corrigido pela inflação: 1% em 2027. O elétrico puro paga 4%.\n\nFaz sentido cobrar do elétrico o mesmo que do carro a gasolina? Para esses onze estados, faz. Para o caixa deles, carro é carro.',
    },
    {
      type: 'table',
      columns: ['Estado (UF)', 'Regra para o carro elétrico em 2027', 'Base legal'],
      rows: [
        ['Acre (AC)', 'Não tem isenção nem alíquota menor para elétrico: paga 2%, como qualquer carro de passeio.', 'LC 483/2024, art. 13 e art. 25, I'],
        ['Alagoas (AL)', 'Isento no ano da compra do carro elétrico novo, 0,5% no ano seguinte e 1% a partir do segundo ano.', 'Lei 6.555/2004, art. 6º, XVIII e art. 8º, III'],
        ['Amapá (AP)', 'Pela lei em vigor, a isenção vale para compras até 31/12/2026 e a cobrança começa em 0,5% em 2027, sobe para 1% em 2028, 2% em 2029 e 3% depois. A Assembleia aprovou em 27/11/2026 estender a isenção até 2029, mas a sanção ainda não foi publicada.', 'Lei 3.152/2024, art. 37'],
        ['Amazonas (AM)', 'Alíquota de 1,5% para carro com motor elétrico, contra 2% do carro de passeio comum.', 'Decreto 53.412/2026 (art. 9º, V do Regulamento do IPVA)'],
        ['Bahia (BA)', 'Isento o carro 100% elétrico de até R$ 300 mil. Acima desse valor, paga 2,5%.', 'Lei 6.348/1991, art. 4º (Sefaz-BA)'],
        ['Ceará (CE)', 'A alíquota menor do elétrico começou em 0,5% em 2021 e subiu 0,5 ponto por ano até a alíquota cheia de cada faixa de potência: a de até 100 cv chegou em 2025, a de até 180 cv em 2026 e a de mais de 180 cv chega em 2027. Em 2027 o elétrico paga como carro comum, de 2,5% a 3,5% pela potência.', 'Lei 12.023/1992, art. 6º-A e art. 6º, IV'],
        ['Distrito Federal (DF)', 'Isento o carro elétrico ou híbrido comprado em revendedor do DF por consumidor sem dívida ativa no DF. A lei que dá a isenção vale até 31/12/2027.', 'Lei 6.466/2019, art. 2º, XIII e § 6º'],
        ['Espírito Santo (ES)', 'Não tem isenção nem alíquota menor para elétrico: paga 2%, como qualquer carro de passeio.', 'Lei 6.999/2001, art. 12, I'],
        ['Goiás (GO)', 'Não tem isenção nem alíquota menor para elétrico no IPVA: paga 3% até 100 cv e 3,75% acima, como carro comum.', 'Lei 11.651/1991, arts. 93 e 94'],
        ['Maranhão (MA)', 'Isento o carro movido só a eletricidade comprado em concessionária estabelecida no Maranhão. Comprado fora, paga como carro comum.', 'Lei 7.799/2002, art. 92, XI'],
        ['Mato Grosso (MT)', 'Não tem regra própria para elétrico. Vale a isenção que todo carro novo tem no primeiro emplacamento, se comprado em concessionária de Mato Grosso (prorrogada até 31/12/2028). Depois disso, paga como carro comum.', 'Portaria Sefaz-MT 196/2025 (sem regra para elétrico)'],
        ['Mato Grosso do Sul (MS)', 'A lei autoriza o governo a reduzir até 70% do IPVA do carro elétrico, mas não achei o ato que aplica essa redução. Sem ele, o elétrico paga 3%, como carro comum.', 'Lei 1.810/1997, art. 153, II'],
        ['Minas Gerais (MG)', 'Isento só o carro elétrico ou híbrido novo fabricado em Minas Gerais, com preço de até 36.000 Ufemgs. Elétrico feito fora de Minas, ou usado, paga 4%.', 'Lei 14.937/2003, art. 3º, XIX'],
        ['Paraná (PR)', 'A isenção do elétrico acabou em 31/12/2023. Hoje paga 1,9%, a mesma alíquota do carro comum, que no Paraná é a menor do país.', 'Lei 14.260/2003, art. 14, XIII'],
        ['Paraíba (PB)', 'Isento todo carro movido a motor unicamente elétrico, sem teto de valor.', 'Lei 11.007/2017, art. 4º, XIX'],
        ['Pará (PA)', 'Isento o carro só elétrico, novo ou usado, de até R$ 150 mil pelo valor da nota fiscal da primeira compra. Acima disso, paga 2,5%.', 'Lei 6.017/1996, art. 3º, XVII e § 6º'],
        ['Pernambuco (PE)', 'Isento todo carro movido a motor unicamente elétrico, sem teto de valor.', 'Lei 10.849/1992, art. 13-C, XIII'],
        ['Piauí (PI)', 'Alíquota de 1% para carro movido só a motor elétrico, contra 2,5% a 3% do carro comum.', 'Lei 4.548/1992, art. 14, I'],
        ['Rio Grande do Norte (RN)', 'A isenção acabou em 2025. O elétrico começou a pagar 0,5% e a alíquota sobe meio ponto por ano até a metade da do carro comum, ou seja, 1,5%.', 'Lei 6.967/1996, art. 4º-A'],
        ['Rio Grande do Sul (RS)', 'Isento o veículo de força motriz elétrica, sem teto de valor. A Receita Estadual concede a isenção de forma automática.', 'Lei 8.115/1985, art. 4º, II'],
        ['Rio de Janeiro (RJ)', 'Alíquota de 0,5% para carro só elétrico, contra 4% do carro comum, sem teto de valor e sem prazo.', 'Lei 2.877/1997, art. 10, VII'],
        ['Rondônia (RO)', 'Não tem isenção nem alíquota menor para elétrico: paga como carro comum, 2% ou 3%.', 'Lei 950/2000, art. 5º e art. 6º'],
        ['Roraima (RR)', 'A isenção criada em 2024 foi derrubada pelo STF em 2025 (ADI 7728). Paga 3%, como carro comum.', 'Lei 59/1993, art. 98, IX (STF, ADI 7728)'],
        ['Santa Catarina (SC)', 'Não tem isenção nem alíquota menor para elétrico: paga 2%, como qualquer carro de passeio.', 'Lei 7.543/1988, art. 5º, I'],
        ['Sergipe (SE)', 'Não tem isenção nem alíquota menor para elétrico: paga 2,5% ou 3%, como carro comum. Há projeto na Assembleia (PL 114/2026), ainda sem aprovação.', 'Lei 7.655/2013'],
        ['São Paulo (SP)', 'Não tem isenção nem alíquota menor para o carro só elétrico: paga 4%, como carro comum. Quem tem desconto é o híbrido a etanol de até R$ 250 mil (atualizado pela inflação): 1% em 2027.', 'Lei 13.296/2008, art. 9º, III'],
        ['Tocantins (TO)', 'Isento em 2026 e 2027 o carro elétrico ou híbrido comprado em concessionária do Tocantins. Em 2028, 2029 e 2030 o carro novo que entrou isento tem a base reduzida em 50%, 40% e 30%.', 'Lei 1.287/2001, art. 71, XIX (Lei 5.061/2026)'],
      ],
      caption: 'Carro de passeio 100% elétrico, regra em vigor para 2027. Leis conferidas em 3 de dezembro de 2026, com os links na seção Fontes. Mato Grosso do Sul ficou como a confirmar.',
    },
    {
      type: 'heading',
      heading: 'O que isso muda na compra de um elétrico usado',
      text: 'O IPVA segue o endereço de registro do carro, não o do anúncio. Um elétrico comprado em Pernambuco e registrado em São Paulo sai da isenção e passa a seguir a regra paulista, de 4%. O caminho contrário também vale. Antes de fazer a conta da parcela, faça a do imposto no estado onde o carro vai morar.\n\nE fique de olho no calendário. No Distrito Federal a isenção tem data para acabar, no fim de 2027, e no Tocantins também. No Amapá, a decisão do governador vai dizer se 2027 é ano de isenção ou de 0,5%. Em IPVA de elétrico, o que vale hoje pode não valer no ano que vem.',
    },
    {
      type: 'faq',
      heading: 'Perguntas frequentes',
      faq: [
        {
          q: 'Carro elétrico paga IPVA em 2027?',
          a: 'Depende do estado. Paraíba, Pernambuco e Rio Grande do Sul isentam qualquer carro só elétrico. Bahia, Pará, Maranhão, Tocantins, Distrito Federal e Minas Gerais isentam com condição. Rio de Janeiro, Amapá, Piauí, Amazonas, Alagoas e Rio Grande do Norte cobram alíquota menor. Os outros onze cobram como carro comum.',
        },
        {
          q: 'Qual estado cobra menos IPVA de carro elétrico?',
          a: 'Entre os que cobram, o Rio de Janeiro tem a menor alíquota fixa, 0,5%, contra 4% do carro comum. O Amapá prevê 0,5% em 2027 pela lei em vigor, mas a prorrogação da isenção até 2029 aguarda sanção.',
        },
        {
          q: 'Carro híbrido tem isenção de IPVA?',
          a: 'Em poucos estados. Distrito Federal, Minas Gerais e Tocantins tratam o híbrido como o elétrico. Rio de Janeiro, Amazonas, Alagoas e Amapá cobram alíquota menor do híbrido. Em São Paulo, o híbrido com motor a etanol de até R$ 250 mil, valor corrigido pela inflação, paga 1% em 2027. Nos demais, o híbrido paga como carro comum.',
        },
        {
          q: 'São Paulo isenta carro elétrico?',
          a: 'Não. Em São Paulo o carro só elétrico paga 4% em 2027, a mesma alíquota dos outros carros. O desconto paulista é do híbrido com motor a etanol dentro do teto de valor.',
        },
      ],
    },
    {
      type: 'cta',
      text: 'Elétrico usado também tem passado. Antes de fechar, veja o que consta na placa: restrição, leilão, sinistro, gravame e recall.',
      ctaLabel: 'Consultar a placa antes de fechar',
      ctaTo: '/',
    },
    {
      type: 'heading',
      heading: 'Fontes',
      text: '- [Acre: LC 483/2024, art. 13 e art. 25, I](https://legis.ac.gov.br/detalhar/6246)\n- [Alagoas: Lei 6.555/2004, art. 6º, XVIII e art. 8º, III](https://sapl.al.al.leg.br/media/sapl/public/normajuridica/2023/2797/lei_no_9.093_de_11_de_dezembro_de_2023.pdf)\n- [Amapá: Lei 3.152/2024, art. 37](https://diofe.portal.ap.gov.br/apifront/portal/edicoes/imprimir_materia/92685/2339)\n- [Amazonas: Decreto 53.412/2026 (art. 9º, V do Regulamento do IPVA)](https://legisla.imprensaoficial.am.gov.br/diario_am/41534/2026/1/17916?o=1)\n- [Bahia: Sefaz-BA, isenções do IPVA](https://www.sefaz.ba.gov.br/inspetoria-eletronica/ipva/informacoes/)\n- [Ceará: Sefaz-CE, isenções e descontos do IPVA](https://portalservicos.sefaz.ce.gov.br/tema-geral+ipva+informacoes-gerais-de-ipva+duvidas-sobre-isencoes-e-descontos+650360efd048b208a53df6f1)\n- [Distrito Federal: Lei 6.466/2019, art. 2º, XIII e § 6º](https://www.sinj.df.gov.br/sinj/Norma/fa7ffe3f361e4953913e363ffb7a8a53/Lei_6466_27_12_2019.html)\n- [Espírito Santo: Lei 6.999/2001, art. 12, I](https://sefaz.es.gov.br/media/Receita%20Estadual/Legislacao/Lei%206.999%20-%20Atualizada.pdf)\n- [Goiás: Lei 11.651/1991, arts. 93 e 94](https://appasp.economia.go.gov.br/legislacao/arquivos/Cte/CTE.htm)\n- [Maranhão: Lei 7.799/2002, art. 92, XI](https://www.al.ma.leg.br/sitealema/wp-content/uploads/diarios/DIARIO184-06-12-18.pdf)\n- [Mato Grosso: Sefaz-MT, isenção do carro novo comprado no estado até 2028](https://www5.sefaz.mt.gov.br/w/governo-de-mt-prorroga-at%C3%A9-2028-benef%C3%ADcio-fiscal-que-isenta-ipva-de-ve%C3%ADculos-novos)\n- [Mato Grosso do Sul: Lei 1.810/1997, art. 153](https://aacpdappls.net.ms.gov.br/appls/legislacao/serc/legato.nsf/23b657614c182061042579c80053770d/9b9e5fd2565751de042579cf004d33a6)\n- [Minas Gerais: Lei 14.937/2003, art. 3º, XIX](https://www.almg.gov.br/legislacao-mineira/texto/LEI/14937/2003/)\n- [Paraná: Lei 14.260/2003, art. 14, XIII](https://www.legislacao.pr.gov.br/legislacao/exibirAto.do?action=iniciarProcesso&codAto=6253&codItemAto=46361)\n- [Paraíba: Lei 11.007/2017, art. 4º, XIX](https://www.sefaz.pb.gov.br/legislacao/34-leis/65-ipva/5032-lei-n-11-007-de-06-de-novembro-de-2017)\n- [Pará: Lei 6.017/1996, art. 3º, XVII e § 6º](https://bancodeleis.alepa.pa.gov.br/arquivos/lei11282_2025_33352.pdf)\n- [Pernambuco: Lei 10.849/1992, art. 13-C, XIII](https://legis.alepe.pe.gov.br/texto.aspx?id=6962)\n- [Piauí: Lei 4.548/1992, art. 14, I](https://sapl.al.pi.leg.br/media/sapl/public/normajuridica/2019/4434/7192_2019.pdf)\n- [Rio Grande do Norte: Lei 6.967/1996, art. 4º-A](https://www.al.rn.leg.br/storage/legislacao/2025/0v7xxbbydx15hpw1fa1bk4c2hvdtl1.pdf)\n- [Rio Grande do Sul: Receita Estadual, isenção do veículo de força motriz elétrica](https://receita.fazenda.rs.gov.br/servicos-a-empresas/servicos?servico=1903)\n- [Rio de Janeiro: Lei 2.877/1997, art. 10, VII](http://alerjln1.alerj.rj.gov.br/contlei.nsf/c8aa0900025feef6032564ec0060dfff/fa1a422b516211130325657a0064293f?OpenDocument)\n- [Rondônia: Lei 950/2000, art. 5º e art. 6º](https://ditel.casacivil.ro.gov.br/cotel/Livros/Files/L950%20-%20COMPILADA.pdf)\n- [Roraima: Lei 59/1993, art. 98, IX (STF, ADI 7728)](https://www.sefaz.rr.gov.br/downloads/legislacao?file=02+-+LEGISLACAO+ESTADUAL/02+-+CODIGO+TRIBUTARIO+ESTADUAL+-+ATUALIZADO+-+LEI+N+59-93/CODIGO+TRIBUTARIO+ESTADUAL+Lei+n.+059+de+28.12.93+-+Atualizado+at+MAIO+2025.pdf)\n- [Santa Catarina: Lei 7.543/1988, art. 5º, I](https://legislacao.sef.sc.gov.br/legtrib_internet/html/Leis/1988/Lei_88_7543_pas.htm)\n- [Sergipe: Lei 7.655/2013](https://aleselegis.al.se.leg.br/Arquivo/Documents/legislacao/html/l76552013.html)\n- [São Paulo: Lei 13.296/2008, art. 9º, III](https://www.al.sp.gov.br/repositorio/legislacao/lei/2024/lei-18065-18.12.2024.html)\n- [Tocantins: Lei 1.287/2001, art. 71, XIX (Lei 5.061/2026)](https://al.to.leg.br/arquivo/81325)\n- [Amapá: Diário do Amapá, Assembleia aprova prorrogação da isenção até 2029](https://www.diariodoamapa.com.br/cadernos/politica/alap-aprova-prorrogacao-da-isencao-do-ipva-para-veiculos-eletricos-e-hibridos-ate-2029/)\n- [Roraima: STF invalida a lei que isentava carros elétricos do IPVA (ADI 7728)](https://noticias.stf.jus.br/?p=96388)\n- [Mato Grosso do Sul: Diário Oficial nº 12.340, Lei 6.654/2026 (alíquota de 3% em 2027)](https://assets.imprensaoficial.ms.gov.br/public/prd/Diario%20Oficial/2026/11/26/DO12340_26_11_2026.pdf)\n- [Paraná: Secretaria da Fazenda, IPVA com alíquota de 1,9%](https://www.fazenda.pr.gov.br/Noticia/Com-aliquota-de-19-e-desconto-vista-Fazenda-divulga-datas-do-IPVA-2026)\n- [Ceará: Sefaz-CE, alíquotas do IPVA por potência](https://portalservicos.sefaz.ce.gov.br/conteudo-geral+aliquotas-praticadas-para-o-calculo-de-ipva+64da50f5170f5a26dc5e8ad9)\n- [São Paulo: Lei 13.296/2008 consolidada (alíquota de 4%)](https://www.al.sp.gov.br/repositorio/legislacao/lei/2008/lei-13296-23.12.2008.html)',
    },
  ],
}
