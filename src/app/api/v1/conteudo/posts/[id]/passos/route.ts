import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { conteudoComoErroApi, ErroConteudo, marcarPasso } from "@/lib/conteudo";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Marca um passo pelo id ou pelo texto exato. */
export const PATCH = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ passoId: z.string().optional(), texto: z.string().trim().optional(), feito: z.boolean() }));
  const passo = d.passoId ?? (d.texto ? (await db.postPasso.findFirst({ where: { postId: id, texto: d.texto }, select: { id: true } }))?.id : undefined);
  try {
    if (!passo) throw new ErroConteudo("Passo não encontrado.");
    return ok({ passo: await marcarPasso(id, passo, d.feito, quem.nome) });
  } catch (e) {
    return conteudoComoErroApi(e);
  }
});
