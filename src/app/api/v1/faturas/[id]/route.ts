import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { lerDia } from "@/lib/datas";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Marca a fatura como paga (com data e forma) ou cancela. */
export const PATCH = rota<{ id: string }>(async (req, _q, { id }) => {
  const d = await corpo(req, z.object({ status: z.enum(["PAGA", "CANCELADA", "PENDENTE"]), pagaEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), forma: z.enum(["pix", "cartao", "boleto", "dinheiro", "transferencia", "link"]).optional() }));
  const f = await db.fatura.findUnique({ where: { id } });
  if (!f) throw new ErroApi(404, "nao_encontrado", "Fatura não encontrada.");
  const data =
    d.status === "PAGA" ? { status: "PAGA", pagaEm: lerDia(d.pagaEm) ?? new Date(), forma: d.forma ?? "pix" } : d.status === "CANCELADA" ? { status: "CANCELADA" } : { status: "PENDENTE", pagaEm: null, forma: null };
  return ok({ fatura: await db.fatura.update({ where: { id }, data }) });
});
