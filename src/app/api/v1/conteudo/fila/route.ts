import { ok, rota } from "@/lib/api";
import { enderecoPublico } from "@/lib/config";
import { INCLUI_POST, postParaApi, postsEntre } from "@/lib/conteudo";
import { hoje, isoDia } from "@/lib/datas";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** O que este agente tem para fazer: ideias liberadas, posts em produção e os de hoje. */
export const GET = rota(async (req, quem) => {
  const base = await enderecoPublico(req);
  const nome = new URL(req.url).searchParams.get("responsavel") || quem.nome;
  const meu = { OR: [{ responsavel: nome }, { responsavel: null }] };
  const [ideias, producao, dia, semNumeros] = await Promise.all([
    db.ideia.findMany({ where: { status: "A_FAZER", ...meu }, orderBy: { atualizadoEm: "asc" }, take: 50 }),
    db.post.findMany({ where: { status: { in: ["RASCUNHO", "EM_PRODUCAO"] }, responsavel: nome }, include: INCLUI_POST, orderBy: { publicarEm: "asc" }, take: 50 }),
    postsEntre(isoDia(hoje()), isoDia(hoje())),
    db.post.findMany({ where: { status: "POSTADO", numeros: { none: {} }, postadoEm: { gte: new Date(Date.now() - 30 * 86_400_000) } }, select: { id: true, titulo: true, rede: true, link: true, postadoEm: true }, take: 50 }),
  ]);
  return ok({ responsavel: nome, ideiasParaProduzir: ideias, emProducao: producao.map((p) => postParaApi(p, base)), hoje: dia.map((p) => postParaApi(p, base)), postadosSemNumeros: semNumeros });
});
