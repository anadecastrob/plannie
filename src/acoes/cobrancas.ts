"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { confirmarPagamento, criarCobranca } from "@/lib/checkout";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const falha = (e: unknown): Resultado => ({ ok: false, mensagem: e instanceof Error ? e.message : String(e) });

// ------------------------------------------------------------ Cobranças

export async function novaCobranca(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const valor = Math.round(Number(texto(f, "valor").replace(/\./g, "").replace(",", ".")) * 100);
  const titulo = texto(f, "titulo");
  if (!titulo) return { ok: false, mensagem: "Diga o que está sendo cobrado." };
  if (!Number.isFinite(valor) || valor < 100) return { ok: false, mensagem: "Valor mínimo: R$ 1,00." };
  try {
    const c = await criarCobranca({
      titulo,
      valor,
      descricao: texto(f, "descricao") || null,
      email: texto(f, "email") || null,
      nomeCliente: texto(f, "nomeCliente") || null,
      validadeDias: Number(texto(f, "validade")) || 7,
    });
    revalidatePath("/cobrancas");
    return { ok: true, mensagem: `Link criado: ${c.link}`, dados: { link: c.link } };
  } catch (e) {
    return falha(e);
  }
}

export async function marcarPaga(id: string) {
  await exigirUsuario();
  await confirmarPagamento(id, "manual");
  revalidatePath("/cobrancas");
}

export async function cancelarCobranca(id: string) {
  await exigirUsuario();
  await db.cobranca.updateMany({ where: { id, status: { not: "PAGA" } }, data: { status: "CANCELADA" } });
  revalidatePath("/cobrancas");
}
