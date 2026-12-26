"use server";

import { revalidatePath } from "next/cache";

import type { Retorno } from "@/acoes/planner";
import { db } from "@/lib/db";
import { agoraSP } from "@/lib/planner-tipos";
import { carregarRotinas, ESQUEMA_ROTINA, ehTipoRotina, estadoDia, garantirRotinas, listaIds } from "@/lib/rotinas";
import { exigirUsuario } from "@/lib/sessao";

/** Ações das rotinas da manhã e da noite. */

const atualizar = () => {
  revalidatePath("/");
  revalidatePath("/planos");
};

export async function dadosRotinas() {
  await exigirUsuario();
  return carregarRotinas();
}

/** Marca, desmarca ou pula um passo de hoje. Devolve se a rotina fechou. */
export async function marcarPasso(rotinaId: string, passoId: string, acao: "feito" | "desfeito" | "pular" | "voltar"): Promise<Retorno & { fechada?: boolean }> {
  await exigirUsuario();
  const r = await db.rotina.findUnique({ where: { id: rotinaId }, include: { passos: { select: { id: true } } } });
  if (!r || !r.passos.some((p) => p.id === passoId)) return { ok: false, mensagem: "Passo não encontrado." };
  const dia = agoraSP().iso;
  const ja = await db.rotinaDia.findUnique({ where: { rotinaId_dia: { rotinaId, dia } } });
  if (!ja && (acao === "desfeito" || acao === "voltar")) return { ok: true, mensagem: "Nada a desfazer." };
  let feitos = listaIds(ja?.feitos);
  let pulados = listaIds(ja?.pulados);
  if (acao === "feito") {
    feitos = [...new Set([...feitos, passoId])];
    pulados = pulados.filter((p) => p !== passoId);
  } else if (acao === "desfeito") feitos = feitos.filter((p) => p !== passoId);
  else if (acao === "pular") {
    pulados = [...new Set([...pulados, passoId])];
    feitos = feitos.filter((p) => p !== passoId);
  } else pulados = pulados.filter((p) => p !== passoId);
  const ids = r.passos.map((p) => p.id);
  const fechada = estadoDia(ids, feitos, pulados) === 2;
  const dados = { feitos: JSON.stringify(feitos), pulados: JSON.stringify(pulados), fechadaEm: fechada ? (ja?.fechadaEm ?? new Date()) : null };
  await db.rotinaDia.upsert({ where: { rotinaId_dia: { rotinaId, dia } }, update: dados, create: { rotinaId, dia, ...dados } });
  atualizar();
  const msg = acao === "feito" ? (fechada ? `${r.nome} feita.` : "Passo feito.") : acao === "pular" ? "Fica para outro dia. Não conta como falta." : acao === "voltar" ? "Passo de volta." : "Passo desmarcado.";
  return { ok: true, mensagem: msg, fechada };
}

/** Salva a rotina (manhã ou noite): nome, janela, dias e passos na ordem. */
export async function salvarRotina(tipo: string, d: unknown): Promise<Retorno> {
  await exigirUsuario();
  if (!ehTipoRotina(tipo)) return { ok: false, mensagem: "Rotina inválida." };
  const p = ESQUEMA_ROTINA.safeParse(d);
  if (!p.success) return { ok: false, mensagem: p.error.issues[0]?.message ?? "Confira a rotina." };
  const v = p.data;
  try {
    await garantirRotinas();
    const r = await db.rotina.findUnique({ where: { tipo }, include: { passos: true } });
    if (!r) return { ok: false, mensagem: "Rotina não encontrada." };
    await db.rotina.update({ where: { id: r.id }, data: { nome: v.nome, inicio: v.inicio, fim: v.fim, dias: [...new Set(v.dias.split(""))].sort().join("") } });
    const manter = new Set<string>();
    for (const [i, s] of v.passos.entries()) {
      const ja = s.id ? r.passos.find((x) => x.id === s.id) : null;
      if (ja) {
        manter.add(ja.id);
        await db.passoRotina.update({ where: { id: ja.id }, data: { titulo: s.titulo, minutos: s.minutos ?? null, ordem: i } });
      } else {
        const novo = await db.passoRotina.create({ data: { rotinaId: r.id, titulo: s.titulo, minutos: s.minutos ?? null, ordem: i } });
        manter.add(novo.id);
      }
    }
    await db.passoRotina.deleteMany({ where: { rotinaId: r.id, id: { notIn: [...manter] } } });
    atualizar();
    return { ok: true, mensagem: `Rotina da ${v.nome.toLowerCase()} salva.` };
  } catch (e) {
    console.error("[rotinas]", e);
    return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
  }
}
