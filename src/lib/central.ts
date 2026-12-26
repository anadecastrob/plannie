import "server-only";

import { z } from "zod";

import type { Demanda, Prisma } from "@/generated/prisma/client";
import { ErroApi } from "@/lib/api";
import {
  AREAS,
  type Area,
  CATEGORIAS_PESSOAIS,
  EQUIPE,
  ehArea,
  IDS_AREA,
  IDS_SITUACAO,
  LIMITE_ARQUIVO_ENTRADA,
  MOTIVOS,
  type Motivo,
  nomeArea,
} from "@/lib/central-tipos";
import { postsEntre, somarDias } from "@/lib/conteudo";
import { dia, isoDia, limitesMes, somarMeses } from "@/lib/datas";
import { db } from "@/lib/db";
import { INCLUI_DEMANDA, ordenar, responsavelPadrao } from "@/lib/demandas";
import { lerPausados } from "@/lib/pausados";
import { foraDaTela, marcaPausada } from "@/lib/recursos";
import { ABERTAS } from "@/lib/rotulos";

/**
 * Central. Junta as demandas, o conteúdo e
 * a Entrada no que as telas Hoje, Precisa de mim, Equipe e Áreas mostram.
 *
 * A área e o motivo vêm dos campos da demanda. Se estiverem vazios, valem as
 * linhas da descrição ("Área: Pessoal", "Motivo: Login", "Fazer: …",
 * "Link: …", "Projeto: Site novo"), para os agentes que ainda escrevem assim.
 */

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

function etiqueta(desc: string | null | undefined, nome: string): string | undefined {
  if (!desc) return undefined;
  const m = desc.match(new RegExp(`^\\s*${nome}\\s*:\\s*(.+)$`, "im"));
  return m ? m[1].trim() : undefined;
}

type DemandaBase = Pick<Demanda, "titulo" | "descricao" | "clienteId" | "projetoId" | "area" | "frente" | "motivoDona" | "oQueFazer" | "link">;

export function areaDe(d: DemandaBase): Area | null {
  if (ehArea(d.area)) return d.area;
  const t = etiqueta(d.descricao, "[ÁáAa]rea");
  const achou = t ? AREAS.find((a) => sem(a.id) === sem(t) || sem(a.nome) === sem(t) || a.slug === sem(t)) : undefined;
  if (achou) return achou.id;
  return d.clienteId || d.projetoId ? "Empresa" : null;
}

export const frenteDe = (d: DemandaBase) => d.frente || etiqueta(d.descricao, "Projeto") || null;

export function motivoDe(d: DemandaBase): Motivo {
  if (MOTIVOS.some((m) => m.id === d.motivoDona)) return d.motivoDona as Motivo;
  const t = etiqueta(d.descricao, "Motivo");
  const achou = t ? MOTIVOS.find((m) => sem(m.nome) === sem(t) || sem(m.id) === sem(t)) : undefined;
  if (achou) return achou.id;
  const s = sem(`${d.titulo} ${d.descricao ?? ""}`);
  if (/login|entrar|senha|codigo|verificacao/.test(s)) return "LOGIN";
  if (/aprovar|aprova|revisar|ok para|conferir/.test(s)) return "APROVAR";
  if (d.titulo.includes("?") || /responder|decidir|escolher/.test(s)) return "RESPONDER";
  return "FAZER_A_MAO";
}

export const oQueFazerDe = (d: DemandaBase) => d.oQueFazer || etiqueta(d.descricao, "Fazer") || null;
/** Só http(s) ou caminho do próprio painel: nada de javascript: vindo da descrição. */
export function linkDe(d: DemandaBase) {
  const l = d.link || etiqueta(d.descricao, "Link");
  return l && (/^https?:\/\//i.test(l) || /^\/(?!\/)/.test(l)) ? l : null;
}

/** "Maria", "maria", "Maria Silva" são a mesma pessoa. */
export const mesmaPessoa = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && sem(a).split(/\s+/)[0] === sem(b).split(/\s+/)[0];

export type DemandaCentral = Awaited<ReturnType<typeof carregarDemandas>>[number] & {
  areaFinal: Area | null;
  frenteFinal: string | null;
  motivo: Motivo;
  fazer: string | null;
  linkFinal: string | null;
};

const carregarDemandas = (where: Prisma.DemandaWhereInput) =>
  db.demanda.findMany({ where, include: INCLUI_DEMANDA, take: 500 });

export function completar<T extends DemandaBase>(d: T) {
  return { ...d, areaFinal: areaDe(d), frenteFinal: frenteDe(d), motivo: motivoDe(d), fazer: oQueFazerDe(d), linkFinal: linkDe(d) };
}

export type EstadoAgente = "fazendo" | "esperando" | "entregou" | "na fila" | "livre";
export type LinhaEquipe = { nome: string; estado: EstadoAgente; item?: string; esperandoAna: number; abertas: number };

/** Tudo que a central precisa numa leitura só. */
export async function carregarCentral() {
  const [titular, pausados] = await Promise.all([responsavelPadrao(), lerPausados()]);
  const h = isoDia();
  const inicioHoje = new Date(`${h}T03:00:00.000Z`); // 00:00 em São Paulo
  const [abertasTodas, feitasTodas, postsTodos, entradas, entradasNovas] = await Promise.all([
    carregarDemandas({ status: { in: [...ABERTAS] } }),
    carregarDemandas({ status: "FEITA", concluidaEm: { gte: inicioHoje } }),
    postsEntre(h, somarDias(h, 6)),
    db.entrada.findMany({ orderBy: { criadoEm: "desc" }, take: 8, select: SEM_ARQUIVO }),
    db.entrada.count({ where: { situacao: { in: ["NOVA", "EM_TRIAGEM"] } } }),
  ]);
  // O que está pausado não aparece em nenhuma tela da Central.
  const abertasCruas = abertasTodas.filter((d) => !foraDaTela(d, pausados));
  const feitasHoje = feitasTodas.filter((d) => !foraDaTela(d, pausados));
  const posts = postsTodos.filter((p) => !marcaPausada(p.marca, pausados));
  const abertas = ordenar(abertasCruas).map(completar);
  const daTitular = abertas.filter((d) => mesmaPessoa(d.responsavel, titular));
  const precisa = daTitular.filter((d) => !mesmaPessoa(d.criadaPor, titular)).sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime());
  const minhas = daTitular.filter((d) => mesmaPessoa(d.criadaPor, titular));

  const equipe: LinhaEquipe[] = EQUIPE.map((nome) => {
    const dele = abertas.filter((d) => mesmaPessoa(d.responsavel, nome));
    const pedidos = precisa.filter((d) => mesmaPessoa(d.criadaPor, nome));
    const fazendo = dele.find((d) => d.status === "FAZENDO");
    const aguardando = dele.find((d) => d.status === "AGUARDANDO_CLIENTE");
    const entregou = feitasHoje.filter((d) => mesmaPessoa(d.responsavel, nome));
    const base = { nome, esperandoAna: pedidos.length, abertas: dele.length };
    if (fazendo) return { ...base, estado: "fazendo", item: fazendo.titulo };
    if (pedidos.length) return { ...base, estado: "esperando", item: `Esperando você: ${pedidos[0].titulo}` };
    if (aguardando) return { ...base, estado: "esperando", item: `Esperando cliente: ${aguardando.titulo}` };
    if (entregou.length) return { ...base, estado: "entregou", item: `Entregou hoje: ${entregou.length === 1 ? entregou[0].titulo : `${entregou.length} itens`}` };
    if (dele.length) return { ...base, estado: "na fila", item: dele[0].titulo };
    return { ...base, estado: "livre" };
  });

  // Meu dia: posts de hoje e as tarefas da dona que vencem hoje ou atrasaram.
  const hojeMs = dia(h).getTime();
  const meuDia = [
    ...posts
      .filter((p) => p.publicarEm && isoDia(p.publicarEm) === h && p.status !== "CANCELADO")
      .map((p) => ({
        chave: `p${p.id}`,
        hora: p.publicarEm!.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }),
        titulo: `${rotuloRede(p.rede)} · ${p.titulo}`,
        sub: `Conteúdo · ${p.status === "POSTADO" ? "saiu" : p.status === "FALHOU" ? "falhou" : "agendado"}`,
        href: `/conteudo/posts/${p.id}`,
        area: null as Area | null,
      })),
    ...daTitular
      .filter((d) => d.prazo && d.prazo.getTime() <= hojeMs)
      .map((d) => ({
        chave: `d${d.id}`,
        hora: d.prazo!.getTime() < hojeMs ? "Atraso" : "Hoje",
        titulo: d.titulo,
        sub: [mesmaPessoa(d.criadaPor, titular) ? "Você" : d.criadaPor, d.areaFinal && nomeArea(d.areaFinal)].filter(Boolean).join(" · "),
        href: `/demandas/${d.id}`,
        area: d.areaFinal,
      })),
  ];

  const porArea = AREAS.map((a) => {
    const da = abertas.filter((d) => d.areaFinal === a.id);
    return {
      ...a,
      abertas: da.length,
      precisa: da.filter((d) => precisa.includes(d)).length,
      atrasadas: da.filter((d) => d.prazo && d.prazo.getTime() < hojeMs).length,
      proximas: da.slice(0, 3),
    };
  });
  const semArea = abertas.filter((d) => !d.areaFinal).length;

  const semana = Array.from({ length: 7 }, (_, i) => {
    const d = somarDias(h, i);
    const conta: Record<string, number> = {};
    for (const p of posts.filter((p) => p.publicarEm && isoDia(p.publicarEm) === d && p.status !== "CANCELADO"))
      conta[rotuloRede(p.rede)] = (conta[rotuloRede(p.rede)] ?? 0) + 1;
    return { dia: d, redes: Object.entries(conta).map(([r, n]) => (n > 1 ? `${r} ·${n}` : r)) };
  });

  return { titular, hoje: h, abertas, precisa, minhas, equipe, meuDia, porArea, semArea, semana, entradas, entradasNovas, feitasHoje: feitasHoje.length };
}

export function rotuloRede(r: string): string {
  const m: Record<string, string> = { INSTAGRAM: "IG", TIKTOK: "TikTok", LINKEDIN: "LinkedIn", YOUTUBE: "YouTube", X: "X", SUBSTACK: "Substack", FACEBOOK: "Facebook", BEHANCE: "Behance" };
  return m[r] ?? r;
}

// ------------------------------------------------------------------ entrada

export const SEM_ARQUIVO = {
  id: true, texto: true, area: true, situacao: true, resultado: true, demandaId: true,
  arquivoNome: true, arquivoTipo: true, arquivoExt: true, arquivoTamanho: true,
  criadaPor: true, triadaPor: true, criadoEm: true, atualizadoEm: true,
  demanda: { select: { id: true, titulo: true, status: true } },
} as const;

const TIPOS_ARQUIVO: { tipo: string; extensao: string; bate: (b: Buffer) => boolean }[] = [
  { tipo: "image/jpeg", extensao: "jpg", bate: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { tipo: "image/png", extensao: "png", bate: (b) => b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" },
  { tipo: "image/gif", extensao: "gif", bate: (b) => b.subarray(0, 4).toString("latin1") === "GIF8" },
  { tipo: "image/webp", extensao: "webp", bate: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
  { tipo: "image/heic", extensao: "heic", bate: (b) => b.subarray(4, 8).toString("latin1") === "ftyp" && /^(heic|heix|mif1|msf1|heim|heis)$/.test(b.subarray(8, 12).toString("latin1")) },
  { tipo: "application/pdf", extensao: "pdf", bate: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { tipo: "audio/mp4", extensao: "m4a", bate: (b) => b.subarray(4, 8).toString("latin1") === "ftyp" && /^M4A/.test(b.subarray(8, 12).toString("latin1")) },
  { tipo: "video/mp4", extensao: "mp4", bate: (b) => b.subarray(4, 8).toString("latin1") === "ftyp" },
  { tipo: "text/plain", extensao: "txt", bate: (b) => !b.subarray(0, 512).some((x) => x === 0) },
];

export const ESQUEMA_ENTRADA = z.object({
  texto: z.string().trim().max(4000).nullish(),
  area: z.enum(IDS_AREA).nullish(),
});

/** Guarda o que a dona subiu. Arquivo vai para o banco (até 15 MB). */
export async function criarEntrada(d: { texto?: string | null; area?: string | null; arquivo?: File | null }, quem: string) {
  const texto = d.texto?.trim().slice(0, 4000) || null;
  const area = ehArea(d.area) ? d.area : null;
  let arq: { arquivoNome: string; arquivoTipo: string; arquivoExt: string; arquivoTamanho: number; arquivoDados: Uint8Array<ArrayBuffer> } | null = null;
  if (d.arquivo && d.arquivo.size > 0) {
    if (d.arquivo.size > LIMITE_ARQUIVO_ENTRADA) throw new ErroApi(400, "arquivo_grande", "Arquivo grande demais (máximo 15 MB).");
    const buf = Buffer.from(await d.arquivo.arrayBuffer());
    const t = TIPOS_ARQUIVO.find((x) => x.bate(buf));
    if (!t) throw new ErroApi(400, "formato", "Formato não aceito. Use foto, PDF, áudio ou texto.");
    arq = { arquivoNome: (d.arquivo.name || `arquivo.${t.extensao}`).slice(0, 160), arquivoTipo: t.tipo, arquivoExt: t.extensao, arquivoTamanho: buf.length, arquivoDados: new Uint8Array(buf) };
  }
  if (!texto && !arq) throw new ErroApi(400, "vazio", "Escreva algo ou mande um arquivo.");
  return db.entrada.create({ data: { texto, area, criadaPor: quem, ...(arq ?? {}) }, select: SEM_ARQUIVO });
}

export const ESQUEMA_TRIAGEM = z.object({
  situacao: z.enum(IDS_SITUACAO).optional(),
  area: z.enum(IDS_AREA).nullish(),
  resultado: z.string().trim().max(1000).nullish(),
  demandaId: z.string().trim().max(40).nullish(),
});

export async function triarEntrada(id: string, d: z.infer<typeof ESQUEMA_TRIAGEM>, quem: string) {
  if (!(await db.entrada.findUnique({ where: { id }, select: { id: true } }))) throw new ErroApi(404, "nao_encontrado", "Item da Entrada não encontrado.");
  if (d.demandaId && !(await db.demanda.findUnique({ where: { id: d.demandaId }, select: { id: true } })))
    throw new ErroApi(400, "invalido", "Demanda não encontrada.");
  return db.entrada.update({
    where: { id },
    data: {
      ...(d.situacao ? { situacao: d.situacao } : {}),
      ...(d.area !== undefined ? { area: d.area || null } : {}),
      ...(d.resultado !== undefined ? { resultado: d.resultado || null } : {}),
      ...(d.demandaId !== undefined ? { demandaId: d.demandaId || null } : {}),
      ...(d.demandaId && !d.situacao ? { situacao: "VIROU_TAREFA" } : {}),
      triadaPor: quem,
    },
    select: SEM_ARQUIVO,
  });
}

export const entradaParaApi = (e: Awaited<ReturnType<typeof criarEntrada>>) => ({
  ...e,
  arquivo: e.arquivoNome ? { nome: e.arquivoNome, tipo: e.arquivoTipo, tamanho: e.arquivoTamanho, url: `/api/v1/entradas/${e.id}/arquivo` } : null,
  arquivoNome: undefined, arquivoTipo: undefined, arquivoExt: undefined, arquivoTamanho: undefined,
});

// ------------------------------------------------------- financeiro pessoal

export const ESQUEMA_LANCAMENTO = z.object({
  tipo: z.enum(["ENTRADA", "SAIDA"]),
  descricao: z.string().trim().min(1, "Diga o que é.").max(160),
  categoria: z.string().trim().min(1).max(60).default("Outros"),
  valor: z.number().int("Valor em centavos.").positive("Valor maior que zero.").max(100_000_000),
  vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Vencimento no formato AAAA-MM-DD."),
  pago: z.boolean().optional(),
});
export const ESQUEMA_LANCAMENTO_EDITAR = ESQUEMA_LANCAMENTO.partial();

export async function criarLancamento(d: z.infer<typeof ESQUEMA_LANCAMENTO>, quem: string) {
  return db.lancamentoPessoal.create({
    data: { tipo: d.tipo, descricao: d.descricao, categoria: d.categoria, valor: d.valor, vencimento: dia(d.vencimento), pagoEm: d.pago ? new Date() : null, criadoPor: quem },
  });
}

export async function editarLancamento(id: string, d: z.infer<typeof ESQUEMA_LANCAMENTO_EDITAR>) {
  if (!(await db.lancamentoPessoal.findUnique({ where: { id }, select: { id: true } }))) throw new ErroApi(404, "nao_encontrado", "Lançamento não encontrado.");
  return db.lancamentoPessoal.update({
    where: { id },
    data: {
      ...(d.tipo ? { tipo: d.tipo } : {}),
      ...(d.descricao ? { descricao: d.descricao } : {}),
      ...(d.categoria ? { categoria: d.categoria } : {}),
      ...(d.valor ? { valor: d.valor } : {}),
      ...(d.vencimento ? { vencimento: dia(d.vencimento) } : {}),
      ...(d.pago !== undefined ? { pagoEm: d.pago ? new Date() : null } : {}),
    },
  });
}

/** Dashboard pessoal do mês "AAAA-MM". */
export async function resumoPessoal(mes: string) {
  const { inicio, fim } = limitesMes(mes);
  const hojeD = dia(isoDia());
  const [doMes, pendentes] = await Promise.all([
    db.lancamentoPessoal.findMany({ where: { vencimento: { gte: inicio, lte: fim } }, orderBy: { vencimento: "asc" } }),
    db.lancamentoPessoal.findMany({ where: { tipo: "SAIDA", pagoEm: null }, orderBy: { vencimento: "asc" } }),
  ]);
  const soma = (l: { valor: number }[]) => l.reduce((s, x) => s + x.valor, 0);
  const pagos = doMes.filter((l) => l.pagoEm);
  const entrou = soma(pagos.filter((l) => l.tipo === "ENTRADA"));
  const saiu = soma(pagos.filter((l) => l.tipo === "SAIDA"));
  const aPagarMes = pendentes.filter((l) => l.vencimento >= inicio && l.vencimento <= fim);
  const atrasadas = pendentes.filter((l) => l.vencimento < hojeD);
  const cat: Record<string, number> = {};
  for (const l of doMes.filter((l) => l.tipo === "SAIDA")) cat[l.categoria] = (cat[l.categoria] ?? 0) + l.valor;
  // só o que já saiu (pago), para bater com o "Saiu" do Dinheiro
  const catPago: Record<string, number> = {};
  for (const l of pagos.filter((l) => l.tipo === "SAIDA")) catPago[l.categoria] = (catPago[l.categoria] ?? 0) + l.valor;
  return {
    mes, entrou, saiu, sobrou: entrou - saiu,
    aPagar: soma(aPagarMes), aPagarQuantas: aPagarMes.length,
    atrasado: soma(atrasadas), atrasadoQuantas: atrasadas.length,
    aReceber: soma(doMes.filter((l) => l.tipo === "ENTRADA" && !l.pagoEm)),
    porCategoria: Object.entries(cat).map(([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor),
    porCategoriaPago: Object.entries(catPago).map(([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor),
    proximas: pendentes.slice(0, 8),
    lancamentos: doMes,
  };
}

export const CATEGORIAS = CATEGORIAS_PESSOAIS;

/** Números do menu: leve, roda em toda página. */
export async function contagensCentral() {
  const [titular, pausados, todas, novas] = await Promise.all([
    responsavelPadrao(),
    lerPausados(),
    db.demanda.findMany({
      where: { status: { in: [...ABERTAS] } },
      select: { titulo: true, descricao: true, clienteId: true, projetoId: true, area: true, frente: true, motivoDona: true, oQueFazer: true, link: true, responsavel: true, criadaPor: true, status: true },
      take: 1000,
    }),
    db.entrada.count({ where: { situacao: { in: ["NOVA", "EM_TRIAGEM"] } } }),
  ]);
  const abertas = todas.filter((d) => !foraDaTela(d, pausados));
  const precisa = abertas.filter((d) => mesmaPessoa(d.responsavel, titular) && !mesmaPessoa(d.criadaPor, titular)).length;
  const porArea = Object.fromEntries(AREAS.map((a) => [a.id, 0])) as Record<Area, number>;
  const porFrente: Record<string, number> = {};
  for (const d of abertas) {
    const a = areaDe(d);
    if (a) porArea[a]++;
    const f = frenteDe(d);
    if (a && f) porFrente[`${a}/${f}`] = (porFrente[`${a}/${f}`] ?? 0) + 1;
  }
  const trabalhando = EQUIPE.filter((nome) => abertas.some((d) => d.status === "FAZENDO" && mesmaPessoa(d.responsavel, nome))).length;
  return { precisa, entradas: novas, porArea, porFrente, trabalhando };
}

export const areaDoSlug = (s: string): Area | null => {
  let t = s;
  try {
    t = decodeURIComponent(s);
  } catch {}
  const k = sem(t);
  return AREAS.find((a) => a.slug === k || sem(a.id) === k || sem(a.nome) === k)?.id ?? null;
};

/** Entrou e saiu (pago) nos últimos meses, para o gráfico do pessoal. */
export async function historicoPessoal(meses: number, ate: string) {
  const comps = Array.from({ length: meses }, (_, i) => somarMeses(ate, i - meses + 1));
  const { inicio } = limitesMes(comps[0]);
  const { fim } = limitesMes(ate);
  const ls = await db.lancamentoPessoal.findMany({ where: { vencimento: { gte: inicio, lte: fim }, pagoEm: { not: null } }, select: { tipo: true, valor: true, vencimento: true } });
  return comps.map((comp) => {
    const doMes = ls.filter((l) => isoDia(l.vencimento).startsWith(comp));
    return {
      comp,
      entrou: doMes.filter((l) => l.tipo === "ENTRADA").reduce((s, l) => s + l.valor, 0),
      saiu: doMes.filter((l) => l.tipo === "SAIDA").reduce((s, l) => s + l.valor, 0),
    };
  });
}
