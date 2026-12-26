import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Liga ou pausa a recorrência (para mudar o resto, use o painel). */
export const PATCH = rota<{ id: string }>(async (req, _q, { id }) => {
  const { ativa } = await corpo(req, z.object({ ativa: z.boolean() }));
  if (
    !(await db.demandaRecorrente.findUnique({
      where: { id },
      select: { id: true },
    }))
  )
    throw new ErroApi(404, "nao_encontrado", "Recorrência não encontrada.");
  const recorrente = await db.demandaRecorrente.update({
    where: { id },
    data: { ativa },
  });
  return ok({ recorrente });
});
