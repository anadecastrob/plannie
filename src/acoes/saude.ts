"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { Retorno } from "@/acoes/planner";
import { db } from "@/lib/db";
import { ErroDona, exigirDona404, exigirDonaAcao } from "@/lib/dona";
import { agoraSP } from "@/lib/planner-tipos";
import { ehHabitoAgua } from "@/lib/saude";

/** Ações da Saúde. Só a dona do painel usa (as outras contas recebem erro). */

const DIA = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Dia inválido.");
const falha = (e: unknown): Retorno => {
  if (e instanceof ErroDona) return { ok: false, mensagem: e.message };
  console.error("[saude]", e);
  return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
};
const atualizar = () => {
  revalidatePath("/saude");
  revalidatePath("/");
};

/** Um registro por dia para passos e sono: grava por cima. */
async function gravarDoDia(tipo: "passos" | "sono", dia: string, valor: number) {
  const ja = await db.registroSaude.findFirst({ where: { tipo, dia }, select: { id: true } });
  if (valor <= 0) {
    if (ja) await db.registroSaude.delete({ where: { id: ja.id } });
    return;
  }
  if (ja) await db.registroSaude.update({ where: { id: ja.id }, data: { valor } });
  else await db.registroSaude.create({ data: { tipo, dia, valor } });
}

const ESQUEMA_REGISTRO = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("passos"), dia: DIA, passos: z.number().int().min(0, "Passos não podem ser negativos.").max(200_000, "Passos demais para um dia.") }),
  z.object({ tipo: z.literal("sono"), dia: DIA, horas: z.number().min(0).max(24, "Mais de 24 horas?") }),
  z.object({ tipo: z.literal("treino"), dia: DIA, titulo: z.string().trim().min(1, "Diga o que é o treino.").max(80), minutos: z.number().int().min(0).max(600), feito: z.boolean().default(false) }),
]);

export async function registrarSaude(d: z.input<typeof ESQUEMA_REGISTRO>): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    const r = ESQUEMA_REGISTRO.safeParse(d);
    if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira o registro." };
    const v = r.data;
    if (v.tipo === "passos") {
      await gravarDoDia("passos", v.dia, v.passos);
      atualizar();
      return { ok: true, mensagem: `${v.passos.toLocaleString("pt-BR")} passos guardados.` };
    }
    if (v.tipo === "sono") {
      await gravarDoDia("sono", v.dia, Math.round(v.horas * 60) / 60);
      atualizar();
      return { ok: true, mensagem: "Noite de sono guardada." };
    }
    const ordem = await db.registroSaude.count({ where: { tipo: "treino", dia: v.dia } });
    const t = await db.registroSaude.create({ data: { tipo: "treino", dia: v.dia, titulo: v.titulo, valor: v.minutos, feito: v.feito, ordem } });
    atualizar();
    return { ok: true, mensagem: "Treino no seu dia.", id: t.id };
  } catch (e) {
    return falha(e);
  }
}

export async function marcarTreino(id: string, feito: boolean): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    await db.registroSaude.updateMany({ where: { id, tipo: "treino" }, data: { feito } });
    atualizar();
    return { ok: true, mensagem: feito ? "Treino feito." : "Treino desmarcado." };
  } catch (e) {
    return falha(e);
  }
}

export async function apagarTreino(id: string): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    await db.registroSaude.deleteMany({ where: { id, tipo: "treino" } });
    atualizar();
    return { ok: true, mensagem: "Treino tirado." };
  } catch (e) {
    return falha(e);
  }
}

/** Refeição da semana (almoço ou jantar de um dia). Texto vazio apaga. */
export async function salvarRefeicao(dia: string, qual: "almoco" | "jantar", texto: string): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    if (!DIA.safeParse(dia).success || (qual !== "almoco" && qual !== "jantar")) return { ok: false, mensagem: "Refeição inválida." };
    const t = texto.trim().slice(0, 80);
    const ja = await db.registroSaude.findFirst({ where: { tipo: "refeicao", dia, titulo: qual }, select: { id: true } });
    if (!t) {
      if (ja) await db.registroSaude.delete({ where: { id: ja.id } });
    } else if (ja) await db.registroSaude.update({ where: { id: ja.id }, data: { texto: t } });
    else await db.registroSaude.create({ data: { tipo: "refeicao", dia, titulo: qual, texto: t } });
    atualizar();
    return { ok: true, mensagem: t ? "Refeição guardada." : "Refeição apagada." };
  } catch (e) {
    return falha(e);
  }
}

/** Copo de água: +1 ou −1 no hábito Água de hoje (o mesmo do Hoje). */
export async function ajustarAgua(delta: 1 | -1): Promise<Retorno> {
  // água é hábito: só a dona; outra conta recebe 404
  await exigirDona404();
  try {
    const hs = await db.habito.findMany({ where: { ativo: true, tipo: "conta" }, orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }] });
    const h = hs.find(ehHabitoAgua);
    if (!h) return { ok: false, mensagem: "Crie o hábito Água primeiro." };
    const dia = agoraSP().iso;
    const atual = (await db.marcacaoHabito.findUnique({ where: { habitoId_dia: { habitoId: h.id, dia } } }))?.valor ?? 0;
    const valor = Math.max(0, Math.min(40, atual + delta));
    if (valor === 0) await db.marcacaoHabito.deleteMany({ where: { habitoId: h.id, dia } });
    else await db.marcacaoHabito.upsert({ where: { habitoId_dia: { habitoId: h.id, dia } }, update: { valor, pulado: false }, create: { habitoId: h.id, dia, valor } });
    atualizar();
    return { ok: true, mensagem: valor >= h.meta ? `Água: ${valor} copos. Floresceu.` : `Água: ${valor} de ${h.meta} copos.` };
  } catch (e) {
    return falha(e);
  }
}

/** Sem o hábito Água ainda: cria com 8 copos (aparece também no Hoje). */
export async function criarHabitoAgua(): Promise<Retorno> {
  // água é hábito: só a dona; outra conta recebe 404
  await exigirDona404();
  try {
    const hs = await db.habito.findMany({ where: { ativo: true, tipo: "conta" } });
    if (hs.some(ehHabitoAgua)) return { ok: true, mensagem: "O hábito Água já existe." };
    const ordem = (await db.habito.count()) + 1;
    await db.habito.create({ data: { nome: "Água", tipo: "conta", meta: 8, icone: "droplet", tom: "ceu", detalhe: "copos no dia", ordem } });
    atualizar();
    return { ok: true, mensagem: "Hábito Água plantado: 8 copos." };
  } catch (e) {
    return falha(e);
  }
}
