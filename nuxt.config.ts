import { scriptsDeAnalytics } from './shared/analytics-tags'
import { BASE_LEILAO_TEXTO } from './shared/base-leilao'
import { urlsDoBlog } from './data/blog-indice'
import { IBV_SLUG_ANTIGO } from './data/ibv-posts'
import { fileURLToPath } from 'node:url'
import { paginasSoEmPortugues, comVersaoEn } from './shared/idiomas-rotas'
import { BASE_URL } from './shared/idiomas'
import { STORAGE_DO_CACHE } from './shared/cache-de-rotas'

export default defineNuxtConfig({
  compatibilityDate: "2025-01-01",

  modules: ["@nuxtjs/i18n", "@nuxtjs/seo", "@nuxtjs/sitemap", "@nuxt/image", "@vite-pwa/nuxt"],

  // English under /en (Nov 6, 2026). PT stays the default with no prefix, so
  // every PT URL is unchanged. The language comes from the IP (server
  // middleware zz-idioma-por-ip.ts) or the PT | EN switcher, never from
  // Accept-Language. Only the pages listed in shared/idiomas.ts get /en; the
  // rest is listed here with en: false (scanned from pages/).
  i18n: {
    locales: [
      { code: "pt-BR", language: "pt-BR", name: "Português", file: "pt-BR.ts" },
      { code: "en", language: "en", name: "English", file: "en.ts" },
    ],
    defaultLocale: "pt-BR",
    strategy: "prefix_except_default",
    detectBrowserLanguage: false,
    customRoutes: "config",
    pages: paginasSoEmPortugues(fileURLToPath(new URL("./pages", import.meta.url))),
    baseUrl: BASE_URL,
  },

  // GEO: explicit allow for AI crawlers + standard SEO bots.
  // @nuxtjs/robots generates /robots.txt from this config.
  robots: {
    sitemap: 'https://placacompleta.com.br/sitemap.xml',
    // disallow /api/ em CADA grupo: bot casa com o grupo mais especifico e
    // ignora o '*' (os crawlers de IA martelavam /api/csp-report, que e
    // anunciado no header CSP de toda pagina - crawl budget desperdicado)
    groups: [
      {
        userAgent: ['*'],
        allow: ['/', '/llms', '/llms.txt', '/llms/json'],
        disallow: ['/api/'],
        // GEO: presenca ativa em respostas de agentes/IA (casa com /llms).
        // https://contentsignals.org
        contentSignal: { search: 'yes', 'ai-input': 'yes', 'ai-train': 'yes' },
      },
      { userAgent: ['GPTBot'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['ChatGPT-User'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['OAI-SearchBot'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['ClaudeBot'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['anthropic-ai'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['Claude-Web'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['PerplexityBot'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['Perplexity-User'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['Google-Extended'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['CCBot'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['Applebot-Extended'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['Meta-ExternalAgent'], allow: '/', disallow: ['/api/'] },
      { userAgent: ['Bytespider'], allow: '/', disallow: ['/api/'] },
    ],
  },

  image: {
    format: ["webp", "png"],
    quality: 85,
    screens: {
      xs: 320,
      sm: 640,
      md: 768,
      lg: 1024,
      xl: 1280,
    },
  },

  pwa: {
    registerType: 'autoUpdate',
    filename: 'sw.js',
    manifestFilename: 'manifest.json',
    manifest: {
      name: 'PlacaCompleta',
      short_name: 'PlacaCompleta',
      lang: 'pt-BR',
      display: 'standalone',
      orientation: 'portrait-primary',
      theme_color: '#001233',
      background_color: '#ffffff',
      icons: [
        {
          src: 'pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
        },
        {
          src: 'pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png',
        },
        {
          src: 'maskable-icon.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable',
        },
      ],
    },
    workbox: {
      // No navigateFallback: site is SSR, so '/' is not precached. Workbox
      // would otherwise throw "non-precached-url" on every navigation.
      navigateFallback: null,
    },
    devOptions: {
      enabled: process.env.NODE_ENV === 'development',
      type: 'module',
    },
  },

  site: {
    url: "https://placacompleta.com.br",
    name: "PlacaCompleta",
    description:
      "Antes de fechar negócio, veja o que o vendedor não conta: registro de leilão, roubo, gravame, multas e recall pendente. Consulta pela placa e relatório completo na hora.",
    defaultLocale: "pt-BR",
  },

  sitemap: {
    // With @nuxtjs/i18n installed the sitemap module would split into one
    // sitemap per locale and invent /en for every page. Off: the PT list
    // below stays exactly as it was, and the /en pages are added by hand.
    autoI18n: false,
    urls: comVersaoEn([
      "/",
      "/sobre",
      "/contato",
      "/para-empresas",
      "/consulta-placa",
      "/consulta-gratis",
      "/como-consultar-placa",
      "/tabela-fipe-por-placa",
      "/ipva-2027",
      "/carro-de-leilao",
      "/carro-de-leilao/como-saber",
      "/como-saber-se-o-carro-e-roubado",
      // Cluster de compra (shared/cluster-compra.ts)
      "/laudo-cautelar",
      "/historico-veicular",
      "/consulta-veicular-completa",
      "/consulta-leilao-veiculo",
      // Cluster /consultar/{tema} (shared/consultar-temas.ts)
      "/consultar",
      "/consultar/gravame",
      "/consultar/leilao",
      "/consultar/recall",
      "/consultar/multas",
      "/consultar/roubo-furto",
      "/consultar/fipe",
      // Artigos "O que e" (shared/artigos-o-que-e.ts)
      "/o-que-e",
      "/o-que-e/renavam",
      "/o-que-e/gravame",
      "/o-que-e/intencao-de-gravame",
      "/o-que-e/renajud",
      "/o-que-e/multas-renainf",
      // pSEO: modelo de leilao (uma pagina por modelo, ver shared/leilao-modelos.ts)
      "/carro-de-leilao/gol",
      "/carro-de-leilao/uno",
      "/carro-de-leilao/palio",
      "/carro-de-leilao/corsa",
      "/carro-de-leilao/celta",
      "/carro-de-leilao/voyage",
      "/carro-de-leilao/strada",
      "/carro-de-leilao/vectra",
      "/carro-de-leilao/saveiro",
      "/carro-de-leilao/onix",
      "/carro-de-leilao/fox",
      "/carro-de-leilao/astra",
      "/carro-de-leilao/sandero",
      "/carro-de-leilao/s10",
      "/carro-de-leilao/corolla",
      "/carro-de-leilao/hb20",
      "/carro-de-leilao/compass",
      "/carro-de-leilao/t-cross",
      "/carro-de-leilao/sw4",
      // pSEO: vehicle types
      "/consultar-placa-de-carro",
      "/consultar-placa-de-moto",
      "/consultar-placa-de-caminhao",
      "/consultar-placa-de-onibus",
      "/consultar-placa-de-van",
      // pSEO: states
      "/consultar-placa",
      "/consultar-placa/acre",
      "/consultar-placa/alagoas",
      "/consultar-placa/amapa",
      "/consultar-placa/amazonas",
      "/consultar-placa/bahia",
      "/consultar-placa/ceara",
      "/consultar-placa/distrito-federal",
      "/consultar-placa/espirito-santo",
      "/consultar-placa/goias",
      "/consultar-placa/maranhao",
      "/consultar-placa/mato-grosso",
      "/consultar-placa/mato-grosso-do-sul",
      "/consultar-placa/minas-gerais",
      "/consultar-placa/para",
      "/consultar-placa/paraiba",
      "/consultar-placa/parana",
      "/consultar-placa/pernambuco",
      "/consultar-placa/piaui",
      "/consultar-placa/rio-de-janeiro",
      "/consultar-placa/rio-grande-do-norte",
      "/consultar-placa/rio-grande-do-sul",
      "/consultar-placa/rondonia",
      "/consultar-placa/roraima",
      "/consultar-placa/santa-catarina",
      "/consultar-placa/sao-paulo",
      "/consultar-placa/sergipe",
      "/consultar-placa/tocantins",
      // pSEO: capital cities
      "/consultar-placa/capital/sao-paulo",
      "/consultar-placa/capital/rio-de-janeiro",
      "/consultar-placa/capital/brasilia",
      "/consultar-placa/capital/fortaleza",
      "/consultar-placa/capital/salvador",
      "/consultar-placa/capital/belo-horizonte",
      "/consultar-placa/capital/manaus",
      "/consultar-placa/capital/curitiba",
      "/consultar-placa/capital/recife",
      "/consultar-placa/capital/porto-alegre",
      "/consultar-placa/capital/goiania",
      "/consultar-placa/capital/belem",
      "/consultar-placa/capital/sao-luis",
      "/consultar-placa/capital/maceio",
      "/consultar-placa/capital/natal",
      "/consultar-placa/capital/campo-grande",
      "/consultar-placa/capital/teresina",
      "/consultar-placa/capital/joao-pessoa",
      "/consultar-placa/capital/florianopolis",
      "/consultar-placa/capital/aracaju",
      "/consultar-placa/capital/cuiaba",
      "/consultar-placa/capital/porto-velho",
      "/consultar-placa/capital/macapa",
      "/consultar-placa/capital/rio-branco",
      "/consultar-placa/capital/boa-vista",
      "/consultar-placa/capital/palmas",
      "/consultar-placa/capital/vitoria",
      // pSEO: FIPE brands and models
      "/tabela-fipe",
      "/tabela-fipe/volkswagen",
      "/tabela-fipe/volkswagen-gol",
      "/tabela-fipe/volkswagen-polo",
      "/tabela-fipe/volkswagen-saveiro",
      "/tabela-fipe/volkswagen-t-cross",
      "/tabela-fipe/volkswagen-virtus",
      "/tabela-fipe/volkswagen-nivus",
      "/tabela-fipe/volkswagen-amarok",
      "/tabela-fipe/volkswagen-taos",
      "/tabela-fipe/volkswagen-tiguan",
      "/tabela-fipe/volkswagen-voyage",
      "/tabela-fipe/volkswagen-fox",
      "/tabela-fipe/volkswagen-up",
      "/tabela-fipe/volkswagen-jetta",
      "/tabela-fipe/volkswagen-golf",
      "/tabela-fipe/volkswagen-fusca",
      "/tabela-fipe/fiat",
      "/tabela-fipe/fiat-argo",
      "/tabela-fipe/fiat-mobi",
      "/tabela-fipe/fiat-strada",
      "/tabela-fipe/fiat-toro",
      "/tabela-fipe/fiat-pulse",
      "/tabela-fipe/fiat-fastback",
      "/tabela-fipe/fiat-cronos",
      "/tabela-fipe/fiat-uno",
      "/tabela-fipe/fiat-palio",
      "/tabela-fipe/fiat-siena",
      "/tabela-fipe/fiat-fiorino",
      "/tabela-fipe/fiat-ducato",
      "/tabela-fipe/fiat-doblo",
      "/tabela-fipe/fiat-grand-siena",
      "/tabela-fipe/fiat-linea",
      "/tabela-fipe/fiat-500",
      "/tabela-fipe/chevrolet",
      "/tabela-fipe/chevrolet-onix",
      "/tabela-fipe/chevrolet-onix-plus",
      "/tabela-fipe/chevrolet-tracker",
      "/tabela-fipe/chevrolet-s10",
      "/tabela-fipe/chevrolet-spin",
      "/tabela-fipe/chevrolet-montana",
      "/tabela-fipe/chevrolet-equinox",
      "/tabela-fipe/chevrolet-cruze",
      "/tabela-fipe/chevrolet-prisma",
      "/tabela-fipe/chevrolet-cobalt",
      "/tabela-fipe/chevrolet-celta",
      "/tabela-fipe/chevrolet-corsa",
      "/tabela-fipe/chevrolet-trailblazer",
      "/tabela-fipe/chevrolet-meriva",
      "/tabela-fipe/hyundai",
      "/tabela-fipe/hyundai-hb20",
      "/tabela-fipe/hyundai-hb20s",
      "/tabela-fipe/hyundai-creta",
      "/tabela-fipe/hyundai-tucson",
      "/tabela-fipe/hyundai-ix35",
      "/tabela-fipe/hyundai-santa-fe",
      "/tabela-fipe/hyundai-hb20x",
      "/tabela-fipe/hyundai-azera",
      "/tabela-fipe/hyundai-i30",
      "/tabela-fipe/hyundai-veloster",
      "/tabela-fipe/hyundai-elantra",
      "/tabela-fipe/toyota",
      "/tabela-fipe/toyota-corolla",
      "/tabela-fipe/toyota-corolla-cross",
      "/tabela-fipe/toyota-hilux",
      "/tabela-fipe/toyota-hilux-sw4",
      "/tabela-fipe/toyota-yaris",
      "/tabela-fipe/toyota-rav4",
      "/tabela-fipe/toyota-etios",
      "/tabela-fipe/toyota-camry",
      "/tabela-fipe/toyota-prius",
      "/tabela-fipe/toyota-bandeirante",
      "/tabela-fipe/honda",
      "/tabela-fipe/honda-civic",
      "/tabela-fipe/honda-hr-v",
      "/tabela-fipe/honda-city",
      "/tabela-fipe/honda-fit",
      "/tabela-fipe/honda-wr-v",
      "/tabela-fipe/honda-cr-v",
      "/tabela-fipe/honda-accord",
      "/tabela-fipe/honda-zr-v",
      "/tabela-fipe/renault",
      "/tabela-fipe/renault-kwid",
      "/tabela-fipe/renault-duster",
      "/tabela-fipe/renault-sandero",
      "/tabela-fipe/renault-logan",
      "/tabela-fipe/renault-captur",
      "/tabela-fipe/renault-oroch",
      "/tabela-fipe/renault-master",
      "/tabela-fipe/renault-clio",
      "/tabela-fipe/jeep",
      "/tabela-fipe/jeep-renegade",
      "/tabela-fipe/jeep-compass",
      "/tabela-fipe/jeep-commander",
      "/tabela-fipe/jeep-wrangler",
      "/tabela-fipe/jeep-grand-cherokee",
      "/tabela-fipe/jeep-cherokee",
      "/tabela-fipe/ford",
      "/tabela-fipe/ford-ka",
      "/tabela-fipe/ford-ecosport",
      "/tabela-fipe/ford-ranger",
      "/tabela-fipe/ford-territory",
      "/tabela-fipe/ford-bronco-sport",
      "/tabela-fipe/ford-fiesta",
      "/tabela-fipe/ford-focus",
      "/tabela-fipe/ford-fusion",
      "/tabela-fipe/ford-maverick",
      "/tabela-fipe/ford-f-250",
      "/tabela-fipe/nissan",
      "/tabela-fipe/nissan-kicks",
      "/tabela-fipe/nissan-frontier",
      "/tabela-fipe/nissan-versa",
      "/tabela-fipe/nissan-sentra",
      "/tabela-fipe/nissan-march",
      "/tabela-fipe/nissan-livina",
      "/tabela-fipe/peugeot",
      "/tabela-fipe/peugeot-208",
      "/tabela-fipe/peugeot-2008",
      "/tabela-fipe/peugeot-3008",
      "/tabela-fipe/peugeot-308",
      "/tabela-fipe/peugeot-207",
      "/tabela-fipe/peugeot-206",
      "/tabela-fipe/citroen",
      "/tabela-fipe/citroen-c3",
      "/tabela-fipe/citroen-c4-cactus",
      "/tabela-fipe/citroen-aircross",
      "/tabela-fipe/citroen-c3-aircross",
      "/tabela-fipe/citroen-c4-lounge",
      "/tabela-fipe/mitsubishi",
      "/tabela-fipe/mitsubishi-outlander",
      "/tabela-fipe/mitsubishi-eclipse-cross",
      "/tabela-fipe/mitsubishi-l200-triton",
      "/tabela-fipe/mitsubishi-asx",
      "/tabela-fipe/mitsubishi-pajero",
      "/tabela-fipe/mitsubishi-pajero-sport",
      "/tabela-fipe/mitsubishi-lancer",
      "/tabela-fipe/bmw",
      "/tabela-fipe/bmw-serie-3",
      "/tabela-fipe/bmw-x1",
      "/tabela-fipe/bmw-x3",
      "/tabela-fipe/bmw-x5",
      "/tabela-fipe/bmw-serie-1",
      "/tabela-fipe/bmw-320i",
      "/tabela-fipe/audi",
      "/tabela-fipe/audi-a3",
      "/tabela-fipe/audi-q3",
      "/tabela-fipe/audi-q5",
      "/tabela-fipe/audi-a4",
      "/tabela-fipe/audi-a5",
      "/tabela-fipe/audi-q7",
      "/tabela-fipe/byd",
      "/tabela-fipe/byd-dolphin",
      "/tabela-fipe/byd-dolphin-mini",
      "/tabela-fipe/byd-song-plus",
      "/tabela-fipe/byd-song-pro",
      "/tabela-fipe/byd-seal",
      "/tabela-fipe/byd-tan",
      "/tabela-fipe/byd-han",
      "/tabela-fipe/byd-shark",
      "/tabela-fipe/byd-king",
      "/tabela-fipe/honda-motos",
      "/tabela-fipe/honda-motos-cg-160",
      "/tabela-fipe/honda-motos-cg-150",
      "/tabela-fipe/honda-motos-biz",
      "/tabela-fipe/honda-motos-cb-300",
      "/tabela-fipe/honda-motos-xre-300",
      "/tabela-fipe/honda-motos-pcx",
      "/tabela-fipe/honda-motos-cb-500",
      "/tabela-fipe/honda-motos-cbr-650",
      "/tabela-fipe/honda-motos-pop-110",
      "/tabela-fipe/honda-motos-nxr-160-bros",
      "/tabela-fipe/honda-motos-elite-125",
      "/tabela-fipe/honda-motos-cb-650r",
      "/tabela-fipe/honda-motos-africa-twin",
      "/tabela-fipe/yamaha",
      "/tabela-fipe/yamaha-fazer-250",
      "/tabela-fipe/yamaha-mt-03",
      "/tabela-fipe/yamaha-crosser",
      "/tabela-fipe/yamaha-nmax",
      "/tabela-fipe/yamaha-factor",
      "/tabela-fipe/yamaha-lander",
      "/tabela-fipe/yamaha-mt-07",
      "/tabela-fipe/yamaha-mt-09",
      "/tabela-fipe/yamaha-tenere",
      "/tabela-fipe/yamaha-xtz-150",
      "/tabela-fipe/yamaha-r3",
      "/tabela-fipe/yamaha-xt-660",
      "/tabela-fipe/yamaha-ybr-125",
      "/tabela-fipe/yamaha-neo-125",
      "/tabela-fipe/suzuki-motos",
      "/tabela-fipe/suzuki-motos-intruder-125",
      "/tabela-fipe/suzuki-motos-en-125-yes",
      "/estudos",
    "/seguro/carro-eletrico",
    "/seguro/carro-eletrico/acre",
    "/seguro/carro-eletrico/alagoas",
    "/seguro/carro-eletrico/amapa",
    "/seguro/carro-eletrico/amazonas",
    "/seguro/carro-eletrico/bahia",
    "/seguro/carro-eletrico/ceara",
    "/seguro/carro-eletrico/distrito-federal",
    "/seguro/carro-eletrico/espirito-santo",
    "/seguro/carro-eletrico/goias",
    "/seguro/carro-eletrico/maranhao",
    "/seguro/carro-eletrico/mato-grosso",
    "/seguro/carro-eletrico/mato-grosso-do-sul",
    "/seguro/carro-eletrico/minas-gerais",
    "/seguro/carro-eletrico/para",
    "/seguro/carro-eletrico/paraiba",
    "/seguro/carro-eletrico/parana",
    "/seguro/carro-eletrico/pernambuco",
    "/seguro/carro-eletrico/piaui",
    "/seguro/carro-eletrico/rio-de-janeiro",
    "/seguro/carro-eletrico/rio-grande-do-norte",
    "/seguro/carro-eletrico/rio-grande-do-sul",
    "/seguro/carro-eletrico/rondonia",
    "/seguro/carro-eletrico/roraima",
    "/seguro/carro-eletrico/santa-catarina",
    "/seguro/carro-eletrico/sao-paulo",
    "/seguro/carro-eletrico/sergipe",
    "/seguro/carro-eletrico/tocantins",
    // Blog: indice, tags e posts (inclui o IBV Auto, que saiu de /ibv em
    // 16/out/2026). Gerado de data/blog-indice.ts: post novo entra sozinho.
      ...urlsDoBlog(),
    ]),
    // Paginas noindex NUNCA no sitemap (conferencia SEO 02/out: /admin, /dash,
    // /termos-de-uso e /politica-de-privacidade estavam la, e /admin
    // e /dash ainda ficavam expostos). O modulo descobre as paginas sozinho;
    // esta lista corta. /premium e /placa ja sao noindex e ficam fora tambem.
    exclude: [
      "/admin",
      "/dash",
      "/termos-de-uso",
      "/politica-de-privacidade",
      "/woovi-teste",
      "/premium",
      "/premium/**",
      "/placa/**",
      "/feedback/**",
      "/parceiro",
      "/parceiro/**",
      // English twins of the noindex pages above.
      "/en/termos-de-uso",
      "/en/politica-de-privacidade",
      "/en/premium",
      "/en/premium/**",
      "/en/feedback/**",
    ],
  },

  app: {
    head: {
      htmlAttrs: { lang: "pt-BR" },
      charset: "utf-8",
      viewport: "width=device-width, initial-scale=1",
      meta: [
        {
          name: "description",
          content:
            "Antes de fechar negócio, veja o que o vendedor não conta: registro de leilão, roubo, gravame, multas e recall pendente. Consulta pela placa e relatório completo na hora.",
        },
        {
          name: "keywords",
          content:
            "consulta placa, consulta veicular, histórico de leilão por placa, consulta roubo e furto, gravame, multas por placa, recall, tabela FIPE por placa, placa completa",
        },
        {
          property: "og:title",
          content:
            "PlacaCompleta: o relatório completo do veículo pela placa",
        },
        {
          property: "og:description",
          content:
            `Digite a placa e veja o que o anúncio não conta: restrição, roubo e furto, gravame, recall, valor FIPE e o histórico de leilão, com base em ${BASE_LEILAO_TEXTO}.`,
        },
        { property: "og:type", content: "website" },
        {
          property: "og:image",
          content: "https://placacompleta.com.br/og-image.png",
        },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        {
          property: "og:image:alt",
          content: "PlacaCompleta: relatório completo do veículo pela placa",
        },
        { property: "og:locale", content: "pt_BR" },
        { name: "twitter:card", content: "summary_large_image" },
        {
          name: "twitter:title",
          content:
            "PlacaCompleta: o relatório completo do veículo pela placa",
        },
        {
          name: "twitter:description",
          content:
            `Digite a placa e veja o que o anúncio não conta: restrição, roubo e furto, gravame, recall, valor FIPE e o histórico de leilão, com base em ${BASE_LEILAO_TEXTO}.`,
        },
        {
          name: "twitter:image",
          content: "https://placacompleta.com.br/og-image.png",
        },
        { name: "robots", content: "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" },
        { name: "theme-color", content: "#001233" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      ],
      link: [
        // Hints do gtag so onde o gtag existe (fora de homolog/staging/teste).
        ...(scriptsDeAnalytics({
          desligado: process.env.DISABLE_ANALYTICS === "true",
          gated: process.env.NUXT_PUBLIC_HOMOLOG === "true" || process.env.NUXT_PUBLIC_STAGING === "true",
        }).length
          ? [
              { rel: "preconnect", href: "https://www.googletagmanager.com" },
              { rel: "dns-prefetch", href: "https://www.googletagmanager.com" },
            ]
          : []),
        // Nudge para agentes/LLMs descobrirem o backend de consulta (reverse mullet)
        { rel: "llms", href: "/llms.txt" },
        { rel: "ai-catalog", href: "/.well-known/ai-catalog.json" },
        {
          rel: "icon",
          type: "image/svg+xml",
          href: "/favicon.svg",
        },
        {
          rel: "icon",
          type: "image/png",
          sizes: "48x48",
          href: "/favicon-48.png",
        },
        // favicon.ico real (16/32/48, da mesma arte do favicon.svg). Sem o
        // arquivo em public/, o renderer do Nitro respondia /favicon.ico com uma
        // STRING de 78 bytes (GIF 1x1 em data URI) e o Google Ads mostrava o
        // globo cinza. O static handler serve o public/ antes do renderer.
        {
          rel: "icon",
          type: "image/x-icon",
          sizes: "16x16 32x32 48x48",
          href: "/favicon.ico",
        },
        {
          rel: "apple-touch-icon",
          sizes: "180x180",
          href: "/apple-touch-icon.png",
        },
        {
          rel: "preload",
          href: "/fonts/ibm-plex-mono-700-latin.woff2",
          as: "font",
          type: "font/woff2",
          crossorigin: "",
        },
      ],
      script: [
        // Ads/analytics (GA4/Ads + Bing UET): fora em teste (DISABLE_ANALYTICS)
        // e em homolog/staging; em producao, so ativos em host de producao.
        // Ver shared/analytics-tags.ts (incidente 01/out: purchase falso do homolog).
        ...scriptsDeAnalytics({
          desligado: process.env.DISABLE_ANALYTICS === "true",
          gated: process.env.NUXT_PUBLIC_HOMOLOG === "true" || process.env.NUXT_PUBLIC_STAGING === "true",
        }),
        {
          type: "application/ld+json",
          innerHTML: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "PlacaCompleta",
            description:
              "Consulta veicular por placa com relatório completo: registro de leilão, roubo e furto, gravame, multas, recall, débitos e valor FIPE.",
            url: "https://placacompleta.com.br",
            applicationCategory: "UtilitiesApplication",
            operatingSystem: "Web",
            // Sem offers aqui (21/out/2026): Offer solto, sem Product pai, fazia o
            // Ahrefs ler a pagina como produto incompleto. A oferta sai dentro do
            // Product da consulta (shared/jsonld-produto.ts, via app.vue).
          }),
        },
      ],
    },
  },

  css: ["~/assets/scss/main.scss"],

  devServer: {
    host: "0.0.0.0",
  },

  vite: {
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: `@use "~/assets/scss/variables" as *;`,
          api: "modern-compiler",
        },
      },
    },
    // Build SSR (30/out/2026): o Nuxt externaliza tudo de shared/ no bundle do
    // servidor Vue. O Rollup fixa o formato do caminho no PRIMEIRO import que
    // encontra de cada modulo: se for relativo ('../shared/base-leilao'), sai
    // "./shared/base-leilao.ts" em .nuxt/dist/server/server.mjs e o Nitro nao
    // resolve (RollupError intermitente, dependia da ordem sob carga). Com
    // false, externo absoluto fica sempre absoluto, como nos builds que passam.
    $server: {
      build: {
        rollupOptions: {
          makeAbsoluteExternalsRelative: false,
        },
      },
    },
  },

  runtimeConfig: {
    supabaseUrl:
      process.env.SUPABASE_URL || "https://fivalpkfneadngxiflea.supabase.co",
    supabaseKey: process.env.SUPABASE_SERVICE_KEY || "",
    // Gate de e-mail da consulta gratis: quantas consultas gratis SEM e-mail
    // por IP/aparelho em 24h. 2 = regra do Cesar; 0 = modo emergencia (todas
    // pedem e-mail, menos quem pagou). Lido em runtime (server/utils/gate-email.ts).
    consultaGratisSemEmail: process.env.NUXT_CONSULTA_GRATIS_SEM_EMAIL || "2",
    // Linha do cupom de recompra no e-mail de entrega: so com "on" (ok do Cesar).
    cupomRecompraEmail: process.env.NUXT_CUPOM_RECOMPRA_EMAIL || "",
    // HMAC do CPF/CNPJ do pagador do Pix (recorrencia sem e-mail). Sem ele, nao grava.
    pagadorHashSecret: process.env.NUXT_PAGADOR_HASH_SECRET || "",
    // Checkout limits against automation (server/utils/checkout-limite.ts).
    // Empty = default (6 unpaid per plate/hour, 3 unpaid card per plate/hour,
    // card breaker at 12 card orders in 10 min with none paid); "0" = off.
    checkoutLimitePlacaHora: process.env.NUXT_CHECKOUT_LIMITE_PLACA_HORA || "",
    checkoutLimiteCartaoPlacaHora: process.env.NUXT_CHECKOUT_LIMITE_CARTAO_PLACA_HORA || "",
    checkoutDisjuntorCartao_10min: process.env.NUXT_CHECKOUT_DISJUNTOR_CARTAO_10MIN || "",
    // Typed-coupon attempt limits (server/utils/cupom-limite.ts). Empty =
    // default (5 invalid per plate/hour, 30 invalid site-wide in 10 min); "0" = off.
    cupomLimitePlacaHora: process.env.NUXT_CUPOM_LIMITE_PLACA_HORA || "",
    cupomLimiteGlobal_10min: process.env.NUXT_CUPOM_LIMITE_GLOBAL_10MIN || "",
    // NFS-e (own emitter). The "on" flag enables it; without it nothing is called or rendered.
    nfse: process.env.NUXT_NFSE || "",
    nfseUrl: process.env.NUXT_NFSE_URL || "",
    nfseApiKey: process.env.NUXT_NFSE_API_KEY || "",
    nfseWebhookSecret: process.env.NUXT_NFSE_WEBHOOK_SECRET || "",
    // ISO activation instant: orders delivered before it are out of scope.
    nfseDesde: process.env.NUXT_NFSE_DESDE || "",
    // AES-256 key (32 bytes, base64) that encrypts the payer data.
    tomadorKey: process.env.NUXT_TOMADOR_KEY || "",
    // Cupom de tela (5% em 5 min): HMAC do instante de emissao. Sem a env,
    // server/utils/cupom-tela.ts deriva da service key do banco premium.
    cupomTelaSecret: process.env.NUXT_CUPOM_TELA_SECRET || "",
    // Parceiros com chassi completo na consulta gratis (server/utils/parceiro-chassi.ts).
    // Desligado por padrao; "on" liga. Segredo do cookie: sem ele, derivado da service key.
    parceiroChassi: process.env.NUXT_PARCEIRO_CHASSI || "",
    parceiroChassiSecret: process.env.NUXT_PARCEIRO_CHASSI_SECRET || "",
    // Cloudflare Turnstile na consulta gratis. Modo: off (padrao), log ou enforce.
    // Sem secret o modo e forcado pra off (server/utils/turnstile.ts).
    turnstileSecret: process.env.NUXT_TURNSTILE_SECRET || "",
    turnstileMode: process.env.NUXT_TURNSTILE_MODE || "off",
    // OpenAI Ads (ChatGPT): Conversions API, so no servidor. Sem key ou sem
    // Pixel ID o envio fica desligado (no-op). Nunca no repo nem em log.
    openaiAdsCapiKey: process.env.NUXT_OPENAI_ADS_CAPI_KEY || "",
    openaiAdsPixelId: process.env.NUXT_OPENAI_ADS_PIXEL_ID || "",
    resendApiKey: process.env.RESEND_API_KEY || "",
    placaApiToken: process.env.PLACA_API_TOKEN || "",
    // Fonte primaria da consulta por placa (09/nov/2026); wdapi vira fallback.
    placafipeToken: process.env.NUXT_PLACAFIPE_TOKEN || "",
    fipeApiToken: process.env.FIPE_API_TOKEN || "",
    fipeApiUrl: process.env.FIPE_API_URL || "",
    oneSignalAppId: process.env.ONESIGNAL_APP_ID || "",
    evolutionApiUrl: process.env.EVOLUTION_API_URL || "",
    evolutionApiKey: process.env.EVOLUTION_API_KEY || "",
    evolutionInstance: process.env.EVOLUTION_INSTANCE || "",
    // Atendimento WhatsApp (bot N0): liga com NUXT_SUPORTE_WHATSAPP=on. O segredo
    // assina o webhook interno do Evolution e deriva o hash/cifra do numero.
    suporteWhatsapp: process.env.NUXT_SUPORTE_WHATSAPP || "",
    suporteSecret: process.env.NUXT_SUPORTE_SECRET || "",
    suporteEvolutionInstance: process.env.NUXT_SUPORTE_EVOLUTION_INSTANCE || "placa-completa",
    // Empurrao de atualizacao do app Android antigo (TWA v1). Private + runtime:
    // liga com FORCE_APP_UPDATE=true (ou NUXT_FORCE_APP_UPDATE) sem rebuild.
    // Fica OFF ate o app novo (v2) estar publicado na Play.
    forceAppUpdate: process.env.FORCE_APP_UPDATE === "true",
    // v2.0 Consulta Premium (homologacao) - so na branch, prod nao seta estes envs
    // Sal do hash de IP dos eventos de funil (server/api/evento.post.ts). Sem
    // ele o endpoint grava ip_hash nulo: um sha256 de IP sem sal e reversivel
    // por forca bruta, entao preferimos nao guardar nada.
    funilIpSalt: process.env.FUNIL_IP_SALT || "",
    premiumSupabaseUrl: process.env.PREMIUM_SUPABASE_URL || "",
    premiumSupabaseKey: process.env.PREMIUM_SUPABASE_KEY || "",
    premiumPagePassword: process.env.PREMIUM_PAGE_PASSWORD || "",
    // Segredo de rotinas internas disparadas na mao (hoje, o backfill de
    // recall). Sem ele no ambiente, a rota nem existe: 404, e nao 401, porque
    // rota administrativa nao precisa anunciar que existe.
    adminSecret: process.env.ADMIN_SECRET || "",
    // DETRAN estadual via Infosimples (comeca por SP). O cert e SEMPRE o e-CNPJ,
    // mandado criptografado (aes-bridge) a cada chamada. Private: nunca vao pro
    // bundle do browser. Sem eles, o bloco DETRAN so nao aparece (fail-open).
    infosimplesToken: process.env.NUXT_INFOSIMPLES_TOKEN || "",
    infosimplesEncKey: process.env.NUXT_INFOSIMPLES_ENC_KEY || "",
    infosimplesPkcs12B64: process.env.NUXT_INFOSIMPLES_PKCS12_B64 || "",
    infosimplesPkcs12Pass: process.env.NUXT_INFOSIMPLES_PKCS12_PASS || "",
    abacatepayApiKey: process.env.ABACATEPAY_API_KEY || "",
    abacatepayWebhookSecret: process.env.ABACATEPAY_WEBHOOK_SECRET || "",
    abacatepayBase: process.env.ABACATEPAY_BASE || "https://api.abacatepay.com/v2",
    // Cartao via Stripe (forma de pagamento SECUNDARIA; Pix segue principal).
    // Sem a secret, o cartao nem aparece (endpoint 503). Nomes mapeiam de
    // NUXT_STRIPE_SECRET_KEY / NUXT_STRIPE_WEBHOOK_SECRET no ambiente. Private:
    // nunca vao pro bundle do browser.
    stripeSecretKey: process.env.NUXT_STRIPE_SECRET_KEY || "",
    stripeWebhookSecret: process.env.NUXT_STRIPE_WEBHOOK_SECRET || "",
    // Conta de servico da Google Play Developer API (base64 do JSON), usada so
    // pra conferir compras feitas DENTRO do app Android. Private: nunca vai
    // pro bundle do browser. Sem ela, o endpoint do app responde 503 e a web
    // (Pix) segue intacta.
    googlePlayServiceAccount: process.env.NUXT_GOOGLE_PLAY_SERVICE_ACCOUNT || "",
    // Firebase service account of the app (base64 of the JSON), used only by the
    // "report ready" push (FCM). Private. Empty turns the push off; delivery goes on.
    firebaseServiceAccount: process.env.NUXT_FIREBASE_SERVICE_ACCOUNT || "",
    // Base parceira de leiloes e sinistros (20/out/2026): server/utils/parceiro-leilao.ts.
    // Desligada por padrao. Private: nunca vai pro bundle do browser.
    // Vazio cai na env de nome legado (parceiro-leilao-env.ts); teto default 40.
    parceiroLeilaoLigado: process.env.NUXT_PARCEIRO_LEILAO_LIGADO || "",
    parceiroLeilaoUser: process.env.NUXT_PARCEIRO_LEILAO_USER || "",
    parceiroLeilaoPass: process.env.NUXT_PARCEIRO_LEILAO_PASS || "",
    parceiroLeilaoTetoDia: process.env.NUXT_PARCEIRO_LEILAO_TETO_DIA || "",
    parceiroLeilaoUrl: process.env.NUXT_PARCEIRO_LEILAO_URL || "",
    // Vehicle history partner (13/11/2026): server/utils/parceiro-historico.ts.
    // Owners, previous use, insurance and the partner part of the auction
    // section, Completa only. Off by default ("on" + key turn it on); while on,
    // the auction partner above is not called. Ceiling: 60 paid calls a day by
    // default (calls in progress count; attempts with an error do not).
    // Private: never goes to the browser bundle.
    parceiroHistoricoLigado: process.env.NUXT_PARCEIRO_HISTORICO_LIGADO || "",
    parceiroHistoricoKey: process.env.NUXT_PARCEIRO_HISTORICO_KEY || "",
    parceiroHistoricoTetoDia: process.env.NUXT_PARCEIRO_HISTORICO_TETO_DIA || "",
    parceiroHistoricoUrl: process.env.NUXT_PARCEIRO_HISTORICO_URL || "",
    // RTDN (notificacoes da Play via push do Pub/Sub, 18/out/2026): audiencia
    // do token OIDC da assinatura push e o e-mail da conta de servico dela.
    // Sem audiencia, /api/premium/google-play/rtdn responde 503.
    googlePlayRtdnAudiencia: process.env.NUXT_GOOGLE_PLAY_RTDN_AUDIENCIA || "",
    googlePlayRtdnEmail: process.env.NUXT_GOOGLE_PLAY_RTDN_EMAIL || "",
    // Servico interno de decode de VIN/chassi (services/vin-decoder), rede
    // docker interna, sem porta publica. Fail-open: se estiver fora, o bloco
    // "Origem do chassi" so nao aparece no relatorio, nunca quebra a entrega.
    vinDecoderUrl: process.env.VIN_DECODER_URL || "http://vin-decoder:3000",
    // Historico de passagem por leilao (servico leiloes-api, rede docker).
    // Sem URL a secao do relatorio nem e montada: e assim que a feature fica
    // restrita ao homolog sem flag espalhada pelo codigo. A key NAO tem
    // prefixo public de proposito, entao nunca entra no bundle do browser.
    leiloesApiUrl: process.env.LEILOES_API_URL || "",
    leiloesApiKey: process.env.LEILOES_API_KEY || "",
    leiloesApiTimeoutMs: process.env.LEILOES_API_TIMEOUT_MS || "15000",
    // Hosts de onde a pagina pode carregar foto de lote de leilao. Allowlist,
    // separada por virgula: URL fora dela e descartada, pra pagina do cliente
    // nunca virar hotlink do site da leiloeira.
    leiloesFotosHosts: process.env.LEILOES_FOTOS_HOSTS || "fotos.placacompleta.com.br",
    premiumBaseUrl: process.env.PREMIUM_BASE_URL || "https://placacompleta.com.br",
    // Adquirente do Pix. Default abacatepay: sem env, producao segue igual.
    pixProvider: process.env.PIX_PROVIDER || "abacatepay",
    wooviBase: process.env.WOOVI_BASE || "https://api.woovi.com",
    wooviAppId: process.env.WOOVI_APP_ID || "",
    // Extra webhook signing keys (PEM or base64 of the PEM, comma separated).
    // The key published in the provider documentation is always accepted.
    wooviChavePublica: process.env.WOOVI_CHAVE_PUBLICA || "",
    // Nome do recebedor a mostrar na tela quando a cobranca nasce na Woovi.
    // Vazio ate confirmar num Pix real qual e a string exata do BR Code.
    wooviRecebedor: process.env.WOOVI_RECEBEDOR || "",
    premiumValorCentavos: process.env.PREMIUM_VALOR_CENTAVOS || "4500",
    // SENATRAN homologacao (GCC + SERPRO). Certs via PEM em env (base64 ou texto).
    gccBase: process.env.GCC_BASE || "https://company.hml.quemmeviu.com.br",
    senatranUrl:
      process.env.SENATRAN_URL ||
      "https://hom-pgcc.np.bsa.estaleiro.serpro.gov.br/pgcc/api/v1/consultar/veiculo",
    senatranCnpjProvedor: process.env.SENATRAN_CNPJ_PROVEDOR || "37115342004154",
    senatranTemplateId: process.env.SENATRAN_TEMPLATE_ID || "2932026-00001",
    senatranCertPem: process.env.SENATRAN_CERT_PEM || "",
    senatranKeyPem: process.env.SENATRAN_KEY_PEM || "",
    // SENATRAN producao (GCC + SERPRO). URLs nao sao segredo (default hardcoded).
    // Cert/key de prod reusam os de homolog quando vazios (ver senatran-consulta.ts).
    gccBaseProd: process.env.GCC_BASE_PROD || "https://company.quemmeviu.com.br",
    senatranUrlProd:
      process.env.SENATRAN_URL_PROD ||
      "https://pgcc.bsa.estaleiro.serpro.gov.br/pgcc/api/v1/consultar/veiculo",
    senatranCnpjProvedorProd:
      process.env.SENATRAN_CNPJ_PROVEDOR_PROD || process.env.SENATRAN_CNPJ_PROVEDOR || "37115342004154",
    senatranTemplateIdProd: process.env.SENATRAN_TEMPLATE_ID_PROD || "41102026-00001",
    senatranCertPemProd: process.env.SENATRAN_CERT_PEM_PROD || "",
    senatranKeyPemProd: process.env.SENATRAN_KEY_PEM_PROD || "",
    // Juiz Haiku pro melhor-candidato FIPE (so fluxo pago, ver
    // server/utils/fipe-candidato.ts). Fail-open: sem chave ou erro/timeout
    // = cai no comportamento antigo (melhor score da wdapi).
    // Homolog: 'producao' no dropdown so compra hash GCC real com
    // NUXT_HOMOLOG_GCC_PRODUCAO=on (runtime). Desligada por padrao.
    homologGccProducao: "",
    // Worker gov.br do DETRAN-SP (browser-use) como reserva: "on" liga o
    // self-heal antigo. Desligado: a Infosimples e a fonte, com retentativa.
    detranWorkerSp: "",
    // Extra hosts where the language-by-IP redirect is active, comma separated
    // (shared/idioma-por-ip.ts already covers the main domain and staging).
    idiomaIpHosts: "",
    anthropicApiKey: process.env.NUXT_ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY || "",
    public: {
      // homolog: ambiente de teste com ferramentas (dropdown de ambiente das
      // APIs, botao de simular pagamento). So o container de homolog seta a env.
      homolog: process.env.NUXT_PUBLIC_HOMOLOG === "true",
      // staging: espelho de prod (endpoints reais), sem as ferramentas de teste.
      staging: process.env.NUXT_PUBLIC_STAGING === "true",
      // gated: liga o overlay de senha na primeira renderizacao. Vale pros dois
      // ambientes protegidos (homolog e staging); prod/main nao seta nenhum dos
      // dois, entao o gate nunca aparece em producao.
      gated:
        process.env.NUXT_PUBLIC_HOMOLOG === "true" ||
        process.env.NUXT_PUBLIC_STAGING === "true",
      whatsappEnabled: process.env.NUXT_PUBLIC_WHATSAPP_ENABLED === "true",
      // Cartao (Stripe) habilitado na tela. Secundario ao Pix. Ligado no
      // ambiente que tiver as chaves do Stripe (junto de NUXT_STRIPE_SECRET_KEY);
      // vazio = a aba "cartao" nem aparece.
      cartaoHabilitado: process.env.NUXT_PUBLIC_CARTAO_HABILITADO === "true",
      // Chave publica do Stripe (pk_test/pk_live): o Stripe Elements no browser
      // precisa dela pra montar os campos do cartao. Publica por natureza (nao e
      // segredo). Vazia = a aba cartao nao consegue montar e fica indisponivel.
      stripePublishableKey: process.env.NUXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "",
      // Site key do Turnstile (publica). Vazia: o client nem carrega o script.
      turnstileSiteKey: process.env.NUXT_PUBLIC_TURNSTILE_SITE_KEY || "",
      // Kill switch do teste A/B do bloco bloqueado da consulta gratis.
      // "off" joga todo mundo na variante A (a tela de hoje) sem deploy de
      // codigo; qualquer outro valor mantem o sorteio 50/50.
      abBloco: process.env.NUXT_PUBLIC_AB_BLOCO || "",
      // Price A/B test of the Completa (shared/ab-preco.ts). "on" turns it on;
      // anything else (default empty) = everybody in A, nothing drawn or stored.
      // Apply the ab_preco migration (prod and staging) BEFORE turning it on.
      abPreco: process.env.NUXT_PUBLIC_AB_PRECO || "",
      // Pixel da Meta (remarketing). Vazio = plugin nao carrega nada, nenhuma
      // requisicao sai do navegador. Preenchido no Coolify quando a conta
      // existir, sem precisar de deploy de codigo.
      metaPixelId: process.env.NUXT_PUBLIC_META_PIXEL_ID || "",
      // Pixel da OpenAI Ads (ChatGPT). Vazio = nada carrega. Em runtime vale
      // NUXT_PUBLIC_OPENAI_ADS_PIXEL_ID; no build, NUXT_OPENAI_ADS_PIXEL_ID.
      // Google Ads: send_to da conversao secundaria "Pix gerado"
      // (AW-xxxx/label). Vazio = nao dispara. Em runtime vale
      // NUXT_PUBLIC_AW_PIX_GERADO_SEND_TO.
      awPixGeradoSendTo: process.env.NUXT_PUBLIC_AW_PIX_GERADO_SEND_TO || "",
      openaiAdsPixelId: process.env.NUXT_PUBLIC_OPENAI_ADS_PIXEL_ID || process.env.NUXT_OPENAI_ADS_PIXEL_ID || "",
      supabaseUrl:
        process.env.SUPABASE_URL || "https://fivalpkfneadngxiflea.supabase.co",
      supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
    },
  },

  routeRules: {
    // Logos de marca foram para /logos-marcas/ (22/out/2026); a URL antiga segue valendo.
    "/brand-vw.svg": { redirect: { to: "/logos-marcas/brand-vw.svg", statusCode: 301 } },
    // The insurance quote request page was removed (13/nov/2026). Old emails
    // still link to it, so the address goes to the home page.
    "/cotacao": { redirect: { to: "/", statusCode: 301 } },
    "/en/cotacao": { redirect: { to: "/en", statusCode: 301 } },
    "/**": {
      headers: {
        "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
        "Cross-Origin-Opener-Policy": "same-origin",
      },
    },
    // Area premium fora do indice, via a chave nativa do @nuxtjs/robots (ele
    // emite o X-Robots-Tag e casa com o meta da pagina; header cru aqui era
    // sobrescrito pelo modulo).
    //
    // /premium/{token} e a consulta do cliente: conteudo de quem pagou, nunca
    // pode virar resultado de busca.
    //
    // /premium (a raiz) saiu do indice por decisao do Cesar: e a tela de teste
    // do fluxo pago, e a regra passou a ser nao expor nem deixar crawlear.
    // Perdemos uma landing indexavel, o que foi aceito de proposito. Sem
    // Disallow no robots.txt: o crawler precisa poder buscar a pagina pra ler
    // o noindex nela.
    "/premium": { robots: "noindex, nofollow" },
    "/premium/**": { robots: "noindex, nofollow" },
    // Pesquisa de satisfacao: o token da URL e a credencial, e a resposta de
    // um cliente nao pode virar resultado de busca.
    "/feedback/**": { robots: "noindex, nofollow" },
    // Acesso de parceiro (chassi completo): fora do indice e do sitemap.
    "/parceiro": { robots: "noindex, nofollow", headers: { "Cache-Control": "private, no-store" } },
    "/parceiro/**": { robots: "noindex, nofollow", headers: { "Cache-Control": "private, no-store" } },
    // Pagina de teste do Pix da Woovi: so existe no homolog e nunca deve ser
    // rastreada nem em ambiente protegido.
    "/woovi-teste": { robots: "noindex, nofollow" },
    // A home NAO e mais prerenderizada de proposito (theming por dominio —
    // ver composables/useSiteVariant.ts): tentamos prerender + rewrite
    // interno por Host (server/middleware), mas o Nitro serve rota
    // prerenderizada como asset ESTATICO, por um caminho que roda ANTES de
    // qualquer server/middleware — o rewrite nunca chegava a executar em
    // build de producao real (so funcionava em dev, onde "/" nunca e
    // estatico). Testado e confirmado: com prerender, olhonamoto/
    // olhonocaminhao sempre serviam o hero de carro (default), platform
    // nenhuma dava pra interceptar antes. Tirando o prerender, cada request
    // roda SSR de verdade e le o Host correto sempre. SEM swr tambem: cache
    // de swr e por PATH, nao por Host — a home tem UM path so ("/") pros 3
    // dominios, entao o SWR serviria a mesma variante cacheada (a que
    // "ganhou" a corrida de que dominio pediu primeiro) pra todo mundo,
    // mesmo bug do prerender so que preenchido em runtime em vez de build.
    // Custo aceito: TTFB da home sobe (sem cache de borda no HTML).
    // Termos e Politica: swr em vez de prerender. Rota prerenderizada vira
    // asset estatico servido ANTES de qualquer server/middleware, e ai o
    // Markdown for Agents (middleware/markdown-negotiation.ts) nunca rodava.
    "/termos-de-uso": { swr: 86400 },
    "/politica-de-privacidade": { swr: 86400 },
    "/consulta-placa": { swr: 86400 },
    "/consulta-gratis": { swr: 86400 },
    "/como-consultar-placa": { swr: 86400 },
    "/tabela-fipe-por-placa": { swr: 86400 },
    "/ipva-2027": { swr: 86400 },
    "/consultar-placa-de-**": { swr: 86400 },
    "/consultar-placa/**": { swr: 86400 },
    "/tabela-fipe": { swr: 86400 },
    "/estudos": { swr: 86400 },
    "/carro-de-leilao/como-saber": { swr: 86400 },
    "/como-saber-se-o-carro-e-roubado": { swr: 86400 },
    "/o-que-e": { swr: 86400 },
    "/laudo-cautelar": { swr: 86400 },
    "/historico-veicular": { swr: 86400 },
    "/consulta-veicular-completa": { swr: 86400 },
    "/consulta-leilao-veiculo": { swr: 86400 },
    "/consultar": { swr: 86400 },
    "/consultar/**": { swr: 86400 },
    "/o-que-e/**": { swr: 86400 },
    "/seguro/**": { swr: 86400 },
    "/tabela-fipe/**": { swr: 86400 },
    "/blog": { swr: 86400 },
    "/blog/**": { swr: 86400 },
    // IBV Auto entrou no blog (16/out/2026): 301 de TODA URL antiga, num salto
    // so. /ibv vai pra tag; cada post vai pro slug novo (os do mes ganharam
    // "ibv-auto-"); qualquer outro /ibv/* cai na tag.
    "/ibv": { redirect: { to: "/blog/tag/ibv-auto", statusCode: 301 } },
    "/ibv/**": { redirect: { to: "/blog/tag/ibv-auto", statusCode: 301 } },
    ...Object.fromEntries(
      Object.entries(IBV_SLUG_ANTIGO).map(([antigo, novo]) => [`/ibv/${antigo}`, { redirect: { to: `/blog/${novo}`, statusCode: 301 } }]),
    ),
  },

  nitro: {
    preset: "netlify",
    // Production storage of the Nitro cache, which holds the rendered HTML of
    // the swr rules above: in memory, with a ceiling of entries and of bytes.
    // The numbers and the reasons are in shared/cache-de-rotas.ts.
    storage: { cache: { ...STORAGE_DO_CACHE } },
    handlers: [
      { route: "/.well-known/api-catalog", handler: "~/server/handlers/well-known-api-catalog.get.ts" },
      { route: "/.well-known/skills/index.json", handler: "~/server/handlers/agent-skills-index.get.ts" },
      { route: "/.well-known/ai-catalog.json", handler: "~/server/handlers/well-known-ai-catalog.get.ts" },
      { route: "/.well-known/mcp/server-card.json", handler: "~/server/handlers/well-known-mcp-server-card.get.ts" },
      { route: "/agent-skills/index.json", handler: "~/server/handlers/agent-skills-index.get.ts" },
    ],
  },
});
