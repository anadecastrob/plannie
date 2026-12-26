import { ok, rota } from "@/lib/api";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  const projetos = await db.projeto.findMany({
    where: { ...(u.get("tipo") ? { tipo: u.get("tipo")! } : {}), ...(u.get("situacao") ? { situacao: u.get("situacao")! } : {}), ...(u.get("clienteId") ? { clienteId: u.get("clienteId")! } : {}) },
    orderBy: { nome: "asc" },
    include: { cliente: { select: { id: true, nome: true } } },
  });
  return ok({ projetos });
});
