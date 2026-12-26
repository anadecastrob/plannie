import { ok, rota } from "@/lib/api";
import { apagarMidia, conteudoComoErroApi, retirarAprovacao } from "@/lib/conteudo";
import { db } from "@/lib/db";
import { entregarMidia } from "@/lib/midias";

export const dynamic = "force-dynamic";

export const GET = rota<{ id: string }>(async (req, _q, { id }) => entregarMidia(req, id));

export const DELETE = rota<{ id: string }>(async (_req, quem, { id }) => {
  const m = await db.midia.findUnique({ where: { id }, select: { postId: true } });
  await apagarMidia(id, quem.nome).catch(conteudoComoErroApi);
  if (m && quem.tipo === "chave") await retirarAprovacao(m.postId, quem.nome, "os arquivos mudaram depois");
  return ok({ apagado: true });
});
