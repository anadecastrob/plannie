import "server-only";

import { cache } from "react";

import { db } from "@/lib/db";
import { PAUSADOS_PADRAO, PAUSAVEIS, type Pausados, type Pausavel } from "@/lib/recursos";

const CHAVE = "pausados";

/** O que está pausado agora: o padrão de recursos.ts com o que a dona mudou em Ajustes. */
export const lerPausados = cache(async (): Promise<Pausados> => {
  const bruto = (await db.config.findUnique({ where: { chave: CHAVE } }))?.valor;
  const r = { ...PAUSADOS_PADRAO };
  if (!bruto) return r;
  try {
    const v = JSON.parse(bruto) as Record<string, unknown>;
    for (const { id } of PAUSAVEIS) if (typeof v[id] === "boolean") r[id] = v[id];
  } catch {
    /* valor estragado: vale o padrão */
  }
  return r;
});

export async function gravarPausa(id: Pausavel, pausado: boolean) {
  const valor = JSON.stringify({ ...(await lerPausados()), [id]: pausado });
  await db.config.upsert({ where: { chave: CHAVE }, update: { valor }, create: { chave: CHAVE, valor } });
}
