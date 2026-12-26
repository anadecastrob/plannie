import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";

import { aleatorio, sha256 } from "@/lib/cripto";
import { db } from "@/lib/db";
import { lerPermissoes, nomePermissao, PERMISSOES, type Permissao, permissoesDaRota } from "@/lib/permissoes";
import { usuarioAtual } from "@/lib/sessao";

/**
 * API para agentes (/api/v1). Autenticação: Authorization: Bearer gar_…
 * (ou a sessão do painel, para testar no navegador). Respostas sempre
 * { ok: true, ...dados } ou { ok: false, erro, mensagem }.
 */

export type Quem = { tipo: "chave"; chaveId: string; nome: string; permissoes: Permissao[] } | { tipo: "painel"; nome: string; permissoes: Permissao[] };

const TODAS = PERMISSOES.map((p) => p.id) as Permissao[];

export const ok = (dados: Record<string, unknown> = {}, status = 200) => NextResponse.json({ ok: true, ...dados }, { status });
export const erro = (status: number, codigo: string, mensagem: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ ok: false, erro: codigo, mensagem, ...extra }, { status });

export async function novaChave(nome: string, permissoes = "ler") {
  const segredo = `gar_${aleatorio(24).replace(/[^A-Za-z0-9]/g, "")}`;
  const c = await db.chaveApi.create({ data: { nome: nome.slice(0, 60), prefixo: segredo.slice(0, 10), hash: sha256(segredo), permissoes } });
  return { id: c.id, nome: c.nome, chave: segredo };
}

async function identificar(req: Request): Promise<Quem | null> {
  const h = req.headers.get("authorization") ?? "";
  const m = h.match(/^Bearer\s+(gar_[A-Za-z0-9]+)$/);
  if (m) {
    const c = await db.chaveApi.findUnique({ where: { hash: sha256(m[1]) } });
    if (!c || !c.ativa) return null;
    void db.chaveApi.update({ where: { id: c.id }, data: { ultimoUsoEm: new Date() } }).catch(() => null);
    return { tipo: "chave", chaveId: c.id, nome: c.nome, permissoes: lerPermissoes(c.permissoes) };
  }
  const u = await usuarioAtual();
  return u ? { tipo: "painel", nome: u.nome, permissoes: TODAS } : null;
}

/** Autor dos eventos: a chave aparece com o nome dela (ex.: "Claude Code"). */
export const autorDe = (q: Quem) => (q.tipo === "chave" ? { agente: "AGENTE", agenteNome: q.nome } : { agente: "VOCE", agenteNome: q.nome });

type Ctx<P> = { params: Promise<P> };

export function rota<P = Record<string, string>>(fn: (req: Request, quem: Quem, params: P) => Promise<Response>) {
  return async (req: Request, ctx: Ctx<P>) => {
    const quem = await identificar(req);
    if (!quem) return erro(401, "nao_autorizado", "Mande Authorization: Bearer gar_… (crie a chave no painel em API).", {});
    const caminho = new URL(req.url).pathname;
    const precisa = permissoesDaRota(req.method, caminho);
    const falta = precisa.filter((p) => !quem.permissoes.includes(p));
    let resp: Response;
    if (falta.length) {
      resp = erro(403, "sem_permissao", `A chave "${quem.nome}" não pode fazer isso. Falta: ${falta.map(nomePermissao).join(" e ")}. Peça para liberar em API e chaves.`, { precisa: falta, tem: quem.permissoes });
    } else {
      try {
        resp = await fn(req, quem, await ctx.params);
      } catch (e) {
        if (e instanceof ErroApi) resp = erro(e.status, e.codigo, e.message, e.extra);
        else if (e instanceof z.ZodError) resp = erro(400, "parametros_invalidos", "Parâmetros inválidos.", { problemas: e.issues.map((i) => ({ campo: i.path.join("."), mensagem: i.message })) });
        else {
          console.error("[api]", e);
          resp = erro(500, "erro_interno", e instanceof Error ? e.message : "Erro interno.");
        }
      }
    }
    // Tudo que tenta mudar algo fica registrado, com o nome da chave.
    if (req.method !== "GET" && req.method !== "HEAD" && !precisa.every((p) => p === "ler")) {
      void db.atividade
        .create({ data: { quem: quem.nome, chaveId: quem.tipo === "chave" ? quem.chaveId : null, metodo: req.method, caminho: caminho.slice(0, 200), status: resp.status } })
        .catch(() => null);
    }
    return resp;
  };
}

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensagem: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(mensagem);
  }
}

export async function corpo<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  let dado: unknown;
  try {
    dado = await req.json();
  } catch {
    throw new ErroApi(400, "json_invalido", "O corpo precisa ser JSON.");
  }
  return schema.parse(dado);
}
