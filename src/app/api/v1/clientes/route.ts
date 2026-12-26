import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { hoje } from "@/lib/datas";
import { db } from "@/lib/db";
import { normalizarNumero } from "@/lib/telefone";

export const dynamic = "force-dynamic";

export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  const q = u.get("q")?.trim();
  const clientes = await db.cliente.findMany({
    where: { ...(u.get("status") ? { status: u.get("status")! } : {}), ...(q ? { OR: [{ nome: { contains: q } }, { empresa: { contains: q } }, { cidade: { contains: q } }] } : {}) },
    orderBy: { nome: "asc" },
    take: Math.min(200, Number(u.get("limite")) || 100),
    include: {
      projetos: { select: { id: true, nome: true, tipo: true, status: true, url: true, situacao: true } },
      mensalidades: { where: { status: "ATIVA" }, select: { valor: true } },
      faturas: { where: { status: "PENDENTE", vencimento: { lt: hoje() } }, select: { valor: true } },
    },
  });
  return ok({
    clientes: clientes.map(({ mensalidades, faturas, ...c }) => ({ ...c, mensalCentavos: mensalidades.reduce((s, m) => s + m.valor, 0), atrasadoCentavos: faturas.reduce((s, f) => s + f.valor, 0) })),
  });
});

export const POST = rota(async (req) => {
  const d = await corpo(req, z.object({ nome: z.string().trim().min(2).max(120), empresa: z.string().max(120).nullish(), whatsapp: z.string().max(30).nullish(), email: z.string().email().nullish(), documento: z.string().max(30).nullish(), endereco: z.string().max(300).nullish(), cidade: z.string().max(120).nullish(), observacoes: z.string().max(4000).nullish(), negocioId: z.string().nullish() }));
  const c = await db.cliente.create({ data: { ...d, whatsapp: normalizarNumero(d.whatsapp ?? null), negocioId: d.negocioId || null } });
  return ok({ cliente: c }, 201);
});
