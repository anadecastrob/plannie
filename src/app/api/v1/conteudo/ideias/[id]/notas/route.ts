import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { anotarIdeia, conteudoComoErroApi } from "@/lib/conteudo";

export const dynamic = "force-dynamic";

export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const { texto } = await corpo(req, z.object({ texto: z.string().trim().min(1).max(4000) }));
  return ok({ nota: await anotarIdeia(id, texto, quem.nome).catch(conteudoComoErroApi) }, 201);
});
