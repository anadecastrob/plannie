"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { Retorno } from "@/acoes/planner";
import { IDS_AREA } from "@/lib/central-tipos";
import { db } from "@/lib/db";
import { criarDemanda, ErroDemanda, responsavelPadrao } from "@/lib/demandas";
import { ErroDona, exigirDonaAcao } from "@/lib/dona";
import { resumoNota } from "@/lib/notas";

/** Ações das Notas. Só a dona do painel. */

export type RetornoNota = Retorno & { em?: string; demandaId?: string };

const ESQUEMA = z.object({
  titulo: z.string().max(200, "Título longo demais (até 200 letras)."),
  texto: z.string().max(100_000, "Texto longo demais para uma nota só."),
  area: z.enum(IDS_AREA).nullable(),
});

const falha = (e: unknown): RetornoNota => {
  if (e instanceof ErroDona || e instanceof ErroDemanda) return { ok: false, mensagem: e.message };
  console.error("[notas]", e);
  return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
};

/** "e:<id>" é um item da Entrada que ainda não virou nota: cria a nota ligada a ele. */
async function deVerdade(id: string, quem: string) {
  if (!id.startsWith("e:")) return db.nota.findUnique({ where: { id } });
  const entradaId = id.slice(2);
  const e = await db.entrada.findUnique({ where: { id: entradaId }, select: { texto: true, area: true } });
  if (!e) return null;
  return db.nota.upsert({ where: { entradaId }, update: {}, create: { entradaId, texto: e.texto ?? "", area: e.area, criadoPor: quem } });
}

/**
 * Grava a nota. Nota nova vem com `criar` e o id sorteado na tela: se a rede
 * cair depois de gravar, tentar de novo não cria outra igual.
 */
export async function salvarNota(id: string, d: { titulo: string; texto: string; area: string | null }, criar = false): Promise<RetornoNota> {
  try {
    const eu = await exigirDonaAcao();
    const r = ESQUEMA.safeParse(d);
    if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira a nota." };
    const dados = { titulo: r.data.titulo.trim() || null, texto: r.data.texto, area: r.data.area };
    if (criar) {
      if (!z.uuid().safeParse(id).success) return { ok: false, mensagem: "Não consegui criar a nota. Recarregue a página." };
      const n = await db.nota.upsert({ where: { id }, update: dados, create: { id, ...dados, criadoPor: eu.nome } });
      return { ok: true, mensagem: "Salvo.", id: n.id, em: n.atualizadoEm.toISOString() };
    }
    const atual = await deVerdade(id, eu.nome);
    if (!atual) return { ok: false, mensagem: "Essa nota não existe mais." };
    const n = await db.nota.update({ where: { id: atual.id }, data: dados });
    if (n.fixada) revalidatePath("/");
    return { ok: true, mensagem: "Salvo.", id: n.id, em: n.atualizadoEm.toISOString() };
  } catch (e) {
    return falha(e);
  }
}

export async function fixarNota(id: string, fixada: boolean): Promise<RetornoNota> {
  try {
    const eu = await exigirDonaAcao();
    const n = await deVerdade(id, eu.nome);
    if (!n) return { ok: false, mensagem: "Essa nota não existe mais." };
    await db.nota.update({ where: { id: n.id }, data: { fixada, atualizadoEm: n.atualizadoEm } });
    revalidatePath("/");
    return { ok: true, mensagem: fixada ? "Fixada no Hoje." : "Saiu do Hoje.", id: n.id };
  } catch (e) {
    return falha(e);
  }
}

export async function arquivarNota(id: string, arquivar: boolean): Promise<RetornoNota> {
  try {
    const eu = await exigirDonaAcao();
    const n = await deVerdade(id, eu.nome);
    if (!n) return { ok: false, mensagem: "Essa nota não existe mais." };
    await db.nota.update({ where: { id: n.id }, data: { arquivadaEm: arquivar ? new Date() : null, ...(arquivar ? { fixada: false } : {}), atualizadoEm: n.atualizadoEm } });
    revalidatePath("/");
    return { ok: true, mensagem: arquivar ? "Nota arquivada." : "Nota de volta à lista.", id: n.id };
  } catch (e) {
    return falha(e);
  }
}

/** Cria a tarefa com o título da nota e guarda a ligação. A nota continua. */
export async function notaViraTarefa(id: string): Promise<RetornoNota> {
  try {
    const eu = await exigirDonaAcao();
    const n = await deVerdade(id, eu.nome);
    if (!n) return { ok: false, mensagem: "Essa nota não existe mais." };
    if (n.demandaId && (await db.demanda.count({ where: { id: n.demandaId } }))) return { ok: true, mensagem: "Essa nota já virou tarefa.", id: n.id, demandaId: n.demandaId };
    const titulo = (n.titulo || resumoNota(n.texto, 160)).slice(0, 160);
    if (!titulo) return { ok: false, mensagem: "Escreva algo na nota antes." };
    // Só o título vai para a tarefa: a equipe lê as tarefas, e a nota é só da dona.
    const d = await criarDemanda({ titulo, area: (IDS_AREA as readonly string[]).includes(n.area ?? "") ? (n.area as (typeof IDS_AREA)[number]) : null, responsavel: await responsavelPadrao() }, eu.nome);
    await db.nota.update({ where: { id: n.id }, data: { demandaId: d.id, atualizadoEm: n.atualizadoEm } });
    revalidatePath("/");
    revalidatePath("/demandas");
    return { ok: true, mensagem: "Tarefa criada com o título da nota.", id: n.id, demandaId: d.id };
  } catch (e) {
    return falha(e);
  }
}

/** Apaga de vez. Se ela veio da Entrada, o item de lá é arquivado para não voltar à lista. */
export async function apagarNota(id: string): Promise<RetornoNota> {
  try {
    await exigirDonaAcao();
    const entradaId = id.startsWith("e:") ? id.slice(2) : ((await db.nota.findUnique({ where: { id }, select: { entradaId: true } }))?.entradaId ?? null);
    if (!id.startsWith("e:")) await db.nota.deleteMany({ where: { id } });
    if (entradaId) await db.entrada.updateMany({ where: { id: entradaId }, data: { situacao: "ARQUIVADA" } });
    revalidatePath("/");
    revalidatePath("/entrada");
    return { ok: true, mensagem: "Nota apagada." };
  } catch (e) {
    return falha(e);
  }
}
