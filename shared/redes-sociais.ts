// Perfis oficiais do PlacaCompleta (rodape e sameAs do schema Organization).
export const REDES_SOCIAIS = [
  { nome: 'LinkedIn', url: 'https://www.linkedin.com/company/placacompleta/', label: 'PlacaCompleta no LinkedIn' },
  { nome: 'X', url: 'https://x.com/PlacaCompleta', label: 'PlacaCompleta no X' },
  { nome: 'TikTok', url: 'https://www.tiktok.com/@placacompleta/', label: 'TikTok do PlacaCompleta' },
  { nome: 'Instagram', url: 'https://www.instagram.com/placa.completa/', label: 'Instagram do PlacaCompleta' },
  // Perfil de empresa no ChatGPT (Cesar, 03/12/2026).
  { nome: 'ChatGPT', url: 'https://chatgpt.com/b/placa-completa', label: 'PlacaCompleta no ChatGPT' },
] as const

export const SAME_AS = REDES_SOCIAIS.map((r) => r.url)
