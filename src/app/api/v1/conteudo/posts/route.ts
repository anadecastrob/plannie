import type { Prisma } from "@/generated/prisma/client";
import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { enderecoPublico } from "@/lib/config";
import { conteudoComoErroApi, criarPost, ESQUEMA_POST, INCLUI_POST, postParaApi, somarDias } from "@/lib/conteudo";
import { instante } from "@/lib/conteudo-tipos";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  const base = await enderecoPublico(req);
  const de = u.get("de");
  const ate = u.get("ate");
  for (const d of [de, ate]) if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new ErroApi(400, "dia_invalido", "de e ate: AAAA-MM-DD.");
  const onde: Prisma.PostWhereInput = {
    ...(u.get("status") ? { status: u.get("status")! } : {}),
    ...(u.get("marca") ? { marca: u.get("marca")! } : {}),
    ...(u.get("rede") ? { rede: u.get("rede")! } : {}),
    ...(u.get("responsavel") ? { responsavel: u.get("responsavel")! } : {}),
    ...(u.get("ideiaId") ? { ideiaId: u.get("ideiaId")! } : {}),
    ...(u.get("chaveExterna") ? { chaveExterna: u.get("chaveExterna")! } : {}),
    ...(u.get("q") ? { OR: [{ titulo: { contains: u.get("q")! } }, { legenda: { contains: u.get("q")! } }] } : {}),
    ...(de || ate ? { publicarEm: { ...(de ? { gte: instante(de, "00:00")! } : {}), ...(ate ? { lt: instante(somarDias(ate, 1), "00:00")! } : {}) } } : {}),
  };
  const posts = await db.post.findMany({ where: onde, include: INCLUI_POST, orderBy: [{ publicarEm: { sort: "asc", nulls: "last" } }, { criadoEm: "desc" }], take: Math.min(Number(u.get("limite")) || 100, 300) });
  return ok({ posts: posts.map((p) => postParaApi(p, base)) });
});

export const POST = rota(async (req, quem) => {
  const d = await corpo(req, ESQUEMA_POST);
  const r = await criarPost(d, quem.nome, quem.tipo === "painel").catch(conteudoComoErroApi);
  return ok({ novo: r.novo, post: postParaApi(r.post, await enderecoPublico(req)) }, r.novo ? 201 : 200);
});
