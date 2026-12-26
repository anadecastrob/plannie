"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { salvarStudio } from "@/lib/config";
import { competenciaDe, hoje, lerDia, lerReais, somarMeses } from "@/lib/datas";
import { db } from "@/lib/db";
import { gerarContasDoMes, impostoDoMes } from "@/lib/financas";
import { CATEGORIAS_DESPESA, FORMAS_PAGAR } from "@/lib/rotulos";
import { exigirUsuario } from "@/lib/sessao";
import { normalizarNumero } from "@/lib/telefone";

const t = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const ou = (s: string) => s || null;
const falha = (mensagem: string): Resultado => ({ ok: false, mensagem });
const CATS = CATEGORIAS_DESPESA.map((c) => c.id) as string[];
const FORMAS = FORMAS_PAGAR.map((c) => c.id) as string[];
const cat = (v: string) => (CATS.includes(v) ? v : "OUTRO");
const forma = (v: string) => (FORMAS.includes(v) ? v : null);

function atualizar(...extras: string[]) {
  for (const c of ["/", "/financeiro", "/financeiro/pagar", "/financeiro/freelas", ...extras]) revalidatePath(c);
}

// ------------------------------------------------------------ contas do mês

function dadosDespesa(f: FormData) {
  const descricao = t(f, "descricao", 120);
  const valor = lerReais(f.get("valor"));
  const vencimento = lerDia(f.get("vencimento"));
  const erro = !descricao ? "Diga o que é a conta." : !valor || valor < 1 ? "Diga o valor." : !vencimento ? "Escolha o vencimento." : null;
  return {
    erro,
    dados: {
      descricao,
      categoria: cat(t(f, "categoria")),
      fornecedor: ou(t(f, "fornecedor", 120)),
      valor: valor ?? 0,
      vencimento: vencimento ?? hoje(),
      freelaId: ou(t(f, "freelaId")),
      projetoId: ou(t(f, "projetoId")),
      observacoes: ou(t(f, "observacoes", 1000)),
    },
  };
}

export async function novaDespesa(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosDespesa(f);
  if (erro) return falha(erro);
  const paga = f.get("jaPaga") === "on";
  await db.despesa.create({ data: { ...dados, ...(paga ? { status: "PAGA", pagaEm: lerDia(f.get("pagaEm")) ?? hoje(), forma: forma(t(f, "forma")) ?? "pix" } : {}) } });
  atualizar(dados.projetoId ? `/projetos/${dados.projetoId}` : "/financeiro");
  return { ok: true, mensagem: paga ? "Pagamento registrado." : "Conta criada." };
}

export async function editarDespesa(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosDespesa(f);
  if (erro) return falha(erro);
  const antes = await db.despesa.findUnique({ where: { id }, select: { valor: true, impostoDe: true } });
  if (!antes) return falha("Conta não encontrada.");
  await db.despesa.update({ where: { id }, data: { ...dados, ajustada: !!antes.impostoDe && antes.valor !== dados.valor ? true : undefined } });
  atualizar(dados.projetoId ? `/projetos/${dados.projetoId}` : "/financeiro");
  return { ok: true, mensagem: "Salvo." };
}

export async function pagarDespesa(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const valor = lerReais(f.get("valor"));
  const antes = await db.despesa.findUnique({ where: { id }, select: { valor: true, impostoDe: true, projetoId: true } });
  if (!antes) return falha("Conta não encontrada.");
  const r = await db.despesa.updateMany({
    where: { id, status: "PENDENTE" },
    data: { status: "PAGA", pagaEm: lerDia(f.get("pagaEm")) ?? hoje(), forma: forma(t(f, "forma")) ?? "pix", ...(valor && valor !== antes.valor ? { valor, ajustada: true } : {}) },
  });
  if (!r.count) return falha("Essa conta não está pendente.");
  atualizar(antes.projetoId ? `/projetos/${antes.projetoId}` : "/financeiro");
  return { ok: true, mensagem: "Pagamento registrado." };
}

export async function desfazerDespesa(id: string) {
  await exigirUsuario();
  const d = await db.despesa.update({ where: { id }, data: { status: "PENDENTE", pagaEm: null } });
  atualizar(d.projetoId ? `/projetos/${d.projetoId}` : "/financeiro");
}

/** Cancela (conta fixa ou imposto: some deste mês sem voltar) ou apaga (avulsa). */
export async function tirarDespesa(id: string) {
  await exigirUsuario();
  const d = await db.despesa.findUnique({ where: { id } });
  if (!d) return;
  if (d.despesaFixaId || d.impostoDe) await db.despesa.update({ where: { id }, data: { status: "CANCELADA", ajustada: true } });
  else await db.despesa.delete({ where: { id } });
  atualizar(d.projetoId ? `/projetos/${d.projetoId}` : "/financeiro");
}

// ------------------------------------------------------------ contas fixas

function dadosFixa(f: FormData) {
  const descricao = t(f, "descricao", 120);
  const valor = lerReais(f.get("valor"));
  const diaVencimento = Math.round(Number(t(f, "diaVencimento")));
  const frequencia = t(f, "frequencia") === "ANUAL" ? "ANUAL" : "MENSAL";
  const mesVencimento = frequencia === "ANUAL" ? Math.round(Number(t(f, "mesVencimento"))) : null;
  const erro = !descricao
    ? "Diga o que é a conta."
    : !valor || valor < 1
      ? "Diga o valor."
      : !(diaVencimento >= 1 && diaVencimento <= 31)
        ? "Dia de vencimento entre 1 e 31."
        : mesVencimento !== null && !(mesVencimento >= 1 && mesVencimento <= 12)
          ? "Escolha o mês do vencimento."
          : null;
  return {
    erro,
    dados: {
      descricao,
      categoria: cat(t(f, "categoria")),
      fornecedor: ou(t(f, "fornecedor", 120)),
      valor: valor ?? 0,
      frequencia,
      diaVencimento,
      mesVencimento,
      automatica: f.get("automatica") === "on",
      forma: forma(t(f, "forma")),
      freelaId: ou(t(f, "freelaId")),
      projetoId: ou(t(f, "projetoId")),
      fim: lerDia(f.get("fim")),
      observacoes: ou(t(f, "observacoes", 1000)),
    },
  };
}

export async function novaFixa(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosFixa(f);
  if (erro) return falha(erro);
  await db.despesaFixa.create({ data: { ...dados, inicio: lerDia(f.get("inicio")) ?? hoje() } });
  await gerarContasDoMes(undefined, true);
  atualizar();
  return { ok: true, mensagem: dados.frequencia === "ANUAL" ? "Conta anual criada." : "Conta fixa criada. A deste mês já entrou." };
}

export async function editarFixa(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosFixa(f);
  if (erro) return falha(erro);
  await db.despesaFixa.update({ where: { id }, data: dados });
  atualizar();
  return { ok: true, mensagem: "Salvo. Vale a partir da próxima conta." };
}

export async function mudarFixa(id: string, status: string) {
  await exigirUsuario();
  const s = ["ATIVA", "PAUSADA", "ENCERRADA"].includes(status) ? status : "ATIVA";
  await db.despesaFixa.update({ where: { id }, data: { status: s, ...(s === "ENCERRADA" ? { fim: hoje() } : {}) } });
  if (s === "ATIVA") await gerarContasDoMes(undefined, true);
  atualizar();
}

export async function apagarFixa(id: string) {
  await exigirUsuario();
  await db.despesa.deleteMany({ where: { despesaFixaId: id, status: "PENDENTE" } });
  await db.despesaFixa.delete({ where: { id } });
  atualizar();
}

// ------------------------------------------------------------ freelas

function dadosFreela(f: FormData) {
  const nome = t(f, "nome", 120);
  const zap = t(f, "whatsapp", 30);
  const whatsapp = zap ? normalizarNumero(zap) : null;
  return {
    erro: nome.length < 2 ? "Diga o nome." : zap && !whatsapp ? "WhatsApp inválido. Use DDD + número." : null,
    dados: { nome, funcao: ou(t(f, "funcao", 80)), whatsapp, email: ou(t(f, "email", 160)), pix: ou(t(f, "pix", 140)), documento: ou(t(f, "documento", 30)), observacoes: ou(t(f, "observacoes", 2000)) },
  };
}

export async function novoFreela(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosFreela(f);
  if (erro) return falha(erro);
  await db.freela.create({ data: dados });
  atualizar();
  return { ok: true, mensagem: "Freela cadastrado." };
}

export async function editarFreela(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosFreela(f);
  if (erro) return falha(erro);
  await db.freela.update({ where: { id }, data: { ...dados, ativo: f.get("ativo") !== "off" } });
  atualizar();
  return { ok: true, mensagem: "Salvo." };
}

export async function apagarFreela(id: string) {
  await exigirUsuario();
  await db.freela.delete({ where: { id } });
  atualizar();
}

// ------------------------------------------------------------ imposto

export async function salvarImposto(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const pct = Number(t(f, "impostoPercentual", 10).replace(",", ".") || 0);
  const diaImposto = Math.round(Number(t(f, "impostoDia") || 20));
  if (!(pct >= 0 && pct <= 50)) return falha("Percentual entre 0 e 50.");
  if (!(diaImposto >= 1 && diaImposto <= 31)) return falha("Dia entre 1 e 31.");
  await salvarStudio({ impostoNome: t(f, "impostoNome", 40) || "DAS", impostoPercentual: Math.round(pct * 100) / 100, impostoDia: diaImposto });
  await impostoDoMes(somarMeses(competenciaDe(), -1));
  atualizar("/studio");
  return { ok: true, mensagem: pct ? "Salvo. O imposto do mês passado já entrou nas contas." : "Salvo. Sem estimativa de imposto." };
}
