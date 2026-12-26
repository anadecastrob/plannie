/** Nomes e regras do conteúdo. Compartilhado entre servidor e tela. */

export const REDES = [
  { id: "INSTAGRAM", nome: "Instagram", sigla: "IG", cor: "#c13584" },
  { id: "TIKTOK", nome: "TikTok", sigla: "TT", cor: "#2b7a78" },
  { id: "LINKEDIN", nome: "LinkedIn", sigla: "in", cor: "#0a66c2" },
  { id: "YOUTUBE", nome: "YouTube", sigla: "YT", cor: "#b3242b" },
  { id: "X", nome: "X", sigla: "X", cor: "#4a5560" },
  { id: "SUBSTACK", nome: "Substack", sigla: "Sb", cor: "#c2571a" },
  { id: "FACEBOOK", nome: "Facebook", sigla: "fb", cor: "#3b5998" },
  { id: "BEHANCE", nome: "Behance", sigla: "Bē", cor: "#1f5fd6" },
  { id: "OUTRO", nome: "Outra", sigla: "•", cor: "#616b65" },
] as const;
export const rede = (id: string | null | undefined) => REDES.find((r) => r.id === id) ?? REDES[REDES.length - 1];

export const FORMATOS = [
  { id: "CARROSSEL", nome: "Carrossel" },
  { id: "REEL", nome: "Reel" },
  { id: "VIDEO", nome: "Vídeo" },
  { id: "IMAGEM", nome: "Post único" },
  { id: "STORIES", nome: "Stories" },
  { id: "TEXTO", nome: "Texto" },
  { id: "ARTIGO", nome: "Artigo" },
] as const;
export const formato = (id: string | null | undefined) => FORMATOS.find((f) => f.id === id) ?? FORMATOS[3];

/** A ordem é o caminho do post. */
export const ETAPAS_POST = [
  { id: "RASCUNHO", nome: "Rascunho", cor: "", ponto: "var(--tinta-3)" },
  { id: "EM_PRODUCAO", nome: "Em produção", cor: "selo-info", ponto: "var(--info)" },
  { id: "REVISAR", nome: "Para você revisar", cor: "selo-alerta", ponto: "var(--alerta)" },
  { id: "APROVADO", nome: "Aprovado", cor: "selo-acao", ponto: "var(--acao)" },
  { id: "AGENDADO", nome: "Agendado", cor: "selo-info", ponto: "var(--serie-saiu)" },
  { id: "POSTADO", nome: "Postado", cor: "selo-ok", ponto: "var(--ok)" },
] as const;
export const FORA_DO_CAMINHO = [
  { id: "FALHOU", nome: "Não foi ao ar", cor: "selo-erro", ponto: "var(--erro)" },
  { id: "CANCELADO", nome: "Cancelado", cor: "", ponto: "var(--linha-forte)" },
] as const;
export const STATUS_POST = [...ETAPAS_POST, ...FORA_DO_CAMINHO];
export const statusPost = (id: string | null | undefined) => STATUS_POST.find((s) => s.id === id) ?? STATUS_POST[0];

export const STATUS_IDEIA = [
  { id: "IDEIA", nome: "Ideias", ponto: "var(--tinta-3)" },
  { id: "A_FAZER", nome: "A fazer", ponto: "var(--alerta)" },
  { id: "EM_ANDAMENTO", nome: "Em andamento", ponto: "var(--info)" },
  { id: "FEITA", nome: "Feitas", ponto: "var(--ok)" },
  { id: "DESCARTADA", nome: "Descartadas", ponto: "var(--erro)" },
] as const;
export const statusIdeia = (id: string | null | undefined) => STATUS_IDEIA.find((s) => s.id === id) ?? STATUS_IDEIA[0];

export const FONTES = [
  { id: "PAINEL", nome: "Painel" },
  { id: "OBSIDIAN", nome: "Obsidian" },
  { id: "AGENTE", nome: "Agente" },
  { id: "DISCORD", nome: "Discord" },
  { id: "OUTRO", nome: "Outro" },
] as const;
export const nomeFonte = (id: string | null | undefined) => FONTES.find((f) => f.id === id)?.nome ?? "Outro";

/** Marcas sugeridas (o campo aceita outras). */
export const MARCAS_CONTEUDO = ["Minha marca", "Pessoal"];

export const PASSOS_PADRAO = ["Texto e legenda", "Arte ou vídeo", "Revisão", "Agendar", "Publicar e conferir"];

export type NumerosPost = { visualizacoes?: number | null; alcance?: number | null; curtidas?: number | null; comentarios?: number | null; compartilhamentos?: number | null; salvamentos?: number | null; cliques?: number | null; seguidores?: number | null; investido?: number | null };
export const CAMPOS_NUMERO = [
  { id: "visualizacoes", nome: "Visualizações" },
  { id: "alcance", nome: "Alcance" },
  { id: "curtidas", nome: "Curtidas" },
  { id: "comentarios", nome: "Comentários" },
  { id: "compartilhamentos", nome: "Compartilhamentos" },
  { id: "salvamentos", nome: "Salvamentos" },
  { id: "cliques", nome: "Cliques no link" },
  { id: "seguidores", nome: "Seguidores ganhos" },
] as const;

export const interacoes = (n: NumerosPost | null | undefined) => (n ? (n.curtidas ?? 0) + (n.comentarios ?? 0) + (n.compartilhamentos ?? 0) + (n.salvamentos ?? 0) : 0);
/** Interações ÷ alcance (ou visualizações, quando não há alcance). null = sem base. */
export function engajamento(n: NumerosPost | null | undefined): number | null {
  const base = n?.alcance || n?.visualizacoes;
  return base ? interacoes(n) / base : null;
}

/** Estado que a tela mostra: agendado que passou da hora sem confirmação vira alerta. */
export function estadoPost(p: { status: string; publicarEm: Date | string | null }, agoraMs: number) {
  const s = statusPost(p.status);
  const passou = p.publicarEm && new Date(p.publicarEm).getTime() < agoraMs - 30 * 60_000;
  if (passou && ["AGENDADO", "APROVADO"].includes(p.status)) return { id: "SEM_CONFIRMACAO", nome: "Sem confirmação", cor: "selo-erro", ponto: "var(--erro)" };
  if (passou && ["RASCUNHO", "EM_PRODUCAO", "REVISAR"].includes(p.status)) return { id: "ATRASADO", nome: "Passou da data", cor: "selo-erro", ponto: "var(--erro)" };
  return s;
}

const FUSO = "America/Sao_Paulo";
export const horaDe = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO }) : "");
/** "2026-12-01" + "12:00" (São Paulo, sem horário de verão) → instante. */
export function instante(diaIso: string, hora = "12:00"): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(diaIso) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return null;
  const d = new Date(`${diaIso}T${hora}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}
