import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { entradaParaApi, ESQUEMA_TRIAGEM, SEM_ARQUIVO, triarEntrada } from "@/lib/central";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = rota<{ id: string }>(async (_req, _q, { id }) => {
  const entrada = await db.entrada.findUnique({ where: { id }, select: SEM_ARQUIVO });
  if (!entrada) throw new ErroApi(404, "nao_encontrado", "Item da Entrada não encontrado.");
  return ok({ entrada: entradaParaApi(entrada) });
});

/** Triagem: { situacao, area, resultado, demandaId }. Com demandaId, vira tarefa. */
export const PATCH = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, ESQUEMA_TRIAGEM);
  const entrada = await triarEntrada(id, d, quem.nome);
  return ok({ entrada: entradaParaApi(entrada) });
});

export const DELETE = rota<{ id: string }>(async (_req, _q, { id }) => {
  const r = await db.entrada.deleteMany({ where: { id } });
  if (!r.count) throw new ErroApi(404, "nao_encontrado", "Item da Entrada não encontrado.");
  return ok({ apagada: id });
});
