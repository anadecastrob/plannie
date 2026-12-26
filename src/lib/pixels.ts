import "server-only";

import { db } from "@/lib/db";

/**
 * Ano em pixels: o humor de cada dia. Só a dona lê (as páginas e ações passam
 * por lib/dona.ts) e não existe rota em /api/v1.
 */

export async function humorEntre(de: string, ate: string) {
  const l = await db.humorDia.findMany({ where: { dia: { gte: de, lte: ate } }, select: { dia: true, humor: true, nota: true } });
  return new Map(l.map((h) => [h.dia, h]));
}

/** Humor e quantos hábitos foram feitos, por dia do ano. */
export async function anoEmPixels(ano: number) {
  const de = `${ano}-01-01`;
  const ate = `${ano}-12-31`;
  const [humor, marcas, habitos, primeiro] = await Promise.all([
    humorEntre(de, ate),
    db.marcacaoHabito.findMany({ where: { dia: { gte: de, lte: ate } }, select: { dia: true, valor: true, habito: { select: { meta: true } } } }),
    db.habito.count({ where: { ativo: true } }),
    db.humorDia.findFirst({ orderBy: { dia: "asc" }, select: { dia: true } }),
  ]);
  const feitos: Record<string, number> = {};
  for (const m of marcas) if (m.valor >= m.habito.meta) feitos[m.dia] = (feitos[m.dia] ?? 0) + 1;
  return {
    humor: Object.fromEntries([...humor.values()].map((h) => [h.dia, { humor: h.humor, nota: h.nota }])) as Record<string, { humor: number; nota: string | null }>,
    feitos,
    habitos,
    primeiroAno: primeiro ? Number(primeiro.dia.slice(0, 4)) : null,
  };
}
