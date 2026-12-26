import { ok, rota } from "@/lib/api";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Contas que se repetem (mensais e anuais) e quanto pesam por mês. */
export const GET = rota(async () => {
  const fixas = await db.despesaFixa.findMany({ orderBy: [{ status: "asc" }, { diaVencimento: "asc" }], include: { freela: { select: { id: true, nome: true } }, projeto: { select: { id: true, nome: true } } } });
  const porMes = fixas.filter((f) => f.status === "ATIVA").reduce((s, f) => s + (f.frequencia === "ANUAL" ? Math.round(f.valor / 12) : f.valor), 0);
  return ok({ porMesCentavos: porMes, fixas });
});
