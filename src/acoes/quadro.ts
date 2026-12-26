"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { Retorno } from "@/acoes/planner";
import { db } from "@/lib/db";
import { ErroDona, exigirDonaAcao } from "@/lib/dona";
import { TONS } from "@/lib/planner-tipos";
import { apagarImagemQuadro, carregarQuadro } from "@/lib/quadro";

/** Ações do Quadro de visão (só a dona). */

const falha = (e: unknown): Retorno => {
  if (e instanceof ErroDona) return { ok: false, mensagem: e.message };
  console.error("[quadro]", e);
  return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
};
const pct = (min: number, max: number) => z.number().finite().transform((n) => Math.max(min, Math.min(max, n)));

/** Endereços novos das imagens (os assinados vencem em 10 min). */
export async function renovarQuadro() {
  await exigirDonaAcao();
  return carregarQuadro();
}

export async function criarFrase(d: { texto: string; tom: string; x: number; y: number }): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    const r = z.object({ texto: z.string().trim().min(1, "Escreva a frase.").max(160), tom: z.enum(TONS), x: pct(0, 84), y: pct(0, 90) }).safeParse(d);
    if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira a frase." };
    const z1 = ((await db.quadroItem.aggregate({ _max: { z: true } }))._max.z ?? 0) + 1;
    const rotacao = Math.round((Math.random() * 8 - 4) * 10) / 10;
    const i = await db.quadroItem.create({ data: { tipo: "frase", texto: r.data.texto, tom: r.data.tom, x: r.data.x, y: r.data.y, largura: 18, rotacao, z: z1 } });
    revalidatePath("/quadro");
    return { ok: true, mensagem: "Frase no quadro.", id: i.id };
  } catch (e) {
    return falha(e);
  }
}

const ESQUEMA_EDITAR = z.object({
  x: pct(0, 100).optional(),
  y: pct(0, 95).optional(),
  largura: pct(8, 60).optional(),
  rotacao: pct(-4, 4).optional(),
  z: z.number().int().min(0).max(1_000_000).optional(),
  legenda: z.string().trim().max(120).nullable().optional(),
  texto: z.string().trim().min(1).max(160).optional(),
  tom: z.enum(TONS).optional(),
});

/** Mexer no item: posição (sem grade), tamanho, giro, legenda, frase. */
export async function editarItem(id: string, d: z.input<typeof ESQUEMA_EDITAR>): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    const r = ESQUEMA_EDITAR.safeParse(d);
    if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira." };
    const v = r.data;
    await db.quadroItem.updateMany({ where: { id }, data: { ...v, ...(v.legenda !== undefined ? { legenda: v.legenda || null } : {}) } });
    revalidatePath("/quadro");
    return { ok: true, mensagem: "Guardado." };
  } catch (e) {
    return falha(e);
  }
}

export async function paraFrente(id: string): Promise<Retorno & { z?: number }> {
  try {
    await exigirDonaAcao();
    const z1 = ((await db.quadroItem.aggregate({ _max: { z: true } }))._max.z ?? 0) + 1;
    await db.quadroItem.updateMany({ where: { id }, data: { z: z1 } });
    revalidatePath("/quadro");
    return { ok: true, mensagem: "Foi para a frente.", z: z1 };
  } catch (e) {
    return falha(e);
  }
}

/** Apaga de verdade (o banco e o arquivo). A tela só chama depois dos 5 s do Desfazer. */
export async function apagarItem(id: string): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    const i = await db.quadroItem.findUnique({ where: { id } });
    if (!i) return { ok: true, mensagem: "Já tinha saído." };
    await db.quadroItem.delete({ where: { id } });
    await apagarImagemQuadro(i.arquivo);
    revalidatePath("/quadro");
    return { ok: true, mensagem: "Apagado." };
  } catch (e) {
    return falha(e);
  }
}
