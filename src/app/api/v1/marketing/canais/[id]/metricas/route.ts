import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { lerDia } from "@/lib/datas";
import { db } from "@/lib/db";
import { registrarMetricas } from "@/lib/marketing";
import { tipoCanal } from "@/lib/marketing-tipos";

export const dynamic = "force-dynamic";

/** Registra os números de um dia (o mesmo dia de novo substitui). Chaves fora do tipo são ignoradas e devolvidas. */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), valores: z.record(z.string(), z.number().finite().min(0)) }));
  const c = await db.canal.findUnique({ where: { id }, select: { tipo: true } });
  if (!c) throw new ErroApi(404, "nao_encontrado", "Canal não encontrado.");
  const validas = tipoCanal(c.tipo).metricas.map((m) => m.id);
  const ignoradas = Object.keys(d.valores).filter((k) => !validas.includes(k));
  const gravadas = await registrarMetricas(id, d.valores, quem.tipo === "chave" ? `api:${quem.nome}` : "manual", d.dia ? (lerDia(d.dia) ?? undefined) : undefined);
  return ok({ gravadas, ignoradas, aceitas: validas }, 201);
});
