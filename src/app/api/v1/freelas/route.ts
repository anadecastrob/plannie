import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { normalizarNumero } from "@/lib/telefone";

export const dynamic = "force-dynamic";

/** Freelas com o total pago e a pagar (centavos). */
export const GET = rota(async (req) => {
  const todos = new URL(req.url).searchParams.get("todos") === "1";
  const [freelas, somas] = await Promise.all([
    db.freela.findMany({ where: todos ? {} : { ativo: true }, orderBy: { nome: "asc" } }),
    db.despesa.groupBy({ by: ["freelaId", "status"], where: { freelaId: { not: null }, status: { not: "CANCELADA" } }, _sum: { valor: true } }),
  ]);
  const t = (id: string, s: string) => somas.find((x) => x.freelaId === id && x.status === s)?._sum.valor ?? 0;
  return ok({ freelas: freelas.map((f) => ({ ...f, pagoCentavos: t(f.id, "PAGA"), aPagarCentavos: t(f.id, "PENDENTE") })) });
});

export const POST = rota(async (req) => {
  const d = await corpo(req, z.object({ nome: z.string().trim().min(2).max(120), funcao: z.string().max(80).nullish(), whatsapp: z.string().max(30).nullish(), email: z.string().email().nullish(), pix: z.string().max(140).nullish(), documento: z.string().max(30).nullish(), observacoes: z.string().max(2000).nullish() }));
  const f = await db.freela.create({ data: { ...d, whatsapp: normalizarNumero(d.whatsapp ?? null) } });
  return ok({ freela: f }, 201);
});
