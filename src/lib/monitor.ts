import "server-only";

import { configStudio } from "@/lib/config";
import { db } from "@/lib/db";

/**
 * Monitoramento dos projetos: abre cada endereço a cada 5 minutos, até 10 s
 * de espera, segue redirecionamentos; HTTP abaixo de 400 = no ar. Antes de
 * contar como fora, tenta de novo. Mudou de estado: abre ou fecha o incidente
 * e avisa no Discord (se o webhook estiver em Studio).
 */
const TIMEOUT_MS = 10_000;
const INTERVALO_MS = 5 * 60_000;
const AO_MESMO_TEMPO = 5;

export type ResultadoChecagem = { ok: boolean; http: number | null; ms: number | null; erro: string | null };

function traduzirErro(e: unknown): string {
  const nome = e instanceof Error ? e.name : "";
  const texto = e instanceof Error ? `${e.message} ${String((e as { cause?: unknown }).cause ?? "")}` : String(e);
  if (nome === "TimeoutError" || nome === "AbortError") return `Sem resposta em ${TIMEOUT_MS / 1000} s`;
  if (/ENOTFOUND|getaddrinfo|EAI_AGAIN|dns/i.test(texto)) return "Endereço não encontrado (DNS)";
  if (/certificate|cert|ssl|tls/i.test(texto)) return "Certificado de segurança (SSL) inválido";
  if (/refused|ECONNREFUSED/i.test(texto)) return "Conexão recusada pelo servidor";
  if (/reset|ECONNRESET|closed|socket/i.test(texto)) return "Conexão interrompida";
  return `Falha de conexão: ${texto}`.slice(0, 300);
}

export async function checarUrl(url: string): Promise<ResultadoChecagem> {
  const inicio = performance.now();
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "StudioMonitor/1.0 (checagem de disponibilidade)", Accept: "text/html,application/json,*/*" },
    });
    const ms = Math.round(performance.now() - inicio);
    await res.body?.cancel().catch(() => null);
    return { ok: res.status < 400, http: res.status, ms, erro: res.status < 400 ? null : `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, http: null, ms: null, erro: traduzirErro(e) };
  }
}

async function checarComRepeticao(url: string) {
  const r = await checarUrl(url);
  if (r.ok) return r;
  await new Promise((ok) => setTimeout(ok, 3000));
  return checarUrl(url);
}

async function avisarDiscord(texto: string) {
  const { discordWebhook } = await configStudio();
  if (!discordWebhook || !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(discordWebhook)) return;
  await fetch(discordWebhook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: texto.slice(0, 1900) }), signal: AbortSignal.timeout(8000) }).catch(() => null);
}

/** Testa um projeto agora e grava tudo. Devolve o resultado. */
export async function checarProjeto(id: string): Promise<ResultadoChecagem | null> {
  const p = await db.projeto.findUnique({ where: { id }, select: { id: true, nome: true, url: true, situacao: true, cliente: { select: { nome: true } } } });
  if (!p?.url) return null;
  const r = await checarComRepeticao(p.url);
  const agora = new Date();
  const nova = r.ok ? "NO_AR" : "FORA";
  const mudou = p.situacao !== nova;
  await db.checagem.create({ data: { projetoId: p.id, ok: r.ok, http: r.http, ms: r.ms, erro: r.erro } });
  await db.projeto.update({
    where: { id: p.id },
    data: { situacao: nova, ultimoHttp: r.http, ultimoMs: r.ms, ultimoErro: r.erro, checadoEm: agora, ...(mudou ? { situacaoDesde: agora } : {}) },
  });
  if (mudou && nova === "FORA") {
    await db.incidente.create({ data: { projetoId: p.id, inicio: agora, erro: r.erro } });
    await avisarDiscord(`🔴 **${p.nome}** (${p.cliente.nome}) está fora do ar: ${r.erro}\n${p.url}`);
  }
  if (mudou && nova === "NO_AR" && p.situacao === "FORA") {
    const aberto = await db.incidente.findFirst({ where: { projetoId: p.id, fim: null }, orderBy: { inicio: "desc" } });
    if (aberto) await db.incidente.update({ where: { id: aberto.id }, data: { fim: agora } });
    const min = aberto ? Math.max(1, Math.round((agora.getTime() - aberto.inicio.getTime()) / 60_000)) : null;
    await avisarDiscord(`🟢 **${p.nome}** voltou${min ? ` depois de ${min} min fora` : ""}.`);
  }
  return r;
}

let rodando = false;

/** Testa os projetos que estão na hora (nunca dois ciclos ao mesmo tempo). */
export async function rodarMonitoramento(): Promise<number> {
  if (rodando) return 0;
  rodando = true;
  try {
    const limite = new Date(Date.now() - INTERVALO_MS + 20_000);
    const fila = await db.projeto.findMany({
      where: { monitorar: true, url: { not: null }, status: { not: "ENCERRADO" }, cliente: { status: { not: "CANCELADO" } }, OR: [{ checadoEm: null }, { checadoEm: { lt: limite } }] },
      select: { id: true },
      orderBy: { checadoEm: "asc" },
      take: 200,
    });
    for (let i = 0; i < fila.length; i += AO_MESMO_TEMPO) {
      await Promise.all(fila.slice(i, i + AO_MESMO_TEMPO).map((p) => checarProjeto(p.id).catch((e) => console.error("[monitor]", e))));
    }
    return fila.length;
  } finally {
    rodando = false;
  }
}

/** Disponibilidade (%) por período, a partir das checagens guardadas. */
export async function disponibilidade(projetoId: string, horas: number): Promise<number | null> {
  const desde = new Date(Date.now() - horas * 3600_000);
  const [total, ok] = await Promise.all([db.checagem.count({ where: { projetoId, criadoEm: { gte: desde } } }), db.checagem.count({ where: { projetoId, criadoEm: { gte: desde }, ok: true } })]);
  return total ? Math.round((ok / total) * 1000) / 10 : null;
}

/** Apaga checagens com mais de 30 dias. */
export async function limparChecagens() {
  await db.checagem.deleteMany({ where: { criadoEm: { lt: new Date(Date.now() - 30 * 86_400_000) } } });
}
