"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { Retorno } from "@/acoes/planner";
import { db } from "@/lib/db";
import { ErroDona, exigirDonaAcao } from "@/lib/dona";
import { diaValido } from "@/lib/empresas";
import { agoraSP, nomeHumor } from "@/lib/planner-tipos";

/** Ano em pixels: marca (1 a 5) ou limpa (null) o humor de um dia. Só a dona. */
const ESQUEMA = z.object({
  dia: z.string().refine(diaValido, "Esse dia não existe."),
  humor: z.number().int().min(1).max(5).nullable(),
  nota: z.string().trim().max(200, "Anotação curta, até 200 letras.").nullish(),
});

export async function marcarHumor(dia: string, humor: number | null, nota?: string | null): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    const r = ESQUEMA.safeParse({ dia, humor, nota });
    if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira o dia." };
    if (dia > agoraSP().iso) return { ok: false, mensagem: "Esse dia ainda não chegou." };
    if (r.data.humor === null) await db.humorDia.deleteMany({ where: { dia } });
    else {
      const extra = nota === undefined ? {} : { nota: r.data.nota || null };
      await db.humorDia.upsert({ where: { dia }, update: { humor: r.data.humor, ...extra }, create: { dia, humor: r.data.humor, ...extra } });
    }
    revalidatePath("/");
    revalidatePath("/pixels");
    return { ok: true, mensagem: r.data.humor === null ? "Dia sem marca." : `Guardado: ${nomeHumor(r.data.humor)}.` };
  } catch (e) {
    if (e instanceof ErroDona) return { ok: false, mensagem: e.message };
    console.error("[pixels]", e);
    return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
  }
}
