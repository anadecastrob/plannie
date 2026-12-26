import { corpo, ok, rota } from "@/lib/api";
import { conteudoComoErroApi, criarIdeia, ESQUEMA_IDEIA } from "@/lib/conteudo";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  const ideias = await db.ideia.findMany({
    where: {
      ...(u.get("status") ? { status: u.get("status")! } : { status: { not: "DESCARTADA" } }),
      ...(u.get("marca") ? { marca: u.get("marca")! } : {}),
      ...(u.get("rede") ? { rede: u.get("rede")! } : {}),
      ...(u.get("responsavel") ? { responsavel: u.get("responsavel")! } : {}),
      ...(u.get("fonte") ? { fonte: u.get("fonte")! } : {}),
      ...(u.get("q") ? { OR: [{ titulo: { contains: u.get("q")! } }, { descricao: { contains: u.get("q")! } }] } : {}),
    },
    orderBy: { criadoEm: "desc" },
    include: { posts: { select: { id: true, titulo: true, rede: true, status: true, publicarEm: true } } },
    take: Math.min(Number(u.get("limite")) || 200, 500),
  });
  return ok({ ideias });
});

export const POST = rota(async (req, quem) => {
  const d = await corpo(req, ESQUEMA_IDEIA);
  const r = await criarIdeia(d, quem.nome, "AGENTE").catch(conteudoComoErroApi);
  return ok({ nova: r.nova, ideia: r.ideia }, r.nova ? 201 : 200);
});
