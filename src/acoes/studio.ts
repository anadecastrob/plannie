"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Resultado } from "@/components/cliente";
import { criarCobranca } from "@/lib/checkout";
import { salvarStudio } from "@/lib/config";
import { enviarEmail } from "@/lib/email";
import { normalizarDados } from "@/lib/contrato/modelo";
import { hoje, isoDia, lerDia, lerReais } from "@/lib/datas";
import { db } from "@/lib/db";
import { checarProjeto } from "@/lib/monitor";
import { exigirUsuario } from "@/lib/sessao";
import { clienteDoNegocio, gerarFaturasDoMes, linksDasFaturas } from "@/lib/studio";
import { normalizarNumero } from "@/lib/telefone";

const t = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const ou = (s: string) => s || null;
const falha = (mensagem: string): Resultado => ({ ok: false, mensagem });
const de = <T extends string>(v: string, lista: readonly T[], padrao: T): T => (lista.includes(v as T) ? (v as T) : padrao);

const STATUS_CLIENTE = ["ATIVO", "PAUSADO", "CANCELADO"] as const;
const TIPOS_PROJETO = ["SITE", "AUTOMACAO", "SISTEMA", "OUTRO"] as const;
const STATUS_PROJETO = ["ORCAMENTO", "EM_ANDAMENTO", "ENTREGUE", "PAUSADO", "ENCERRADO"] as const;
const STATUS_MENSALIDADE = ["ATIVA", "PAUSADA", "ENCERRADA"] as const;
const TIPOS_FATURA = ["MENSALIDADE", "IMPLANTACAO", "AVULSA"] as const;
const FORMAS = ["pix", "cartao", "boleto", "dinheiro", "transferencia", "link"] as const;

function atualizar(...caminhos: string[]) {
  for (const c of ["/", "/clientes", "/projetos", "/financeiro", "/financeiro/receber", ...caminhos]) revalidatePath(c);
}

// ------------------------------------------------------------ clientes

function dadosCliente(f: FormData) {
  const nome = t(f, "nome", 120);
  const zap = t(f, "whatsapp", 30);
  const whatsapp = zap ? normalizarNumero(zap) : null;
  return {
    erro: nome.length < 2 ? "Diga o nome do cliente." : zap && !whatsapp ? "WhatsApp inválido. Use DDD + número." : null,
    dados: {
      nome,
      empresa: ou(t(f, "empresa", 120)),
      whatsapp,
      email: ou(t(f, "email", 160)),
      documento: ou(t(f, "documento", 30)),
      endereco: ou(t(f, "endereco", 300)),
      cidade: ou(t(f, "cidade", 120)),
      observacoes: ou(t(f, "observacoes", 4000)),
    },
  };
}

export async function novoCliente(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosCliente(f);
  if (erro) return falha(erro);
  const c = await db.cliente.create({ data: dados, select: { id: true } });
  atualizar();
  return { ok: true, ir: `/clientes/${c.id}` };
}

export async function editarCliente(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosCliente(f);
  if (erro) return falha(erro);
  await db.cliente.update({ where: { id }, data: { ...dados, status: de(t(f, "status"), STATUS_CLIENTE, "ATIVO") } });
  atualizar(`/clientes/${id}`);
  return { ok: true, mensagem: "Salvo." };
}

export async function apagarCliente(id: string) {
  await exigirUsuario();
  await db.cliente.delete({ where: { id } });
  atualizar();
  redirect("/clientes");
}

export async function anotarCliente(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const texto = t(f, "texto", 4000);
  if (!texto) return falha("Escreva a nota.");
  await db.notaCliente.create({ data: { clienteId: id, texto } });
  revalidatePath(`/clientes/${id}`);
  return { ok: true };
}

/** Botão "Virar cliente" na página do negócio. */
export async function virarCliente(negocioId: string) {
  await exigirUsuario();
  const c = await clienteDoNegocio(negocioId);
  if (!c) return;
  atualizar(`/negocios/${negocioId}`);
  redirect(`/clientes/${c.id}`);
}

// ------------------------------------------------------------ projetos

function dadosProjeto(f: FormData) {
  const nome = t(f, "nome", 120);
  let url = t(f, "url", 500);
  if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
  const urlOk = !url || /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(url);
  return {
    erro: nome.length < 2 ? "Dê um nome ao projeto." : !urlOk ? "Endereço inválido." : null,
    dados: {
      nome,
      tipo: de(t(f, "tipo"), TIPOS_PROJETO, "SITE"),
      status: de(t(f, "status"), STATUS_PROJETO, "EM_ANDAMENTO"),
      url: ou(url),
      plataforma: ou(t(f, "plataforma", 80)),
      dominio: ou(t(f, "dominio", 253).replace(/^https?:\/\//i, "").replace(/\/.*$/, "")),
      dominioVenceEm: lerDia(f.get("dominioVenceEm")),
      prazo: lerDia(f.get("prazo")),
      entregueEm: lerDia(f.get("entregueEm")),
      valorImplantacao: lerReais(f.get("valorImplantacao")) ?? 0,
      observacoes: ou(t(f, "observacoes", 4000)),
      monitorar: f.get("monitorar") === "on" && !!url,
    },
  };
}

export async function novoProjeto(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const clienteId = t(f, "clienteId");
  if (!clienteId || !(await db.cliente.findUnique({ where: { id: clienteId }, select: { id: true } }))) return falha("Escolha o cliente.");
  const { erro, dados } = dadosProjeto(f);
  if (erro) return falha(erro);
  const p = await db.projeto.create({ data: { ...dados, clienteId }, select: { id: true } });
  if (dados.monitorar) await checarProjeto(p.id).catch(() => null);
  atualizar(`/clientes/${clienteId}`);
  return { ok: true, ir: `/projetos/${p.id}` };
}

export async function editarProjeto(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosProjeto(f);
  if (erro) return falha(erro);
  const antes = await db.projeto.findUnique({ where: { id }, select: { url: true, clienteId: true } });
  await db.projeto.update({ where: { id }, data: { ...dados, ...(antes?.url !== dados.url ? { situacao: null, situacaoDesde: null, checadoEm: null } : {}) } });
  if (dados.monitorar && antes?.url !== dados.url) await checarProjeto(id).catch(() => null);
  atualizar(`/projetos/${id}`, `/clientes/${antes?.clienteId}`);
  return { ok: true, mensagem: "Salvo." };
}

export async function apagarProjeto(id: string) {
  await exigirUsuario();
  const p = await db.projeto.delete({ where: { id }, select: { clienteId: true } });
  atualizar(`/clientes/${p.clienteId}`);
  redirect(`/clientes/${p.clienteId}`);
}

export async function testarProjeto(id: string): Promise<Resultado> {
  await exigirUsuario();
  const r = await checarProjeto(id);
  revalidatePath(`/projetos/${id}`);
  revalidatePath("/projetos");
  if (!r) return falha("Esse projeto não tem endereço para testar.");
  return r.ok ? { ok: true, mensagem: `No ar · HTTP ${r.http} em ${r.ms} ms` } : falha(`Fora do ar: ${r.erro}`);
}

// ------------------------------------------------------------ mensalidades

export async function novaMensalidade(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const clienteId = t(f, "clienteId");
  const valor = lerReais(f.get("valor"));
  const diaVencimento = Math.round(Number(t(f, "diaVencimento")));
  if (!clienteId) return falha("Escolha o cliente.");
  if (!valor || valor < 100) return falha("Valor mínimo: R$ 1,00.");
  if (!(diaVencimento >= 1 && diaVencimento <= 31)) return falha("Dia de vencimento entre 1 e 31.");
  const projetoId = t(f, "projetoId");
  await db.mensalidade.create({
    data: { clienteId, projetoId: ou(projetoId), descricao: t(f, "descricao", 120) || "Mensalidade", valor, diaVencimento, inicio: lerDia(f.get("inicio")) ?? hoje(), fim: lerDia(f.get("fim")) },
  });
  await gerarFaturasDoMes(undefined, true);
  atualizar(`/clientes/${clienteId}`);
  return { ok: true, mensagem: "Mensalidade criada. A fatura deste mês já entrou." };
}

export async function mudarMensalidade(id: string, status: string) {
  await exigirUsuario();
  const m = await db.mensalidade.update({ where: { id }, data: { status: de(status, STATUS_MENSALIDADE, "ATIVA"), ...(status === "ENCERRADA" ? { fim: hoje() } : {}) } });
  if (status === "ATIVA") await gerarFaturasDoMes(undefined, true);
  atualizar(`/clientes/${m.clienteId}`);
}

export async function editarMensalidade(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const valor = lerReais(f.get("valor"));
  const diaVencimento = Math.round(Number(t(f, "diaVencimento")));
  if (!valor || valor < 100) return falha("Valor mínimo: R$ 1,00.");
  if (!(diaVencimento >= 1 && diaVencimento <= 31)) return falha("Dia de vencimento entre 1 e 31.");
  const m = await db.mensalidade.update({ where: { id }, data: { descricao: t(f, "descricao", 120) || "Mensalidade", valor, diaVencimento, fim: lerDia(f.get("fim")) } });
  atualizar(`/clientes/${m.clienteId}`);
  return { ok: true, mensagem: "Salvo. Vale a partir da próxima fatura." };
}

// ------------------------------------------------------------ faturas

export async function novaFatura(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const clienteId = t(f, "clienteId");
  const valor = lerReais(f.get("valor"));
  const descricao = t(f, "descricao", 120);
  const vencimento = lerDia(f.get("vencimento"));
  if (!clienteId) return falha("Escolha o cliente.");
  if (!descricao) return falha("Diga o que está sendo cobrado.");
  if (!valor || valor < 100) return falha("Valor mínimo: R$ 1,00.");
  if (!vencimento) return falha("Escolha o vencimento.");
  await db.fatura.create({ data: { clienteId, projetoId: ou(t(f, "projetoId")), tipo: de(t(f, "tipo"), TIPOS_FATURA, "AVULSA"), descricao, valor, vencimento, observacoes: ou(t(f, "observacoes", 1000)) } });
  atualizar(`/clientes/${clienteId}`);
  return { ok: true, mensagem: "Cobrança criada." };
}

export async function pagarFatura(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const data = lerDia(f.get("pagaEm")) ?? new Date();
  const r = await db.fatura.updateMany({ where: { id, status: "PENDENTE" }, data: { status: "PAGA", pagaEm: data, forma: de(t(f, "forma"), FORMAS, "pix") } });
  if (!r.count) return falha("Essa cobrança não está pendente.");
  const fat = await db.fatura.findUnique({ where: { id }, select: { clienteId: true } });
  atualizar(`/clientes/${fat?.clienteId}`);
  return { ok: true, mensagem: "Pagamento registrado." };
}

export async function desfazerPagamento(id: string) {
  await exigirUsuario();
  const fat = await db.fatura.update({ where: { id }, data: { status: "PENDENTE", pagaEm: null, forma: null } });
  atualizar(`/clientes/${fat.clienteId}`);
}

export async function cancelarFatura(id: string) {
  await exigirUsuario();
  const fat = await db.fatura.update({ where: { id }, data: { status: "CANCELADA" } });
  atualizar(`/clientes/${fat.clienteId}`);
}

/** Gera um link de pagamento (checkout ligado em Conexões) para a fatura. */
export async function linkDaFatura(id: string): Promise<Resultado> {
  await exigirUsuario();
  const fat = await db.fatura.findUnique({ where: { id }, include: { cliente: true } });
  if (!fat || fat.status !== "PENDENTE") return falha("Essa cobrança não está pendente.");
  if (fat.cobrancaId) {
    const antiga = await db.cobranca.findUnique({ where: { id: fat.cobrancaId } });
    if (antiga && ["ABERTA", "PENDENTE"].includes(antiga.status) && antiga.expiraEm > new Date()) return falha("Essa fatura já tem um link no ar.");
  }
  try {
    const c = await criarCobranca({ titulo: fat.descricao, valor: fat.valor, nomeCliente: fat.cliente.nome, email: fat.cliente.email, negocioId: null, descricao: null, validadeDias: 15 });
    await db.fatura.update({ where: { id }, data: { cobrancaId: c.id } });
    atualizar(`/clientes/${fat.clienteId}`, "/cobrancas");
    return { ok: true, mensagem: "Link criado.", dados: { link: c.link } };
  } catch (e) {
    return falha(e instanceof Error ? e.message : String(e));
  }
}

// ------------------------------------------------------------ studio e contratos

/** Assinatura dos e-mails do sistema. Com "testar", manda um e-mail de teste para quem está no painel. */
export async function salvarAssinatura(_: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  const html = String(f.get("assinaturaEmail") ?? "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<meta[^>]*>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .trim()
    .slice(0, 20_000);
  await salvarStudio({ assinaturaEmail: html });
  revalidatePath("/studio");
  if (f.get("acao") !== "testar") return { ok: true, mensagem: html ? "Assinatura salva." : "Assinatura removida." };
  try {
    await enviarEmail(eu.email, "Teste da assinatura", "<p>Oi! Este é um teste da assinatura dos e-mails do painel.</p>");
    return { ok: true, mensagem: `Salva e enviada para ${eu.email}. Confira na caixa de entrada.` };
  } catch (e) {
    return falha(e instanceof Error ? e.message : String(e));
  }
}

export async function salvarDadosStudio(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const webhook = t(f, "discordWebhook", 400);
  if (webhook && !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(webhook)) return falha("O webhook do Discord começa com https://discord.com/api/webhooks/");
  await salvarStudio({
    empresa: t(f, "empresa", 120),
    responsavel: t(f, "responsavel", 120),
    documento: t(f, "documento", 30),
    email: t(f, "email", 160),
    whatsapp: normalizarNumero(t(f, "whatsapp", 30)) ?? "",
    endereco: t(f, "endereco", 300),
    cidade: t(f, "cidade", 120),
    pix: t(f, "pix", 140),
    modeloCobranca: t(f, "modeloCobranca", 2000),
    linkAutomatico: f.get("linkAutomatico") === "on",
    ...(f.get("removerWebhook") === "on" ? { discordWebhook: "" } : webhook ? { discordWebhook: webhook } : {}),
  });
  revalidatePath("/studio");
  // Ligou o link automático: já cria os das faturas que estão para vencer.
  if (f.get("linkAutomatico") === "on") {
    const n = await linksDasFaturas().catch((e) => (console.error("[studio] links", e), 0));
    if (n) return { ok: true, mensagem: `Salvo. ${n} ${n === 1 ? "link de pagamento criado" : "links de pagamento criados"} para as faturas que vencem logo.` };
  }
  return { ok: true, mensagem: "Salvo." };
}

export async function salvarContrato(id: string | null, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  let dados;
  try {
    dados = normalizarDados(JSON.parse(String(f.get("json") ?? "{}")), isoDia());
  } catch {
    return falha("Não deu para ler o contrato.");
  }
  const clienteId = t(f, "clienteId") || null;
  if (clienteId && !(await db.cliente.findUnique({ where: { id: clienteId }, select: { id: true } }))) return falha("Cliente não encontrado.");
  const titulo = t(f, "titulo", 160) || `Contrato ${dados.contratante_nome || dados.tipo_projeto}`.trim();
  const json = JSON.stringify(dados).slice(0, 60_000);
  if (id) {
    await db.contrato.update({ where: { id }, data: { titulo, clienteId, dados: json } });
    revalidatePath(`/contratos/${id}`);
    revalidatePath("/contratos");
    if (clienteId) revalidatePath(`/clientes/${clienteId}`);
    return { ok: true, mensagem: "Salvo." };
  }
  const c = await db.contrato.create({ data: { titulo, clienteId, dados: json }, select: { id: true } });
  revalidatePath("/contratos");
  return { ok: true, ir: `/contratos/${c.id}` };
}

export async function apagarContrato(id: string) {
  await exigirUsuario();
  await db.contrato.delete({ where: { id } });
  revalidatePath("/contratos");
  redirect("/contratos");
}
