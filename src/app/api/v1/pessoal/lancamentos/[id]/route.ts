import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { editarLancamento, ESQUEMA_LANCAMENTO_EDITAR } from "@/lib/central";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Muda o que veio: { pago, valor, vencimento, descricao, categoria, tipo }. */
export const PATCH = rota<{ id: string }>(async (req, _q, { id }) => {
  const d = await corpo(req, ESQUEMA_LANCAMENTO_EDITAR);
  return ok({ lancamento: await editarLancamento(id, d) });
});

export const DELETE = rota<{ id: string }>(async (_req, _q, { id }) => {
  const r = await db.lancamentoPessoal.deleteMany({ where: { id } });
  if (!r.count) throw new ErroApi(404, "nao_encontrado", "Lançamento não encontrado.");
  return ok({ apagado: id });
});
