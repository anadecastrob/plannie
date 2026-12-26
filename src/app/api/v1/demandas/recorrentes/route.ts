import { corpo, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import {
  criarRecorrente,
  ESQUEMA_RECORRENTE,
  proximaOcorrencia,
  comoErroApi,
} from "@/lib/demandas";

export const dynamic = "force-dynamic";

export const GET = rota(async () => {
  const lista = await db.demandaRecorrente.findMany({
    orderBy: [{ ativa: "desc" }, { titulo: "asc" }],
    include: {
      cliente: { select: { id: true, nome: true } },
      projeto: { select: { id: true, nome: true } },
    },
  });
  return ok({
    recorrentes: lista.map((r) => ({
      ...r,
      proxima: r.ativa ? proximaOcorrencia(r) : null,
    })),
  });
});

export const POST = rota(async (req, quem) => {
  const d = await corpo(req, ESQUEMA_RECORRENTE);
  const recorrente = await criarRecorrente(d, quem.nome).catch(comoErroApi);
  return ok({ recorrente }, 201);
});
