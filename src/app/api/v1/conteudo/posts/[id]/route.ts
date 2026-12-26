import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { enderecoPublico } from "@/lib/config";
import { apagarPost, atualizarPost, conteudoComoErroApi, ESQUEMA_POST, INCLUI_POST, postParaApi } from "@/lib/conteudo";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = rota<{ id: string }>(async (req, _q, { id }) => {
  const p = await db.post.findUnique({ where: { id }, include: INCLUI_POST });
  if (!p) throw new ErroApi(404, "nao_encontrado", "Post não encontrado.");
  const [eventos, historicoNumeros] = await Promise.all([db.conteudoEvento.findMany({ where: { postId: id }, orderBy: { criadoEm: "asc" } }), db.postNumero.findMany({ where: { postId: id }, orderBy: { dia: "asc" } })]);
  return ok({ post: postParaApi(p, await enderecoPublico(req)), eventos, historicoNumeros });
});

export const PATCH = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, ESQUEMA_POST.omit({ passos: true, chaveExterna: true }).partial());
  const r = await atualizarPost(id, d, quem.nome, quem.tipo === "painel").catch(conteudoComoErroApi);
  return ok({ post: postParaApi(r.post, await enderecoPublico(req)), mudou: r.mudou });
});

export const DELETE = rota<{ id: string }>(async (_req, _q, { id }) => {
  await apagarPost(id).catch(conteudoComoErroApi);
  return ok({ apagado: true });
});
