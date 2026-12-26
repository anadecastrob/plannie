import "server-only";

import { createSign } from "node:crypto";

import { z } from "zod";

import { integracao, type Valores } from "@/lib/config";
import { dia, hoje, isoDia } from "@/lib/datas";
import { db } from "@/lib/db";
import { type DefMetrica, TIPOS_CANAL, tipoCanal } from "@/lib/marketing-tipos";

/**
 * Marketing: canais (site, Analytics, Search Console, redes) e as métricas
 * de cada dia. O que tem API do Google entra sozinho uma vez por dia; o resto
 * entra pela tela ou pelos agentes (POST /api/v1/marketing/canais/{id}/metricas).
 */

const DIA = 86_400_000;
export const PERIODO = 28;

/** Canal pela API. */
export const ESQUEMA_CANAL = z.object({
  marca: z.enum(["STUDIO", "PESSOAL", "CLIENTE"]),
  clienteId: z.string().trim().max(40).nullish(),
  tipo: z.enum(TIPOS_CANAL.map((t) => t.id) as [string, ...string[]]),
  nome: z.string().trim().min(1).max(120),
  endereco: z.string().trim().url().max(300).nullish(),
  externoId: z.string().trim().max(200).nullish(),
  observacoes: z.string().trim().max(1000).nullish(),
});


// ------------------------------------------------------------ leitura

type Ponto = { dia: Date; valor: number };

/** Último valor (estoque) ou soma/média do período (fluxo/média), com o período anterior para comparar. */
export function resumirMetrica(def: DefMetrica, pontos: Ponto[], ate = hoje()) {
  const ordenados = [...pontos].sort((a, b) => a.dia.getTime() - b.dia.getTime());
  if (!ordenados.length) return { atual: null as number | null, antes: null as number | null, desde: null as Date | null };
  if (def.modo === "estoque") {
    const ultimo = ordenados[ordenados.length - 1];
    const limite = ultimo.dia.getTime() - PERIODO * DIA;
    const ref = [...ordenados].reverse().find((p) => p.dia.getTime() <= limite) ?? (ordenados[0] !== ultimo ? ordenados[0] : null);
    return { atual: ultimo.valor, antes: ref?.valor ?? null, desde: ref?.dia ?? null };
  }
  const fim = ate.getTime();
  const noPeriodo = (de: number, a: number) => ordenados.filter((p) => p.dia.getTime() > de && p.dia.getTime() <= a).map((p) => p.valor);
  const agora = noPeriodo(fim - PERIODO * DIA, fim);
  const antes = noPeriodo(fim - 2 * PERIODO * DIA, fim - PERIODO * DIA);
  const junta = (l: number[]) => (!l.length ? null : def.modo === "media" ? l.reduce((a, b) => a + b, 0) / l.length : l.reduce((a, b) => a + b, 0));
  return { atual: junta(agora), antes: junta(antes), desde: antes.length ? new Date(fim - PERIODO * DIA) : null };
}

/** Variação para a tela: "+12%" e se é boa ou ruim. */
export function variacao(def: DefMetrica, atual: number | null, antes: number | null) {
  if (atual === null || antes === null || atual === antes) return null;
  const subiu = atual > antes;
  const bom = def.menorMelhor ? !subiu : subiu;
  const texto =
    def.formato === "nota" || def.formato === "pos" || def.formato === "seg" || def.formato === "dec" || def.formato === "pct" || antes === 0
      ? `${subiu ? "+" : "−"}${Math.abs(def.formato === "pct" ? (atual - antes) * 100 : atual - antes).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}${def.formato === "pct" ? " p.p." : ""}`
      : `${subiu ? "+" : "−"}${Math.abs(((atual - antes) / antes) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`;
  return { texto, bom };
}

export async function canaisComResumo(onde: { marca?: string; clienteId?: string | null; ids?: string[] } = {}) {
  const canais = await db.canal.findMany({
    where: { ...(onde.marca ? { marca: onde.marca } : {}), ...(onde.clienteId !== undefined ? { clienteId: onde.clienteId } : {}), ...(onde.ids ? { id: { in: onde.ids } } : {}) },
    orderBy: [{ ativo: "desc" }, { criadoEm: "asc" }],
    include: { cliente: { select: { id: true, nome: true } }, metricas: { where: { dia: { gte: new Date(Date.now() - 120 * DIA) } }, orderBy: { dia: "asc" } } },
  });
  return canais.map((c) => {
    const tipo = tipoCanal(c.tipo);
    const metricas = tipo.metricas.map((def) => {
      const pontos = c.metricas.filter((m) => m.chave === def.id);
      const r = resumirMetrica(def, pontos);
      return { ...def, ...r, variacao: variacao(def, r.atual, r.antes), serie: pontos.slice(-90).map((p) => ({ dia: isoDia(p.dia), valor: p.valor })) };
    });
    const ultimoRegistro = c.metricas.length ? c.metricas[c.metricas.length - 1].dia : null;
    const { metricas: _bruto, ...resto } = c;
    void _bruto;
    return { ...resto, tipoNome: tipo.nome, icone: tipo.icone, coleta: tipo.coleta, metricas, ultimoRegistro, detalhes: lerDetalhes(c.detalhes) };
  });
}
export type CanalResumo = Awaited<ReturnType<typeof canaisComResumo>>[number];

export type Detalhes = { url?: string; em?: string; oportunidades?: { titulo: string; economia?: string }[] };
const lerDetalhes = (s: string | null): Detalhes | null => {
  try {
    return s ? (JSON.parse(s) as Detalhes) : null;
  } catch {
    return null;
  }
};

// ------------------------------------------------------------ gravação

/** Grava os valores de um dia (substitui o que já havia no mesmo dia). Ignora chaves que o tipo não tem. */
export async function registrarMetricas(canalId: string, valores: Record<string, number | null | undefined>, origem: string, quando: Date = hoje()) {
  const canal = await db.canal.findUnique({ where: { id: canalId }, select: { tipo: true } });
  if (!canal) throw new Error("Canal não encontrado.");
  const validas = new Set(tipoCanal(canal.tipo).metricas.map((m) => m.id));
  const d = dia(isoDia(quando));
  let n = 0;
  for (const [chave, valor] of Object.entries(valores)) {
    if (!validas.has(chave) || valor === null || valor === undefined || !Number.isFinite(valor)) continue;
    await db.metrica.upsert({ where: { canalId_chave_dia: { canalId, chave, dia: d } }, update: { valor, origem }, create: { canalId, chave, dia: d, valor, origem } });
    n++;
  }
  return n;
}

// ------------------------------------------------------------ Google

type ContaServico = { client_email: string; private_key: string; token_uri?: string };

async function configGoogle() {
  const v = (await integracao("google", "google")) as Valores | null;
  return { apiKey: String(v?.apiKey ?? "").trim(), contaServico: String(v?.contaServico ?? "").trim() };
}

function lerConta(json: string): ContaServico {
  let c: ContaServico;
  try {
    c = JSON.parse(json);
  } catch {
    throw new Error("A conta de serviço precisa ser o JSON inteiro do arquivo baixado do Google Cloud.");
  }
  if (!c.client_email || !c.private_key) throw new Error("O JSON não tem client_email e private_key: baixe a chave da conta de serviço de novo.");
  return c;
}

const cacheToken = globalThis as unknown as { __tokenGoogle?: { email: string; token: string; expira: number } };

/** Token de acesso da conta de serviço (JWT assinado → oauth2), guardado até quase expirar. */
async function tokenGoogle(json: string): Promise<{ token: string; email: string }> {
  const conta = lerConta(json);
  const c = cacheToken.__tokenGoogle;
  if (c && c.email === conta.client_email && c.expira > Date.now() + 60_000) return { token: c.token, email: c.email };
  const agora = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const corpo = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: conta.client_email,
    scope: "https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly",
    aud: conta.token_uri || "https://oauth2.googleapis.com/token",
    iat: agora,
    exp: agora + 3600,
  })}`;
  let assinatura: string;
  try {
    assinatura = createSign("RSA-SHA256").update(corpo).sign(conta.private_key, "base64url");
  } catch {
    throw new Error("A private_key da conta de serviço não é válida.");
  }
  const r = await fetch(conta.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${corpo}.${assinatura}` }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!r.ok || !j.access_token) throw new Error(`Google recusou a conta de serviço: ${j.error_description || j.error || r.status}`);
  cacheToken.__tokenGoogle = { email: conta.client_email, token: j.access_token, expira: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return { token: j.access_token, email: conta.client_email };
}

async function googleJson<T>(url: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const { token, ...resto } = init;
  const r = await fetch(url, { ...resto, headers: { ...(resto.body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(120_000) });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; status?: string } };
  if (!r.ok) throw new Error(j.error?.message ? `Google: ${j.error.message}` : `Google respondeu ${r.status}.`);
  return j;
}

/** Teste da tela Conexões: confere a chave e a conta de serviço sem gastar quase nada. */
export async function testarGoogle(v: Valores): Promise<{ ok: boolean; mensagem: string }> {
  const partes: string[] = [];
  const apiKey = String(v.apiKey ?? "").trim();
  const conta = String(v.contaServico ?? "").trim();
  if (!apiKey && !conta) return { ok: false, mensagem: "Preencha a chave de API, a conta de serviço ou as duas." };
  if (apiKey) {
    await googleJson(`https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=%40google&key=${encodeURIComponent(apiKey)}`).catch((e: Error) => {
      throw new Error(`Chave de API: ${e.message} (ative a YouTube Data API v3 e a PageSpeed Insights API no projeto).`);
    });
    partes.push("chave de API funcionando");
  }
  if (conta) {
    const { email } = await tokenGoogle(conta);
    partes.push(`conta de serviço ok (${email}): adicione esse e-mail como leitor no Analytics e no Search Console de cada site`);
  }
  return { ok: true, mensagem: `${partes.join("; ")}.` };
}

/** E-mail da conta de serviço, para mostrar na tela de marketing. */
export async function emailContaServico(): Promise<string | null> {
  const { contaServico } = await configGoogle();
  if (!contaServico) return null;
  try {
    return lerConta(contaServico).client_email;
  } catch {
    return null;
  }
}

/** O que falta configurar para cada tipo de coleta. */
export async function coletasDisponiveis() {
  const g = await configGoogle();
  return { pagespeed: !!g.apiKey, youtube: !!g.apiKey, ga4: !!g.contaServico, gsc: !!g.contaServico };
}

// ------------------------------------------------------------ coletas

type Lighthouse = {
  lighthouseResult?: {
    finalUrl?: string;
    categories?: Record<string, { score: number | null }>;
    audits?: Record<string, { title?: string; score?: number | null; numericValue?: number; details?: { type?: string; overallSavingsMs?: number } }>;
  };
};

async function pageSpeed(url: string, estrategia: "mobile" | "desktop", key: string) {
  const q = new URLSearchParams({ url, strategy: estrategia, key, locale: "pt-BR" });
  for (const c of ["performance", "seo", "accessibility", "best-practices"]) q.append("category", c);
  return googleJson<Lighthouse>(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`);
}

const pontos = (s: number | null | undefined) => (typeof s === "number" ? Math.round(s * 100) : null);

async function coletarSite(c: { id: string; endereco: string | null }, key: string) {
  if (!c.endereco) throw new Error("Falta o endereço do site.");
  const celular = await pageSpeed(c.endereco, "mobile", key);
  const pc = await pageSpeed(c.endereco, "desktop", key).catch(() => null);
  const cat = celular.lighthouseResult?.categories ?? {};
  const audits = celular.lighthouseResult?.audits ?? {};
  const lcp = audits["largest-contentful-paint"]?.numericValue;
  await registrarMetricas(
    c.id,
    {
      desempenho: pontos(cat.performance?.score),
      desempenho_pc: pontos(pc?.lighthouseResult?.categories?.performance?.score),
      seo: pontos(cat.seo?.score),
      acessibilidade: pontos(cat.accessibility?.score),
      boas_praticas: pontos(cat["best-practices"]?.score),
      lcp: typeof lcp === "number" ? Math.round(lcp / 100) / 10 : null,
    },
    "pagespeed",
  );
  // Melhorias sugeridas: o que mais pesa no carregamento e o que reprovou em SEO e acessibilidade.
  const oportunidades = Object.values(audits)
    .filter((a) => a.details?.type === "opportunity" && (a.score ?? 1) < 0.9 && (a.details.overallSavingsMs ?? 0) >= 100)
    .sort((a, b) => (b.details?.overallSavingsMs ?? 0) - (a.details?.overallSavingsMs ?? 0))
    .slice(0, 6)
    .map((a) => ({ titulo: a.title ?? "", economia: `${((a.details?.overallSavingsMs ?? 0) / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s` }));
  const reprovados = ["document-title", "meta-description", "image-alt", "link-text", "crawlable-anchors", "is-crawlable", "color-contrast", "tap-targets", "viewport", "font-size"]
    .map((id) => audits[id])
    .filter((a) => a && a.score === 0 && a.title)
    .map((a) => ({ titulo: a!.title! }));
  return { url: celular.lighthouseResult?.finalUrl ?? c.endereco, em: new Date().toISOString(), oportunidades: [...oportunidades, ...reprovados].slice(0, 10) } satisfies Detalhes;
}

async function coletarYoutube(c: { id: string; externoId: string | null; endereco: string | null }, key: string) {
  const ref = (c.externoId || c.endereco?.match(/youtube\.com\/(@[^/?]+|channel\/(UC[\w-]+))/)?.[1]?.replace("channel/", "") || "").trim();
  if (!ref) throw new Error("Falta o @ ou o ID do canal.");
  const filtro = ref.startsWith("UC") ? `id=${encodeURIComponent(ref)}` : `forHandle=${encodeURIComponent(ref.startsWith("@") ? ref : `@${ref}`)}`;
  const j = await googleJson<{ items?: { statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string } }[] }>(`https://www.googleapis.com/youtube/v3/channels?part=statistics&${filtro}&key=${encodeURIComponent(key)}`);
  const s = j.items?.[0]?.statistics;
  if (!s) throw new Error("Canal do YouTube não encontrado.");
  await registrarMetricas(c.id, { inscritos: Number(s.subscriberCount ?? NaN), visualizacoes: Number(s.viewCount ?? NaN), videos: Number(s.videoCount ?? NaN) }, "youtube");
}

/** Analytics (GA4): números de cada dia. Na primeira vez traz 90 dias; depois, a última semana. */
async function coletarGa4(c: { id: string; externoId: string | null }, json: string, primeira: boolean) {
  const prop = (c.externoId ?? "").replace(/\D/g, "");
  if (!prop) throw new Error("Falta o ID da propriedade do Analytics (só números).");
  const { token, email } = await tokenGoogle(json);
  const j = await googleJson<{ rows?: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[] }>(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:runReport`, {
    method: "POST",
    token,
    body: JSON.stringify({
      dateRanges: [{ startDate: primeira ? "90daysAgo" : "7daysAgo", endDate: "yesterday" }],
      dimensions: [{ name: "date" }],
      metrics: [{ name: "totalUsers" }, { name: "sessions" }, { name: "screenPageViews" }, { name: "keyEvents" }],
    }),
  }).catch((e: Error) => {
    throw new Error(/permission|PERMISSION/i.test(e.message) ? `Sem acesso: adicione ${email} como leitor na propriedade ${prop} do Analytics.` : e.message);
  });
  for (const r of j.rows ?? []) {
    const d = r.dimensionValues[0].value;
    const [u, s, v, k] = r.metricValues.map((m) => Number(m.value));
    await registrarMetricas(c.id, { usuarios: u, sessoes: s, visualizacoes: v, conversoes: k }, "ga4", dia(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`));
  }
}

/** Search Console: cliques, aparições, CTR e posição por dia (os dados chegam com 2-3 dias de atraso). */
async function coletarGsc(c: { id: string; externoId: string | null; endereco: string | null }, json: string, primeira: boolean) {
  const site = (c.externoId || c.endereco || "").trim();
  if (!site) throw new Error("Falta a propriedade do Search Console.");
  const { token, email } = await tokenGoogle(json);
  const fim = isoDia(new Date(Date.now() - DIA));
  const inicio = isoDia(new Date(Date.now() - (primeira ? 92 : 12) * DIA));
  const j = await googleJson<{ rows?: { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }[] }>(
    `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`,
    { method: "POST", token, body: JSON.stringify({ startDate: inicio, endDate: fim, dimensions: ["date"], rowLimit: 500 }) },
  ).catch((e: Error) => {
    throw new Error(/permission|sufficient/i.test(e.message) ? `Sem acesso: adicione ${email} como usuário (restrito) da propriedade ${site} no Search Console.` : e.message);
  });
  for (const r of j.rows ?? []) await registrarMetricas(c.id, { cliques: r.clicks, impressoes: r.impressions, ctr: r.ctr, posicao: r.position }, "gsc", dia(r.keys[0]));
}

/** Busca os números de um canal agora. Devolve a mensagem para a tela. */
export async function coletarCanal(id: string): Promise<{ ok: boolean; mensagem: string }> {
  const c = await db.canal.findUnique({ where: { id }, include: { _count: { select: { metricas: true } } } });
  if (!c) return { ok: false, mensagem: "Canal não encontrado." };
  const tipo = tipoCanal(c.tipo);
  if (!tipo.coleta) return { ok: false, mensagem: `${tipo.nome} ainda não tem coleta automática: registre os números na tela ou peça ao agente.` };
  const g = await configGoogle();
  try {
    let detalhes: Detalhes | undefined;
    if (tipo.coleta === "pagespeed" || tipo.coleta === "youtube") {
      if (!g.apiKey) throw new Error("Falta a chave de API do Google em Conexões → Google.");
      if (tipo.coleta === "pagespeed") detalhes = await coletarSite(c, g.apiKey);
      else await coletarYoutube(c, g.apiKey);
    } else {
      if (!g.contaServico) throw new Error("Falta a conta de serviço do Google em Conexões → Google.");
      if (tipo.coleta === "ga4") await coletarGa4(c, g.contaServico, c._count.metricas === 0);
      else await coletarGsc(c, g.contaServico, c._count.metricas === 0);
    }
    await db.canal.update({ where: { id }, data: { ultimaColetaEm: new Date(), ultimoErro: null, ...(detalhes ? { detalhes: JSON.stringify(detalhes) } : {}) } });
    return { ok: true, mensagem: "Números atualizados." };
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : String(e);
    await db.canal.update({ where: { id }, data: { ultimaColetaEm: new Date(), ultimoErro: mensagem.slice(0, 500) } });
    return { ok: false, mensagem };
  }
}

const trava = globalThis as unknown as { __coletandoMarketing?: boolean };

/**
 * Rotina: uma coleta por canal automático a cada ~20 h. Roda em segundo plano
 * (o PageSpeed leva até um minuto por site) e no máximo 6 canais por vez.
 */
export function coletarPendentes() {
  if (trava.__coletandoMarketing) return;
  trava.__coletandoMarketing = true;
  void (async () => {
    try {
      const disp = await coletasDisponiveis();
      const tipos = ["SITE", "YOUTUBE", "GOOGLE_ANALYTICS", "SEARCH_CONSOLE"].filter((t) => disp[tipoCanal(t).coleta as keyof typeof disp]);
      if (!tipos.length) return;
      const fila = await db.canal.findMany({
        where: { ativo: true, tipo: { in: tipos }, OR: [{ ultimaColetaEm: null }, { ultimaColetaEm: { lt: new Date(Date.now() - 20 * 3600_000) } }] },
        orderBy: { ultimaColetaEm: { sort: "asc", nulls: "first" } },
        take: 6,
        select: { id: true },
      });
      for (const c of fila) await coletarCanal(c.id);
    } catch (e) {
      console.error("[marketing]", e);
    } finally {
      trava.__coletandoMarketing = false;
    }
  })();
}
