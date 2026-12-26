"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { Resultado } from "@/components/cliente";
import { enderecoPublico } from "@/lib/config";
import { anotarIdeia, anotarPost, apagarMidia, apagarPost, atualizarIdeia, atualizarPost, criarIdeia, criarPost, ErroConteudo, ESQUEMA_IDEIA, ESQUEMA_POST, marcarPasso, pedirAjuste, registrarNumeros } from "@/lib/conteudo";
import { CAMPOS_NUMERO, type NumerosPost } from "@/lib/conteudo-tipos";
import { isoDia, lerReais } from "@/lib/datas";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

const t = (f: FormData, k: string, max = 6000) => String(f.get(k) ?? "").trim().slice(0, max);
const ou = (s: string) => s || null;

function atualizar(id?: string) {
  for (const c of ["/", "/conteudo", "/conteudo/ideias", "/conteudo/desempenho", ...(id ? [`/conteudo/posts/${id}`] : [])]) revalidatePath(c);
}
function falha(e: unknown): Resultado {
  if (e instanceof ErroConteudo) return { ok: false, mensagem: e.message };
  if (e instanceof z.ZodError) return { ok: false, mensagem: e.issues[0]?.message ?? "Confira os campos." };
  throw e;
}

const postDoForm = (f: FormData) => ({
  titulo: t(f, "titulo", 160),
  marca: t(f, "marca", 40),
  rede: t(f, "rede"),
  conta: ou(t(f, "conta", 80)),
  formato: t(f, "formato") || undefined,
  legenda: ou(t(f, "legenda")),
  observacoes: ou(t(f, "observacoes", 20_000)),
  tema: ou(t(f, "tema", 120)),
  dia: ou(t(f, "dia", 10)),
  hora: ou(t(f, "hora", 5)),
  responsavel: ou(t(f, "responsavel", 60)),
  ideiaId: ou(t(f, "ideiaId", 40)),
});

export async function novoPost(_: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  try {
    const { post } = await criarPost(ESQUEMA_POST.parse({ ...postDoForm(f), status: t(f, "status") || undefined }), eu.nome, true);
    atualizar(post.id);
    return { ok: true, ir: `/conteudo/posts/${post.id}` };
  } catch (e) {
    return falha(e);
  }
}

export async function editarPost(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  try {
    const r = await atualizarPost(id, ESQUEMA_POST.partial().parse(postDoForm(f)), eu.nome, true);
    atualizar(id);
    return { ok: true, mensagem: r.mudou.length ? "Salvo." : "Nada mudou." };
  } catch (e) {
    return falha(e);
  }
}

export async function mudarEtapa(id: string, status: string) {
  const eu = await exigirUsuario();
  await atualizarPost(id, { status: ESQUEMA_POST.shape.status.parse(status) }, eu.nome, true);
  atualizar(id);
}

/** Aprova um post que já está agendado, sem tirar ele da agenda. */
export async function aprovarAgendado(id: string) {
  const eu = await exigirUsuario();
  const n = await db.post.updateMany({ where: { id, status: "AGENDADO", aprovadoEm: null }, data: { aprovadoEm: new Date(), aprovadoPor: eu.nome } });
  if (n.count) await db.conteudoEvento.create({ data: { postId: id, quem: eu.nome, tipo: "MUDOU", texto: "Aprovou o post agendado." } });
  atualizar(id);
}

export async function confirmarPostado(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  try {
    await atualizarPost(id, ESQUEMA_POST.partial().parse({ status: "POSTADO", link: ou(t(f, "link", 500)) ?? undefined }), eu.nome, true);
    atualizar(id);
    return { ok: true, mensagem: "Marcado como postado." };
  } catch (e) {
    return falha(e);
  }
}

export async function ajustarPost(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  const texto = t(f, "texto", 3000);
  if (!texto) return { ok: false, mensagem: "Diga o que precisa mudar." };
  try {
    const dono = await pedirAjuste(id, texto, eu.nome, `${await enderecoPublico()}/conteudo/posts/${id}`);
    atualizar(id);
    revalidatePath("/demandas");
    return { ok: true, mensagem: `Pedido enviado: virou demanda de ${dono}.` };
  } catch (e) {
    return falha(e);
  }
}

export async function alternarPasso(id: string, passoId: string, feito: boolean) {
  const eu = await exigirUsuario();
  await marcarPasso(id, passoId, feito, eu.nome);
  atualizar(id);
}

export async function anotarNoPost(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  const texto = t(f, "texto", 4000);
  if (!texto) return { ok: false, mensagem: "Escreva a anotação." };
  await anotarPost(id, texto, eu.nome);
  atualizar(id);
  return { ok: true, mensagem: "Anotado." };
}

export async function removerPost(id: string) {
  await exigirUsuario();
  await apagarPost(id);
  atualizar();
  redirect("/conteudo");
}

export async function removerMidia(id: string, postId: string) {
  const eu = await exigirUsuario();
  await apagarMidia(id, eu.nome);
  atualizar(postId);
}

export async function moverMidia(id: string, postId: string, passo: -1 | 1) {
  await exigirUsuario();
  const lista = await db.midia.findMany({ where: { postId, capa: false }, orderBy: { ordem: "asc" }, select: { id: true } });
  const i = lista.findIndex((m) => m.id === id);
  const j = i + (passo === 1 ? 1 : -1);
  if (i < 0 || j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  await db.$transaction(lista.map((m, ordem) => db.midia.update({ where: { id: m.id }, data: { ordem } })));
  atualizar(postId);
}

export async function salvarNumeros(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  const n: NumerosPost & { dia?: string } = { dia: t(f, "dia", 10) || isoDia() };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n.dia!)) return { ok: false, mensagem: "Escolha o dia." };
  for (const c of CAMPOS_NUMERO) {
    const bruto = t(f, c.id, 20).replace(/[.\s]/g, "");
    if (!bruto) continue;
    if (!/^\d{1,10}$/.test(bruto)) return { ok: false, mensagem: `"${c.nome}" precisa ser um número inteiro.` };
    n[c.id] = Number(bruto);
  }
  const inv = t(f, "investido", 20);
  if (inv) {
    const v = lerReais(inv);
    if (v === null) return { ok: false, mensagem: "O valor investido não é um valor em reais." };
    n.investido = v;
  }
  try {
    await registrarNumeros(id, n, eu.nome);
    atualizar(id);
    return { ok: true, mensagem: "Números salvos." };
  } catch (e) {
    return falha(e);
  }
}

// ------------------------------------------------------------ ideias

const ideiaDoForm = (f: FormData) => ({ titulo: t(f, "titulo", 200), descricao: ou(t(f, "descricao", 8000)), marca: ou(t(f, "marca", 40)), rede: ou(t(f, "rede")), formato: ou(t(f, "formato")), tema: ou(t(f, "tema", 120)), fonteRef: ou(t(f, "fonteRef", 500)), responsavel: ou(t(f, "responsavel", 60)) });

export async function novaIdeia(_: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  try {
    const r = await criarIdeia(ESQUEMA_IDEIA.parse(ideiaDoForm(f)), eu.nome);
    atualizar();
    return r.nova ? { ok: true, mensagem: "Ideia guardada." } : { ok: false, mensagem: "Essa ideia já está no banco." };
  } catch (e) {
    return falha(e);
  }
}

/** Uma ideia por linha. */
export async function variasIdeias(_: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  const linhas = t(f, "linhas", 20_000).split("\n").map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim()).filter(Boolean).slice(0, 100);
  if (!linhas.length) return { ok: false, mensagem: "Escreva uma ideia por linha." };
  let n = 0;
  for (const titulo of linhas) if ((await criarIdeia(ESQUEMA_IDEIA.parse({ titulo: titulo.slice(0, 200), marca: ou(t(f, "marca", 40)) }), eu.nome)).nova) n++;
  atualizar();
  return { ok: true, mensagem: `${n} ${n === 1 ? "ideia guardada" : "ideias guardadas"}${n < linhas.length ? `; ${linhas.length - n} já estavam no banco` : ""}.` };
}

export async function editarIdeia(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  try {
    await atualizarIdeia(id, ESQUEMA_IDEIA.partial().parse(ideiaDoForm(f)), eu.nome);
    const nota = t(f, "nota", 4000);
    if (nota) await anotarIdeia(id, nota, eu.nome);
    atualizar();
    return { ok: true, mensagem: "Salvo." };
  } catch (e) {
    return falha(e);
  }
}

export async function moverIdeia(id: string, status: string) {
  const eu = await exigirUsuario();
  await atualizarIdeia(id, { status: ESQUEMA_IDEIA.shape.status.parse(status) }, eu.nome);
  atualizar();
}

export async function removerIdeia(id: string) {
  await exigirUsuario();
  await db.ideia.delete({ where: { id } }).catch(() => null);
  atualizar();
}
