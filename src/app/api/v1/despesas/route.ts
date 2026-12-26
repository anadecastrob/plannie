import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { competenciaDe, ehCompetencia, hoje, lerDia, limitesMes } from "@/lib/datas";
import { db } from "@/lib/db";
import { INCLUI_DESPESA, prepararMes } from "@/lib/financas";
import { CATEGORIAS_DESPESA, FORMAS_PAGAR } from "@/lib/rotulos";

export const dynamic = "force-dynamic";

const CATS = CATEGORIAS_DESPESA.map((c) => c.id) as [string, ...string[]];
const FORMAS = FORMAS_PAGAR.map((c) => c.id) as [string, ...string[]];
const DIA = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Contas a pagar do mês (ou todas as atrasadas). Busca por descrição, fornecedor ou freela. */
export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  await prepararMes();
  const m = u.get("mes");
  const comp = ehCompetencia(m) ? m : competenciaDe();
  const { inicio, fim } = limitesMes(comp);
  const q = u.get("q")?.trim();
  const status = u.get("status");
  const where = {
    ...(u.get("atrasadas") === "1" ? { status: "PENDENTE", vencimento: { lt: hoje() } } : { vencimento: { gte: inicio, lte: fim } }),
    ...(status && u.get("atrasadas") !== "1" ? { status } : {}),
    ...(u.get("categoria") ? { categoria: u.get("categoria")! } : {}),
    ...(q ? { OR: [{ descricao: { contains: q } }, { fornecedor: { contains: q } }, { freela: { nome: { contains: q } } }] } : {}),
  };
  const despesas = await db.despesa.findMany({ where, orderBy: { vencimento: "asc" }, include: INCLUI_DESPESA, take: 300 });
  return ok({ mes: comp, despesas });
});

/** Lança uma conta (pagaEm = já paga). valor em centavos. */
export const POST = rota(async (req) => {
  const d = await corpo(
    req,
    z.object({
      descricao: z.string().trim().min(1).max(120),
      valor: z.number().int().positive(),
      categoria: z.enum(CATS).default("OUTRO"),
      vencimento: DIA.optional(),
      fornecedor: z.string().max(120).nullish(),
      freelaId: z.string().nullish(),
      projetoId: z.string().nullish(),
      pagaEm: DIA.optional(),
      forma: z.enum(FORMAS).optional(),
      observacoes: z.string().max(1000).nullish(),
    }),
  );
  const despesa = await db.despesa.create({
    data: {
      descricao: d.descricao,
      valor: d.valor,
      categoria: d.categoria,
      vencimento: lerDia(d.vencimento ?? d.pagaEm) ?? hoje(),
      fornecedor: d.fornecedor || null,
      freelaId: d.freelaId || null,
      projetoId: d.projetoId || null,
      observacoes: d.observacoes || null,
      ...(d.pagaEm ? { status: "PAGA", pagaEm: lerDia(d.pagaEm), forma: d.forma ?? "pix" } : {}),
    },
    include: INCLUI_DESPESA,
  });
  return ok({ despesa }, 201);
});
