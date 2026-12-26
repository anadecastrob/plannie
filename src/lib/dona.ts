import "server-only";

import { notFound } from "next/navigation";
import { cache } from "react";

import { db } from "@/lib/db";
import { exigirUsuario, usuarioAtual } from "@/lib/sessao";

/**
 * Saúde, Diário e Quadro de visão são só da dona do painel (a primeira conta
 * criada). Outras contas e as chaves de API dos agentes não chegam nesses
 * dados: não há rota em /api/v1 para eles e as páginas e ações passam por aqui.
 */
export const idDaDona = cache(async () => {
  const u = await db.usuario.findFirst({ orderBy: { criadoEm: "asc" }, select: { id: true } });
  return u?.id ?? null;
});

/** A pessoa que entrou é a dona? */
export async function ehDona() {
  const u = await usuarioAtual();
  if (!u) return false;
  return u.id === (await idDaDona());
}

/** Para páginas: quem não é a dona vê "não encontrada" (nem fica sabendo que a página existe). */
export async function exigirDona() {
  const u = await exigirUsuario();
  if (u.id !== (await idDaDona())) notFound();
  return u;
}

export class ErroDona extends Error {}

/**
 * Para ações de hábito e da nota rápida: quem não é a dona
 * (ou está sem sessão) recebe 404, igual às páginas privadas, sem saber que a
 * coisa existe. Chame fora de try/catch, para o 404 não virar mensagem.
 */
export async function exigirDona404() {
  const u = await usuarioAtual();
  if (!u || u.id !== (await idDaDona())) notFound();
  return u;
}

/** Para ações: sem ser a dona, a ação para aqui. */
export async function exigirDonaAcao() {
  const u = await usuarioAtual();
  if (!u || u.id !== (await idDaDona())) throw new ErroDona("Só a dona do painel mexe aqui.");
  return u;
}
