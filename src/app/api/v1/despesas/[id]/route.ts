import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { hoje, lerDia } from "@/lib/datas";
import { db } from "@/lib/db";
import { FORMAS_PAGAR } from "@/lib/rotulos";

export const dynamic = "force-dynamic";

const FORMAS = FORMAS_PAGAR.map((c) => c.id) as [string, ...string[]];

/** Paga (com data, forma e o valor que veio de fato), cancela ou volta para pendente. */
export const PATCH = rota<{ id: string }>(async (req, _q, { id }) => {
  const d = await corpo(req, z.object({ status: z.enum(["PAGA", "CANCELADA", "PENDENTE"]).optional(), pagaEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), forma: z.enum(FORMAS).optional(), valor: z.number().int().positive().optional() }));
  const atual = await db.despesa.findUnique({ where: { id } });
  if (!atual) throw new ErroApi(404, "nao_encontrado", "Conta não encontrada.");
  const mudouValor = d.valor !== undefined && d.valor !== atual.valor;
  const data = {
    ...(d.valor !== undefined ? { valor: d.valor } : {}),
    ...(mudouValor && atual.impostoDe ? { ajustada: true } : {}),
    ...(d.status === "PAGA" ? { status: "PAGA", pagaEm: lerDia(d.pagaEm) ?? hoje(), forma: d.forma ?? atual.forma ?? "pix" } : d.status === "CANCELADA" ? { status: "CANCELADA", ajustada: true } : d.status === "PENDENTE" ? { status: "PENDENTE", pagaEm: null } : {}),
  };
  return ok({ despesa: await db.despesa.update({ where: { id }, data }) });
});
