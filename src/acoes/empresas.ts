"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { FRENTES, slugArea, type Area } from "@/lib/central-tipos";
import { lerReais } from "@/lib/datas";
import { db } from "@/lib/db";
import { ErroDona, exigirDonaAcao } from "@/lib/dona";
import { pausaDoProjeto } from "@/lib/recursos";
import { chaveNome, criarLancamentoArea, ESQUEMA_LANCAMENTO_AREA, ESQUEMA_PROJETO_AREA, frentesTodas } from "@/lib/empresas";
import { exigirUsuario } from "@/lib/sessao";

/** Ações das abas de empresa: projetos (qualquer conta do painel) e fluxo de caixa (só a dona). */

const atualizar = (area?: string) => {
  revalidatePath("/", "layout");
  if (area) revalidatePath(`/area/${slugArea(area as Area)}`);
};

const falha = (e: unknown): Resultado => {
  if (e instanceof ErroDona) return { ok: false, mensagem: e.message };
  console.error("[empresas]", e);
  return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
};

// ------------------------------------------------------------- projetos

export async function criarProjetoArea(_: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  const r = ESQUEMA_PROJETO_AREA.safeParse({ area: f.get("area"), nome: String(f.get("nome") ?? ""), descricao: String(f.get("descricao") ?? "") || null });
  if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira os campos." };
  const { area, nome, descricao } = r.data;
  // Igual sem maiúscula, acento nem espaços conta como o mesmo projeto (fixo ou criado).
  const k = chaveNome(nome);
  if (pausaDoProjeto(nome)) return { ok: false, mensagem: "Esse projeto está pausado. Para voltar com ele, use Ajustes › Pausados." };
  if (FRENTES[area].some((x) => chaveNome(x) === k)) return { ok: false, mensagem: "Esse projeto já existe aqui." };
  try {
    const daArea = await db.projetoArea.findMany({ where: { area }, orderBy: { criadoEm: "asc" } });
    const iguais = daArea.filter((p) => chaveNome(p.nome) === k);
    if (iguais.some((p) => p.ativo)) return { ok: false, mensagem: "Esse projeto já existe aqui." };
    if (iguais.length) {
      // Estava arquivado: volta com o nome de antes, para as tarefas antigas continuarem ligadas.
      await db.projetoArea.update({ where: { id: iguais[0].id }, data: { ativo: true, descricao: descricao || iguais[0].descricao } });
      atualizar(area);
      return { ok: true, mensagem: `Projeto ${iguais[0].nome} voltou.` };
    }
    await db.projetoArea.create({ data: { area, nome, descricao: descricao || null, criadoPor: eu.nome } });
  } catch (e) {
    return falha(e);
  }
  atualizar(area);
  return { ok: true, mensagem: `Projeto ${nome} criado.` };
}

/** Arquiva um projeto criado (os fixos não saem). As tarefas continuam com o nome do projeto. */
export async function arquivarProjetoArea(id: string) {
  await exigirUsuario();
  const p = await db.projetoArea.findUnique({ where: { id }, select: { area: true } });
  if (!p) return;
  await db.projetoArea.update({ where: { id }, data: { ativo: false } });
  atualizar(p.area);
}

// --------------------------------------------------------- fluxo de caixa

export async function lancarCaixa(_: Resultado, f: FormData): Promise<Resultado> {
  try {
    const eu = await exigirDonaAcao();
    const r = ESQUEMA_LANCAMENTO_AREA.safeParse({
      area: f.get("area"),
      frente: String(f.get("frente") ?? "") || null,
      tipo: f.get("tipo"),
      descricao: String(f.get("descricao") ?? ""),
      valor: lerReais(f.get("valor")) ?? 0,
      dia: String(f.get("dia") ?? ""),
      realizado: f.get("realizado") === "on",
    });
    if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira os campos." };
    if (r.data.frente) {
      const ok = (await frentesTodas())[r.data.area].find((x) => chaveNome(x) === chaveNome(r.data.frente!));
      if (!ok) return { ok: false, mensagem: "Esse projeto não existe nesta empresa." };
      r.data.frente = ok;
    }
    await criarLancamentoArea(r.data, eu.nome);
    atualizar(r.data.area);
    return { ok: true, mensagem: "Lançado." };
  } catch (e) {
    return falha(e);
  }
}

/** Quem não é a dona recebe a mensagem, sem erro 500 e sem mudar nada. */
export async function marcarRealizadoCaixa(id: string, realizado: boolean): Promise<Resultado> {
  try {
    await exigirDonaAcao();
    const l = await db.lancamentoArea.findUnique({ where: { id }, select: { area: true } });
    if (!l) return { ok: false, mensagem: "Lançamento não encontrado." };
    await db.lancamentoArea.update({ where: { id }, data: { realizado: realizado === true } });
    atualizar(l.area);
    return { ok: true, mensagem: realizado ? "Marcado." : "Voltou para previsto." };
  } catch (e) {
    return falha(e);
  }
}

export async function apagarLancamentoCaixa(id: string): Promise<Resultado> {
  try {
    await exigirDonaAcao();
    const l = await db.lancamentoArea.findUnique({ where: { id }, select: { area: true } });
    if (!l) return { ok: false, mensagem: "Lançamento não encontrado." };
    await db.lancamentoArea.delete({ where: { id } });
    atualizar(l.area);
    return { ok: true, mensagem: "Apagado." };
  } catch (e) {
    return falha(e);
  }
}
