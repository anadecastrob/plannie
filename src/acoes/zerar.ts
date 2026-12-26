"use server";

import { revalidatePath } from "next/cache";

import type { Retorno } from "@/acoes/planner";
import { arquivoDaCopia, fazerCopia } from "@/lib/copias";
import { exigirDona404 } from "@/lib/dona";
import { apagarGrupos, contarZerar, ehGrupoZerar, GRUPOS_ZERAR } from "@/lib/zerar";

/** Palavra que a dona digita para confirmar. */
const PALAVRA = "ZERAR";

/**
 * Trava: um "Recomeçar do zero" por vez (o painel roda num processo só).
 * Um segundo pedido enquanto o primeiro roda é recusado, sem cópia e sem apagar.
 */
let zerando = false;

/** Quantos registros cada grupo tem agora (só a dona; outra conta recebe 404). */
export async function contagemZerar() {
  await exigirDona404();
  return contarZerar();
}

/**
 * Recomeçar do zero: primeiro uma cópia do banco inteiro, depois apaga os
 * grupos escolhidos. Sem cópia, nada é apagado. Só a dona.
 */
export async function zerarGrupos(grupos: unknown, confirmacao: unknown): Promise<Retorno & { copia?: string }> {
  await exigirDona404();
  const lista = Array.isArray(grupos) ? [...new Set(grupos.filter(ehGrupoZerar))] : [];
  if (!lista.length) return { ok: false, mensagem: "Escolha o que zerar." };
  if (typeof confirmacao !== "string" || confirmacao.trim().toUpperCase() !== PALAVRA) return { ok: false, mensagem: `Para confirmar, escreva ${PALAVRA}.` };

  if (zerando) return { ok: false, mensagem: "Já estou zerando o pedido anterior. Espere terminar; nada foi apagado agora." };
  zerando = true;
  try {
    let copia: string | null = null;
    try {
      copia = (await fazerCopia(true))?.nome ?? null;
    } catch (e) {
      console.error("[zerar] cópia", e);
    }
    if (!copia) return { ok: false, mensagem: "Não consegui guardar a cópia do banco antes. Nada foi apagado." };

    try {
      const feito = await apagarGrupos(lista, arquivoDaCopia(copia));
      console.info("[zerar]", { grupos: lista, feito, copia });
      revalidatePath("/", "layout"); // tarefas e dinheiro aparecem em quase todas as telas
      const nomes = GRUPOS_ZERAR.filter((g) => lista.includes(g.id)).map((g) => g.nome.toLowerCase());
      return { ok: true, mensagem: `Pronto, apaguei: ${nomes.join(", ")}. A cópia de antes ficou guardada em Conta › Cópias guardadas (${copia}).`, copia };
    } catch (e) {
      console.error("[zerar]", e);
      return { ok: false, mensagem: `Não consegui apagar; nada mudou. A cópia ${copia} ficou guardada.` };
    }
  } finally {
    zerando = false;
  }
}
