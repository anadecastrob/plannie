/**
 * Tipos de canal de marketing e as métricas de cada um. Compartilhado entre
 * servidor e tela. Para acompanhar uma rede nova, descreva-a aqui.
 *
 * modo:
 *   estoque → foto do momento (seguidores, nota do site): vale o último valor.
 *   fluxo   → contagem do dia (visitas, cliques): soma no período.
 *   media   → média do período (CTR, posição no Google).
 */
export type DefMetrica = {
  id: string;
  nome: string;
  modo: "estoque" | "fluxo" | "media";
  formato?: "num" | "nota" | "pct" | "seg" | "dec" | "pos";
  menorMelhor?: boolean;
};

export type Coleta = "pagespeed" | "ga4" | "gsc" | "youtube" | null;

export type TipoCanal = {
  id: string;
  nome: string;
  icone: string;
  /** Como os números chegam sozinhos (null = registro manual ou pelos agentes). */
  coleta: Coleta;
  /** O que pedir em externoId (vazio = não precisa). */
  externo?: { rotulo: string; dica: string; exemplo: string };
  enderecoExemplo: string;
  metricas: DefMetrica[];
};

const nota = (id: string, nome: string): DefMetrica => ({ id, nome, modo: "estoque", formato: "nota" });

export const TIPOS_CANAL: TipoCanal[] = [
  {
    id: "SITE",
    nome: "Site (nota do Google)",
    icone: "site",
    coleta: "pagespeed",
    enderecoExemplo: "https://seusite.com.br",
    metricas: [
      nota("desempenho", "Desempenho no celular"),
      nota("desempenho_pc", "Desempenho no computador"),
      nota("seo", "SEO"),
      nota("acessibilidade", "Acessibilidade"),
      nota("boas_praticas", "Boas práticas"),
      { id: "lcp", nome: "Carregamento (LCP)", modo: "estoque", formato: "seg", menorMelhor: true },
    ],
  },
  {
    id: "GOOGLE_ANALYTICS",
    nome: "Google Analytics",
    icone: "atividade",
    coleta: "ga4",
    externo: { rotulo: "ID da propriedade", dica: "Analytics → Administrador → Detalhes da propriedade. Só os números.", exemplo: "412345678" },
    enderecoExemplo: "https://seusite.com.br",
    metricas: [
      { id: "usuarios", nome: "Visitantes", modo: "fluxo" },
      { id: "sessoes", nome: "Visitas", modo: "fluxo" },
      { id: "visualizacoes", nome: "Páginas vistas", modo: "fluxo" },
      { id: "conversoes", nome: "Conversões", modo: "fluxo" },
    ],
  },
  {
    id: "SEARCH_CONSOLE",
    nome: "Google Search Console",
    icone: "busca",
    coleta: "gsc",
    externo: { rotulo: "Propriedade", dica: "Como aparece no Search Console: o endereço com / no fim, ou sc-domain: para domínio.", exemplo: "sc-domain:seusite.com.br" },
    enderecoExemplo: "https://seusite.com.br",
    metricas: [
      { id: "cliques", nome: "Cliques no Google", modo: "fluxo" },
      { id: "impressoes", nome: "Aparições no Google", modo: "fluxo" },
      { id: "ctr", nome: "Taxa de clique", modo: "media", formato: "pct" },
      { id: "posicao", nome: "Posição média", modo: "media", formato: "pos", menorMelhor: true },
    ],
  },
  {
    id: "INSTAGRAM",
    nome: "Instagram",
    icone: "estrela",
    coleta: null,
    enderecoExemplo: "https://instagram.com/suamarca",
    metricas: [
      { id: "seguidores", nome: "Seguidores", modo: "estoque" },
      { id: "publicacoes", nome: "Publicações", modo: "estoque" },
      { id: "alcance_30d", nome: "Alcance (30 dias)", modo: "estoque" },
      { id: "visitas_30d", nome: "Visitas ao perfil (30 dias)", modo: "estoque" },
      { id: "interacoes_30d", nome: "Interações (30 dias)", modo: "estoque" },
    ],
  },
  {
    id: "TIKTOK",
    nome: "TikTok",
    icone: "chama",
    coleta: null,
    enderecoExemplo: "https://tiktok.com/@suamarca",
    metricas: [
      { id: "seguidores", nome: "Seguidores", modo: "estoque" },
      { id: "curtidas", nome: "Curtidas (total)", modo: "estoque" },
      { id: "videos", nome: "Vídeos", modo: "estoque" },
      { id: "visualizacoes_30d", nome: "Visualizações (30 dias)", modo: "estoque" },
    ],
  },
  {
    id: "YOUTUBE",
    nome: "YouTube",
    icone: "enviar",
    coleta: "youtube",
    externo: { rotulo: "Canal", dica: "O @ do canal ou o ID que começa com UC.", exemplo: "@suamarca" },
    enderecoExemplo: "https://youtube.com/@suamarca",
    metricas: [
      { id: "inscritos", nome: "Inscritos", modo: "estoque" },
      { id: "visualizacoes", nome: "Visualizações (total)", modo: "estoque" },
      { id: "videos", nome: "Vídeos", modo: "estoque" },
    ],
  },
  {
    id: "GOOGLE_EMPRESA",
    nome: "Perfil no Google (Maps)",
    icone: "mapa",
    coleta: null,
    enderecoExemplo: "https://maps.google.com/?cid=…",
    metricas: [
      { id: "visualizacoes_30d", nome: "Visualizações (30 dias)", modo: "estoque" },
      { id: "ligacoes_30d", nome: "Ligações (30 dias)", modo: "estoque" },
      { id: "rotas_30d", nome: "Pedidos de rota (30 dias)", modo: "estoque" },
      { id: "cliques_site_30d", nome: "Cliques no site (30 dias)", modo: "estoque" },
      { id: "avaliacoes", nome: "Avaliações", modo: "estoque" },
      { id: "nota", nome: "Nota", modo: "estoque", formato: "dec" },
    ],
  },
  {
    id: "LINKEDIN",
    nome: "LinkedIn",
    icone: "usuarios",
    coleta: null,
    enderecoExemplo: "https://linkedin.com/in/…",
    metricas: [
      { id: "seguidores", nome: "Seguidores", modo: "estoque" },
      { id: "impressoes_30d", nome: "Impressões (30 dias)", modo: "estoque" },
      { id: "visitas_30d", nome: "Visitas ao perfil (30 dias)", modo: "estoque" },
    ],
  },
  {
    id: "FACEBOOK",
    nome: "Facebook",
    icone: "mensagem",
    coleta: null,
    enderecoExemplo: "https://facebook.com/…",
    metricas: [
      { id: "seguidores", nome: "Seguidores", modo: "estoque" },
      { id: "alcance_30d", nome: "Alcance (30 dias)", modo: "estoque" },
    ],
  },
  {
    id: "OUTRO",
    nome: "Outro",
    icone: "link",
    coleta: null,
    enderecoExemplo: "https://…",
    metricas: [
      { id: "seguidores", nome: "Seguidores", modo: "estoque" },
      { id: "visitas_30d", nome: "Visitas (30 dias)", modo: "estoque" },
    ],
  },
];

export const tipoCanal = (id: string | null | undefined) => TIPOS_CANAL.find((t) => t.id === id) ?? TIPOS_CANAL[TIPOS_CANAL.length - 1];

export const MARCAS = [
  { id: "STUDIO", nome: "Meu negócio", texto: "Os canais do seu negócio." },
  { id: "PESSOAL", nome: "Pessoal", texto: "Sua marca pessoal: site, Instagram, TikTok." },
  { id: "CLIENTE", nome: "Clientes", texto: "Os canais de cada cliente, para acompanhar e mostrar melhorias." },
] as const;

/** Valor formatado para a tela. */
export function formatarMetrica(v: number | null | undefined, formato: DefMetrica["formato"] = "num"): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  switch (formato) {
    case "nota":
      return String(Math.round(v));
    case "pct":
      return `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
    case "seg":
      return `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;
    case "dec":
    case "pos":
      return v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    default:
      return v >= 10_000 ? v.toLocaleString("pt-BR", { notation: "compact", maximumFractionDigits: 1 }) : Math.round(v).toLocaleString("pt-BR");
  }
}

/** Cor da nota no padrão do Google (0-49 ruim, 50-89 média, 90+ boa). */
export const corNota = (v: number | null | undefined) => (v === null || v === undefined ? "" : v >= 90 ? "text-ok" : v >= 50 ? "text-alerta" : "text-erro");
