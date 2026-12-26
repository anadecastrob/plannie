"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { Resultado } from "@/components/cliente";
import { db } from "@/lib/db";
import {
  anotarDemanda,
  atualizarDemanda,
  criarDemanda,
  criarRecorrente,
  editarRecorrente,
  ErroDemanda,
  ESQUEMA_DEMANDA,
  ESQUEMA_RECORRENTE,
} from "@/lib/demandas";
import { exigirUsuario } from "@/lib/sessao";

const t = (f: FormData, k: string, max = 4000) =>
  String(f.get(k) ?? "")
    .trim()
    .slice(0, max);
const ou = (s: string) => s || null;
const num = (f: FormData, k: string) => (t(f, k) ? Number(t(f, k)) : null);

function atualizar(id?: string | null, clienteId?: string | null) {
  for (const c of [
    "/",
    "/demandas",
    "/demandas/recorrentes",
    ...(id ? [`/demandas/${id}`] : []),
    ...(clienteId ? [`/clientes/${clienteId}`] : []),
  ])
    revalidatePath(c);
}

function falha(e: unknown): Resultado {
  if (e instanceof ErroDemanda) return { ok: false, mensagem: e.message };
  if (e instanceof z.ZodError)
    return {
      ok: false,
      mensagem: e.issues[0]?.message ?? "Confira os campos.",
    };
  throw e;
}

const doForm = (f: FormData) => ({
  titulo: t(f, "titulo", 160),
  descricao: ou(t(f, "descricao")),
  clienteId: ou(t(f, "clienteId")),
  projetoId: ou(t(f, "projetoId")),
  responsavel: ou(t(f, "responsavel", 60)),
  prazo: ou(t(f, "prazo", 10)),
  prioridade: t(f, "prioridade") || undefined,
  status: t(f, "status") || undefined,
  // Central: só muda se o campo veio no formulário.
  ...(f.has("area") ? { area: ou(t(f, "area", 20)) } : {}),
  ...(f.has("frente") ? { frente: ou(t(f, "frente", 60)) } : {}),
  ...(f.has("motivoDona") ? { motivoDona: ou(t(f, "motivoDona", 20)) } : {}),
  ...(f.has("oQueFazer") ? { oQueFazer: ou(t(f, "oQueFazer", 500)) } : {}),
  ...(f.has("link") ? { link: ou(t(f, "link", 1000)) } : {}),
});

export async function novaDemanda(
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const eu = await exigirUsuario();
  try {
    const d = await criarDemanda(ESQUEMA_DEMANDA.parse(doForm(f)), eu.nome);
    atualizar(null, d.clienteId);
    return { ok: true, mensagem: "Demanda criada." };
  } catch (e) {
    return falha(e);
  }
}

export async function editarDemanda(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const eu = await exigirUsuario();
  try {
    const { demanda, mudou } = await atualizarDemanda(
      id,
      ESQUEMA_DEMANDA.parse(doForm(f)),
      eu.nome,
    );
    atualizar(id, demanda.clienteId);
    return { ok: true, mensagem: mudou.length ? "Salvo." : "Nada mudou." };
  } catch (e) {
    return falha(e);
  }
}

/** Botões rápidos: Feita, Fazendo, Aguardando cliente, Reabrir. */
export async function mudarSituacao(id: string, status: string) {
  const eu = await exigirUsuario();
  const { demanda } = await atualizarDemanda(
    id,
    { status: ESQUEMA_DEMANDA.shape.status.parse(status) },
    eu.nome,
  );
  atualizar(id, demanda.clienteId);
}

export async function anotar(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const eu = await exigirUsuario();
  const texto = t(f, "texto");
  if (!texto) return { ok: false, mensagem: "Escreva a anotação." };
  try {
    await anotarDemanda(id, texto, eu.nome);
    atualizar(id);
    return { ok: true, mensagem: "Anotado." };
  } catch (e) {
    return falha(e);
  }
}

/** Apaga de vez. Demanda de recorrência vira cancelada (senão a recorrência cria de novo). */
export async function apagarDemanda(id: string) {
  const eu = await exigirUsuario();
  const d = await db.demanda.findUnique({
    where: { id },
    select: { recorrenteId: true, clienteId: true },
  });
  if (!d) return;
  if (d.recorrenteId)
    await atualizarDemanda(id, { status: "CANCELADA" }, eu.nome);
  else await db.demanda.delete({ where: { id } });
  atualizar(null, d.clienteId);
}

// ------------------------------------------------------------ recorrentes

const recorrenteDoForm = (f: FormData) => ({
  titulo: t(f, "titulo", 140),
  descricao: ou(t(f, "descricao")),
  clienteId: ou(t(f, "clienteId")),
  projetoId: ou(t(f, "projetoId")),
  responsavel: ou(t(f, "responsavel", 60)),
  prioridade: t(f, "prioridade") || undefined,
  frequencia: t(f, "frequencia") || "MENSAL",
  diaSemana: num(f, "diaSemana"),
  diaMes: num(f, "diaMes"),
  antecedencia: num(f, "antecedencia") ?? undefined,
  inicio: ou(t(f, "inicio", 10)),
});

export async function novaRecorrente(
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const eu = await exigirUsuario();
  try {
    await criarRecorrente(
      ESQUEMA_RECORRENTE.parse(recorrenteDoForm(f)),
      eu.nome,
    );
    atualizar();
    return {
      ok: true,
      mensagem: "Recorrência criada. A demanda aparece sozinha antes do prazo.",
    };
  } catch (e) {
    return falha(e);
  }
}

export async function salvarRecorrente(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  await exigirUsuario();
  try {
    await editarRecorrente(id, ESQUEMA_RECORRENTE.parse(recorrenteDoForm(f)));
    atualizar();
    return { ok: true, mensagem: "Salvo. Vale para as próximas." };
  } catch (e) {
    return falha(e);
  }
}

export async function pausarRecorrente(id: string, ativa: boolean) {
  await exigirUsuario();
  await db.demandaRecorrente.update({ where: { id }, data: { ativa } });
  atualizar();
}

/** Apaga a recorrência; as demandas já criadas ficam. */
export async function apagarRecorrente(id: string) {
  await exigirUsuario();
  await db.demandaRecorrente.delete({ where: { id } });
  atualizar();
}
