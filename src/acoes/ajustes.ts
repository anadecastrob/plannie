"use server";

import { revalidatePath } from "next/cache";

import type { Retorno } from "@/acoes/planner";
import { ErroDona, exigirDonaAcao } from "@/lib/dona";
import { gravarPausa } from "@/lib/pausados";
import { ehPausavel, PAUSAVEIS } from "@/lib/recursos";

/** Ajustes › Pausados: tira ou devolve uma parte do painel às telas. Nada é apagado. */
export async function mudarPausa(id: string, pausado: boolean): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    if (!ehPausavel(id)) return { ok: false, mensagem: "Não conheço essa parte do painel." };
    await gravarPausa(id, pausado);
    revalidatePath("/", "layout");
    const nome = PAUSAVEIS.find((p) => p.id === id)!.nome;
    return { ok: true, mensagem: pausado ? `Pausado: ${nome}. Saiu das telas, nada foi apagado.` : `Reativado: ${nome}. Voltou às telas.` };
  } catch (e) {
    if (e instanceof ErroDona) return { ok: false, mensagem: e.message };
    console.error("[ajustes]", e);
    return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
  }
}
