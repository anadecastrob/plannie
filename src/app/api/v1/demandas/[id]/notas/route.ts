import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { anotarDemanda, comoErroApi } from "@/lib/demandas";

export const dynamic = "force-dynamic";

export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const { texto } = await corpo(
    req,
    z.object({ texto: z.string().trim().min(1).max(4000) }),
  );
  const nota = await anotarDemanda(id, texto, quem.nome).catch(comoErroApi);
  return ok({ nota }, 201);
});
