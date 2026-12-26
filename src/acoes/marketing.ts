"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Resultado } from "@/components/cliente";
import { lerDia } from "@/lib/datas";
import { db } from "@/lib/db";
import { coletarCanal, registrarMetricas } from "@/lib/marketing";
import { MARCAS, TIPOS_CANAL, tipoCanal } from "@/lib/marketing-tipos";
import { exigirUsuario } from "@/lib/sessao";

const t = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const ou = (s: string) => s || null;

function atualizar(id?: string | null, clienteId?: string | null) {
  for (const c of ["/marketing", ...(id ? [`/marketing/${id}`] : []), ...(clienteId ? [`/clientes/${clienteId}`] : [])]) revalidatePath(c);
}

function dadosCanal(f: FormData) {
  const tipo = TIPOS_CANAL.some((x) => x.id === t(f, "tipo")) ? t(f, "tipo") : "OUTRO";
  let marca = MARCAS.some((m) => m.id === t(f, "marca")) ? t(f, "marca") : "STUDIO";
  const clienteId = marca === "CLIENTE" ? ou(t(f, "clienteId")) : null;
  if (marca === "CLIENTE" && !clienteId) marca = "";
  let endereco = t(f, "endereco", 300);
  if (endereco && !/^https?:\/\//i.test(endereco)) endereco = `https://${endereco}`;
  const nome = t(f, "nome", 120) || endereco.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  const erro = !marca ? "Escolha o cliente." : !nome ? "Dê um nome (o @ ou o endereço)." : tipo === "SITE" && !endereco ? "Diga o endereço do site." : null;
  return { erro, dados: { tipo, marca: marca || "CLIENTE", clienteId, nome, endereco: ou(endereco), externoId: ou(t(f, `externoId_${tipo}`, 200)), observacoes: ou(t(f, "observacoes", 1000)) } };
}

export async function novoCanal(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosCanal(f);
  if (erro) return { ok: false, mensagem: erro };
  const c = await db.canal.create({ data: dados });
  // Primeira coleta já, se o tipo busca sozinho (em segundo plano: o PageSpeed demora).
  if (tipoCanal(c.tipo).coleta) void coletarCanal(c.id);
  atualizar(null, c.clienteId);
  return { ok: true, mensagem: tipoCanal(c.tipo).coleta ? "Canal criado. Os números chegam em até um minuto." : "Canal criado. Registre os primeiros números." };
}

export async function editarCanal(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const { erro, dados } = dadosCanal(f);
  if (erro) return { ok: false, mensagem: erro };
  const c = await db.canal.update({ where: { id }, data: { ...dados, ativo: f.get("ativo") !== "off" } });
  atualizar(id, c.clienteId);
  return { ok: true, mensagem: "Salvo." };
}

export async function apagarCanal(id: string) {
  await exigirUsuario();
  const c = await db.canal.delete({ where: { id } }).catch(() => null);
  atualizar(null, c?.clienteId);
  redirect("/marketing");
}

/** Números digitados na tela (Instagram, TikTok, perfil no Google...). */
export async function registrarNumeros(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const c = await db.canal.findUnique({ where: { id }, select: { tipo: true, clienteId: true } });
  if (!c) return { ok: false, mensagem: "Canal não encontrado." };
  const valores: Record<string, number | null> = {};
  for (const m of tipoCanal(c.tipo).metricas) {
    const bruto = t(f, `m_${m.id}`, 30).replace(/\./g, "").replace(",", ".").replace(/%$/, "");
    if (!bruto) continue;
    const n = Number(bruto);
    if (!Number.isFinite(n) || n < 0) return { ok: false, mensagem: `"${m.nome}" precisa ser um número.` };
    valores[m.id] = m.formato === "pct" ? n / 100 : n;
  }
  if (!Object.keys(valores).length) return { ok: false, mensagem: "Preencha pelo menos um número." };
  const n = await registrarMetricas(id, valores, "manual", lerDia(f.get("dia")) ?? undefined);
  atualizar(id, c.clienteId);
  return { ok: true, mensagem: `${n} ${n === 1 ? "número registrado" : "números registrados"}.` };
}

export async function coletarAgora(id: string, _: Resultado): Promise<Resultado> {
  await exigirUsuario();
  const r = await coletarCanal(id);
  const c = await db.canal.findUnique({ where: { id }, select: { clienteId: true } });
  atualizar(id, c?.clienteId);
  return r;
}

/** Atalho: acompanhar o site de um projeto (nota do Google). */
export async function acompanharSite(projetoId: string) {
  await exigirUsuario();
  const p = await db.projeto.findUnique({ where: { id: projetoId }, select: { nome: true, url: true, clienteId: true } });
  if (!p?.url) return;
  const ja = await db.canal.findFirst({ where: { tipo: "SITE", endereco: p.url, clienteId: p.clienteId } });
  if (!ja) {
    const c = await db.canal.create({ data: { tipo: "SITE", marca: "CLIENTE", clienteId: p.clienteId, nome: p.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), endereco: p.url, observacoes: `Site do projeto ${p.nome}.` } });
    void coletarCanal(c.id);
  }
  atualizar(null, p.clienteId);
}
