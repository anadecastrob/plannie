import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import {
  atualizarDemanda,
  ESQUEMA_DEMANDA,
  INCLUI_DEMANDA,
  comoErroApi,
} from "@/lib/demandas";

export const dynamic = "force-dynamic";

export const GET = rota<{ id: string }>(async (_req, _q, { id }) => {
  const demanda = await db.demanda.findUnique({
    where: { id },
    include: { ...INCLUI_DEMANDA, eventos: { orderBy: { criadoEm: "asc" } } },
  });
  if (!demanda)
    throw new ErroApi(404, "nao_encontrado", "Demanda não encontrada.");
  return ok({ demanda });
});

/** Muda o que vier (situação, prazo, responsável...). Cada mudança entra no histórico com o nome da chave. */
export const PATCH = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, ESQUEMA_DEMANDA.partial());
  const { demanda, mudou } = await atualizarDemanda(id, d, quem.nome).catch(
    comoErroApi,
  );
  return ok({ demanda, mudou });
});

export const DELETE = rota<{ id: string }>(async (_req, quem, { id }) => {
  const d = await db.demanda.findUnique({
    where: { id },
    select: { recorrenteId: true },
  });
  if (!d) throw new ErroApi(404, "nao_encontrado", "Demanda não encontrada.");
  if (d.recorrenteId) {
    await atualizarDemanda(id, { status: "CANCELADA" }, quem.nome);
    return ok({
      cancelada: true,
      mensagem: "Era de uma recorrência: ficou cancelada para não voltar.",
    });
  }
  await db.demanda.delete({ where: { id } });
  return ok({ apagada: true });
});
