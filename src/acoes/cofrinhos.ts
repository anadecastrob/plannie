"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { Retorno } from "@/acoes/planner";
import { CATEGORIAS_PESSOAIS } from "@/lib/central-tipos";
import { db } from "@/lib/db";
import { ErroDona, exigirDonaAcao } from "@/lib/dona";
import { brl } from "@/lib/etapas";
import { agoraSP, TONS } from "@/lib/planner-tipos";

/** Cofrinhos e orçamento pessoal. Só a dona. É anotação: nada aqui move dinheiro. */

const TETO = 2_000_000_000; // cabe no inteiro de 32 bits do Postgres
class Recusa extends Error {}

const falha = (e: unknown): Retorno => {
  if (e instanceof ErroDona || e instanceof Recusa) return { ok: false, mensagem: e.message };
  console.error("[cofrinhos]", e);
  return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
};
const atualizar = () => {
  revalidatePath("/dinheiro");
  revalidatePath("/");
};

const ESQUEMA = z.object({
  nome: z.string().trim().min(1, "Dê um nome ao cofrinho.").max(40, "Nome curto, até 40 letras."),
  tom: z.enum(TONS),
  alvo: z.number({ error: "Diga quanto quer juntar." }).positive("Diga quanto quer juntar.").max(TETO, "Valor alto demais.").int("Valor inválido."),
  prazo: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Escolha mês e ano.").nullable(),
});

export async function salvarCofrinho(d: { nome: string; tom: string; alvo: number; prazo: string | null }, id?: string): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    const r = ESQUEMA.safeParse(d);
    if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira o cofrinho." };
    if (id) await db.cofrinho.update({ where: { id }, data: r.data });
    else await db.cofrinho.create({ data: { ...r.data, ordem: (await db.cofrinho.count()) + 1 } });
    atualizar();
    return { ok: true, mensagem: id ? "Cofrinho salvo." : "Cofrinho criado." };
  } catch (e) {
    return falha(e);
  }
}

/** Guardar (positivo) ou tirar (negativo), em centavos. Não deixa tirar mais do que há. */
export async function moverCofrinho(id: string, valor: number): Promise<Retorno> {
  try {
    const eu = await exigirDonaAcao();
    if (!Number.isInteger(valor) || valor === 0 || Math.abs(valor) > TETO) return { ok: false, mensagem: "Escreva um valor maior que zero." };
    const nome = await db.$transaction(async (t) => {
      const c = await t.cofrinho.findUnique({ where: { id }, select: { nome: true, arquivadoEm: true } });
      if (!c) throw new Recusa("Esse cofrinho não existe mais.");
      if (c.arquivadoEm) throw new Recusa("Esse cofrinho está arquivado. Reabra antes de mexer.");
      const saldo = (await t.movimentoCofrinho.aggregate({ where: { cofrinhoId: id }, _sum: { valor: true } }))._sum.valor ?? 0;
      if (saldo + valor < 0) throw new Recusa(`Só há ${brl(saldo)} neste cofrinho.`);
      if (saldo + valor > TETO) throw new Recusa("Valor alto demais.");
      await t.movimentoCofrinho.create({ data: { cofrinhoId: id, valor, dia: agoraSP().iso, criadoPor: eu.nome } });
      return c.nome;
    });
    atualizar();
    return { ok: true, mensagem: valor > 0 ? `${brl(valor)} em ${nome}.` : `${brl(-valor)} saíram de ${nome}.` };
  } catch (e) {
    return falha(e);
  }
}

export async function arquivarCofrinho(id: string, arquivar: boolean): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    await db.cofrinho.updateMany({ where: { id }, data: { arquivadoEm: arquivar ? new Date() : null } });
    atualizar();
    return { ok: true, mensagem: arquivar ? "Cofrinho arquivado. O histórico fica." : "Cofrinho de volta." };
  } catch (e) {
    return falha(e);
  }
}

/** Orçamento do mês por categoria (centavos). Zero ou vazio tira a categoria. */
export async function salvarOrcamento(valores: Record<string, number>): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    const itens = Object.entries(valores).filter(([c]) => (CATEGORIAS_PESSOAIS as readonly string[]).includes(c));
    for (const [, v] of itens) if (!Number.isInteger(v) || v < 0 || v > 100_000_000) return { ok: false, mensagem: "Confira os valores: use números como 1.300,00." };
    await db.$transaction(
      itens.map(([categoria, valor]) => (valor ? db.orcamentoPessoal.upsert({ where: { categoria }, update: { valor }, create: { categoria, valor } }) : db.orcamentoPessoal.deleteMany({ where: { categoria } }))),
    );
    atualizar();
    return { ok: true, mensagem: "Orçamento salvo." };
  } catch (e) {
    return falha(e);
  }
}
