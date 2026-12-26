import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { atualizarIdeia, conteudoComoErroApi, ESQUEMA_IDEIA } from "@/lib/conteudo";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = rota<{ id: string }>(async (_req, _q, { id }) => {
  const ideia = await db.ideia.findUnique({ where: { id }, include: { posts: { select: { id: true, titulo: true, rede: true, status: true, publicarEm: true } }, eventos: { orderBy: { criadoEm: "asc" } } } });
  if (!ideia) throw new ErroApi(404, "nao_encontrado", "Ideia não encontrada.");
  return ok({ ideia });
});

export const PATCH = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, ESQUEMA_IDEIA.omit({ chaveExterna: true }).partial());
  const r = await atualizarIdeia(id, d, quem.nome).catch(conteudoComoErroApi);
  return ok(r);
});

export const DELETE = rota<{ id: string }>(async (_req, _q, { id }) => {
  const i = await db.ideia.delete({ where: { id } }).catch(() => null);
  if (!i) throw new ErroApi(404, "nao_encontrado", "Ideia não encontrada.");
  return ok({ apagada: true });
});
