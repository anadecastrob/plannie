import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { z } from "zod";

import { canaisComResumo, ESQUEMA_CANAL } from "@/lib/marketing";

export const dynamic = "force-dynamic";

/** Canal com o resumo e o histórico bruto (dias=1-400, padrão 90). */
export const GET = rota<{ id: string }>(async (req, _q, { id }) => {
  const dias = Math.min(Math.max(Number(new URL(req.url).searchParams.get("dias")) || 90, 1), 400);
  const [[canal], historico] = await Promise.all([
    canaisComResumo({ ids: [id] }),
    db.metrica.findMany({ where: { canalId: id, dia: { gte: new Date(Date.now() - dias * 86_400_000) } }, orderBy: { dia: "asc" }, select: { chave: true, dia: true, valor: true, origem: true } }),
  ]);
  if (!canal) throw new ErroApi(404, "nao_encontrado", "Canal não encontrado.");
  return ok({ canal, historico });
});

export const PATCH = rota<{ id: string }>(async (req, _q, { id }) => {
  const d = await corpo(req, ESQUEMA_CANAL.partial().extend({ ativo: z.boolean().optional() }));
  if (!(await db.canal.findUnique({ where: { id }, select: { id: true } }))) throw new ErroApi(404, "nao_encontrado", "Canal não encontrado.");
  const canal = await db.canal.update({ where: { id }, data: d });
  return ok({ canal });
});

export const DELETE = rota<{ id: string }>(async (_req, _q, { id }) => {
  const c = await db.canal.delete({ where: { id } }).catch(() => null);
  if (!c) throw new ErroApi(404, "nao_encontrado", "Canal não encontrado.");
  return ok({ apagado: true });
});
