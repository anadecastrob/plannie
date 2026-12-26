/**
 * Partes do painel que dá para pausar. Pausar só tira da tela: nada é apagado,
 * a API v1 continua igual e Ajustes › Pausados traz tudo de volta.
 *
 * - prospeccao: Esteira, Rastro, Conversas, Prévias e Lista negra.
 * - marca: a página Marketing do menu.
 *
 * O padrão é este arquivo; o botão Reativar grava a escolha em Config
 * ("pausados") e vale na hora, sem publicar de novo (lib/pausados.ts).
 */
export const PAUSAVEIS = [
  { id: "marca", nome: "Marketing", texto: "página Marketing do menu" },
  { id: "prospeccao", nome: "Prospecção", texto: "páginas do menu e Lista negra" },
] as const;
export type Pausavel = (typeof PAUSAVEIS)[number]["id"];
export type Pausados = Record<Pausavel, boolean>;
export const PAUSADOS_PADRAO: Pausados = { marca: false, prospeccao: true };
export const ehPausavel = (v: unknown): v is Pausavel => PAUSAVEIS.some((p) => p.id === v);

/** Nome de projeto (frente) de uma parte pausável. Nenhum projeto é pausável neste modelo. */
export function pausaDoProjeto(_nome: string | null | undefined): null {
  return null;
}

/** De que parte pausável é a demanda. Nenhuma, neste modelo. */
export function pausaDaDemanda(_d: { titulo: string; frente?: string | null; descricao?: string | null }): null {
  return null;
}

/** A demanda some das telas? */
export function foraDaTela(d: Parameters<typeof pausaDaDemanda>[0], _p: Pausados) {
  return !!pausaDaDemanda(d);
}

/** A marca de conteúdo some das telas? Nenhuma marca é pausada neste modelo. */
export function marcaPausada(_marca: string | null | undefined, _p: Pausados) {
  return false;
}
