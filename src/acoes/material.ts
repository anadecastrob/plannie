"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { Resultado } from "@/components/cliente";
import { novaChave } from "@/lib/api";
import { gravarPermissoes } from "@/lib/permissoes";
import { fazerCopia } from "@/lib/copias";
import { ErroDona, exigirDonaAcao, idDaDona } from "@/lib/dona";
import { salvarGeral } from "@/lib/config";
import { conferirSenha, hashSenha } from "@/lib/cripto";
import { db } from "@/lib/db";
import { abrirSessao, exigirUsuario } from "@/lib/sessao";
import { importarGithub, salvarSkill, sincronizarPasta, slugSkill } from "@/lib/skills";

const t = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const falha = (e: unknown): Resultado => ({ ok: false, mensagem: e instanceof Error ? e.message : String(e) });

// ------------------------------------------------------------ skills

export async function salvarSkillPainel(slugAtual: string | null, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const conteudo = String(f.get("conteudo") ?? "");
  const nome = t(f, "nome");
  if (conteudo.trim().length < 20) return { ok: false, mensagem: "O SKILL.md está vazio." };
  const s = slugAtual ?? slugSkill(t(f, "slug") || nome);
  if (!s) return { ok: false, mensagem: "Dê um nome à skill." };
  if (!slugAtual && (await db.skill.findUnique({ where: { slug: s } }))) return { ok: false, mensagem: "Já existe uma skill com esse nome." };
  await salvarSkill({ slug: s, conteudo, origem: "painel", nome: nome || undefined, descricao: t(f, "descricao") || undefined, referencias: slugAtual ? JSON.parse((await db.skill.findUnique({ where: { slug: s } }))?.referencias ?? "[]") : [] });
  revalidatePath("/skills");
  return { ok: true, mensagem: "Skill salva.", ir: slugAtual ? undefined : `/skills/${s}` };
}

export async function alternarSkill(id: string, ativa: boolean) {
  await exigirUsuario();
  await db.skill.update({ where: { id }, data: { ativa } });
  revalidatePath("/skills");
}

export async function apagarSkill(id: string) {
  await exigirUsuario();
  await db.skill.delete({ where: { id } });
  revalidatePath("/skills");
  redirect("/skills");
}

export async function importarSkills(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  try {
    const r = await importarGithub(t(f, "repo"), t(f, "token") || undefined);
    revalidatePath("/skills");
    return { ok: true, mensagem: `${r.importadas.length} ${r.importadas.length === 1 ? "skill importada" : "skills importadas"}: ${r.importadas.join(", ")}.` };
  } catch (e) {
    return falha(e);
  }
}

export async function recarregarPasta(): Promise<Resultado> {
  await exigirUsuario();
  const n = await sincronizarPasta();
  revalidatePath("/skills");
  return { ok: true, mensagem: `${n} ${n === 1 ? "skill carregada" : "skills carregadas"} da pasta skills/.` };
}

// ------------------------------------------------------------ chaves de API

export async function criarChave(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const nome = t(f, "nome");
  if (!nome) return { ok: false, mensagem: "Dê um nome (ex.: Claude Code, n8n)." };
  const c = await novaChave(nome, gravarPermissoes(f.getAll("permissoes")));
  revalidatePath("/chaves");
  return { ok: true, dados: { chave: c.chave }, mensagem: "Chave criada. Copie agora: ela não aparece de novo." };
}

export async function mudarPermissoes(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  await db.chaveApi.update({ where: { id }, data: { permissoes: gravarPermissoes(f.getAll("permissoes")) } });
  revalidatePath("/chaves");
  return { ok: true, mensagem: "Permissões salvas. Valem na próxima chamada do agente." };
}

export async function revogarChave(id: string) {
  await exigirUsuario();
  await db.chaveApi.update({ where: { id }, data: { ativa: false } });
  revalidatePath("/chaves");
}

// ------------------------------------------------------------ conta

export async function copiarAgora(): Promise<Resultado> {
  // A cópia tem dados privados (Saúde, Diário, Quadro): só a dona faz e baixa.
  try {
    await exigirDonaAcao();
  } catch (e) {
    if (e instanceof ErroDona) return { ok: false, mensagem: e.message };
    throw e;
  }
  await fazerCopia(true);
  revalidatePath("/conta");
  return { ok: true, mensagem: "Cópia feita." };
}

export async function salvarConta(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await exigirUsuario();
  const r = z.object({ nome: z.string().trim().min(2).max(80), email: z.string().trim().toLowerCase().email("E-mail inválido.") }).safeParse(Object.fromEntries(f));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  try {
    await db.usuario.update({ where: { id: u.id }, data: r.data });
  } catch {
    return { ok: false, mensagem: "Esse e-mail já é de outro usuário." };
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Conta salva." };
}

export async function trocarSenha(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await exigirUsuario();
  const atual = String(f.get("atual") ?? "");
  const nova = String(f.get("nova") ?? "");
  if (nova.length < 8) return { ok: false, mensagem: "A senha nova precisa de 8 caracteres ou mais." };
  const reg = await db.usuario.findUniqueOrThrow({ where: { id: u.id } });
  if (!(await conferirSenha(atual, reg.senhaHash))) return { ok: false, mensagem: "A senha atual não confere." };
  const novo = await db.usuario.update({ where: { id: u.id }, data: { senhaHash: await hashSenha(nova), versaoSessao: { increment: 1 } } });
  await abrirSessao(novo.id, novo.versaoSessao);
  return { ok: true, mensagem: "Senha trocada. As outras sessões saíram." };
}

export async function salvarSistema(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const appUrl = t(f, "appUrl").replace(/\/+$/, "");
  if (appUrl && !/^https?:\/\/[^\s]+$/.test(appUrl)) return { ok: false, mensagem: "Endereço público inválido (comece com https://)." };
  await salvarGeral({ nomeSistema: t(f, "nomeSistema") || "Plannie", appUrl });
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Sistema salvo." };
}

export async function novoUsuario(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const r = z.object({ nome: z.string().trim().min(2).max(80), email: z.string().trim().toLowerCase().email("E-mail inválido."), senha: z.string().min(8, "Senha com 8 caracteres ou mais.") }).safeParse(Object.fromEntries(f));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  try {
    await db.usuario.create({ data: { nome: r.data.nome, email: r.data.email, senhaHash: await hashSenha(r.data.senha) } });
  } catch {
    return { ok: false, mensagem: "Esse e-mail já tem conta." };
  }
  revalidatePath("/conta");
  return { ok: true, mensagem: "Usuário criado." };
}

export async function removerUsuario(id: string) {
  const u = await exigirUsuario();
  if (id === u.id) return;
  // A dona não pode ser removida: a próxima conta viraria "dona" e veria Saúde, Diário e Quadro.
  if (id === (await idDaDona())) return;
  await db.usuario.delete({ where: { id } });
  revalidatePath("/conta");
}
