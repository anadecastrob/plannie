import "server-only";

import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { ErroApi } from "@/lib/api";
import { dia, isoDia } from "@/lib/datas";
import { db } from "@/lib/db";
import { CAMPOS_NUMERO, engajamento, estadoPost, FONTES, FORMATOS, instante, interacoes, MARCAS_CONTEUDO, PASSOS_PADRAO, REDES, STATUS_IDEIA, STATUS_POST, statusIdeia, statusPost, type NumerosPost } from "@/lib/conteudo-tipos";
import { lerPausados } from "@/lib/pausados";
import { marcaPausada, type Pausados } from "@/lib/recursos";
import { criarDemanda, responsavelPadrao } from "@/lib/demandas";
import { apagarArquivos } from "@/lib/midias";

/**
 * Conteúdo: banco de ideias e posts. O painel mostra e organiza; quem publica
 * são os agentes (ou a dona), que avisam aqui. Painel e API passam por este
 * arquivo, então o histórico é o mesmo dos dois lados.
 */

export class ErroConteudo extends Error {}
export const conteudoComoErroApi = (e: unknown): never => {
  if (e instanceof ErroConteudo) {
    const nf = /não encontrad/.test(e.message);
    throw new ErroApi(nf ? 404 : 400, nf ? "nao_encontrado" : "invalido", e.message);
  }
  throw e;
};

const ids = <T extends readonly { id: string }[]>(l: T) => l.map((x) => x.id) as [string, ...string[]];
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const DIA = 86_400_000;

export const INCLUI_POST = {
  midias: { orderBy: [{ capa: "desc" }, { ordem: "asc" }] },
  passos: { orderBy: { ordem: "asc" } },
  ideia: { select: { id: true, titulo: true } },
  numeros: { orderBy: { dia: "desc" }, take: 1 },
} satisfies Prisma.PostInclude;
export type PostCompleto = Prisma.PostGetPayload<{ include: typeof INCLUI_POST }>;

// ------------------------------------------------------------ marcas

export async function marcasUsadas(): Promise<string[]> {
  const [p, i] = await Promise.all([db.post.findMany({ distinct: ["marca"], select: { marca: true } }), db.ideia.findMany({ distinct: ["marca"], where: { marca: { not: null } }, select: { marca: true } })]);
  return [...new Set([...MARCAS_CONTEUDO, ...p.map((x) => x.marca), ...i.map((x) => x.marca!)])];
}
/** "minha marca" e "Minha Marca" são a mesma marca. */
async function marcaCerta(nome: string) {
  return (await marcasUsadas()).find((m) => semAcento(m) === semAcento(nome)) ?? nome.trim();
}

// ------------------------------------------------------------ posts

const texto = (n: number) => z.string().trim().max(n).nullish();
export const ESQUEMA_POST = z.object({
  titulo: z.string().trim().min(1, "Dê um título ao post.").max(160),
  marca: z.string().trim().min(1, "Diga a marca.").max(40),
  rede: z.enum(ids(REDES)),
  conta: texto(80),
  formato: z.enum(ids(FORMATOS)).optional(),
  legenda: texto(6000),
  observacoes: texto(20_000),
  tema: texto(120),
  status: z.enum(ids(STATUS_POST)).optional(),
  /** Dia e hora de São Paulo. */
  dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Dia no formato AAAA-MM-DD.").nullish(),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora no formato HH:MM.").nullish(),
  link: z.string().trim().url("O link precisa começar com https://").max(500).refine((u) => /^https?:\/\//i.test(u), "O link precisa começar com https://").nullish(),
  falha: texto(1000),
  responsavel: texto(60),
  ideiaId: texto(40),
  chaveExterna: texto(190),
  passos: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
});
export type DadosPost = z.infer<typeof ESQUEMA_POST>;

async function conferirIdeia(id: string | null | undefined) {
  if (id && !(await db.ideia.findUnique({ where: { id }, select: { id: true } }))) throw new ErroConteudo("Ideia não encontrada.");
  return id || null;
}

/** Só a dona (no painel) aprova: a chave de um agente não marca APROVADO. */
function conferirAprovacao(status: string | undefined, doPainel: boolean) {
  if (status === "APROVADO" && !doPainel) throw new ErroConteudo("Só a dona aprova, no painel. Deixe em REVISAR e espere.");
}

const statusInicial = (s: string | undefined) => s ?? "RASCUNHO";

export async function criarPost(d: DadosPost, quem: string, doPainel = false) {
  conferirAprovacao(d.status, doPainel);
  if (d.chaveExterna) {
    const ja = await db.post.findUnique({ where: { chaveExterna: d.chaveExterna }, include: INCLUI_POST });
    if (ja) return { post: ja, novo: false };
  }
  const status = statusInicial(d.status);
  const passos = d.passos?.length ? d.passos : PASSOS_PADRAO;
  const post = await db.post.create({
    data: {
      titulo: d.titulo,
      marca: await marcaCerta(d.marca),
      rede: d.rede,
      conta: d.conta || null,
      formato: d.formato ?? "IMAGEM",
      legenda: d.legenda || null,
      observacoes: d.observacoes || null,
      tema: d.tema || null,
      status,
      publicarEm: d.dia ? instante(d.dia, d.hora || "12:00") : null,
      postadoEm: status === "POSTADO" ? (d.dia ? instante(d.dia, d.hora || "12:00") : new Date()) : null,
      link: d.link || null,
      falha: d.falha || null,
      responsavel: d.responsavel || null,
      ideiaId: await conferirIdeia(d.ideiaId),
      chaveExterna: d.chaveExterna || null,
      ...(status === "APROVADO" ? { aprovadoPor: quem, aprovadoEm: new Date() } : {}),
      criadoPor: quem,
      passos: { create: passos.map((t, i) => ({ texto: t, ordem: i })) },
      eventos: { create: { quem, tipo: "CRIOU", texto: `Criou o post em ${statusPost(status).nome}.` } },
    },
    include: INCLUI_POST,
  });
  if (post.ideiaId) await sincronizarIdeia(post.ideiaId, quem);
  return { post, novo: true };
}

const quandoTexto = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "sem data");

export async function atualizarPost(id: string, d: Partial<DadosPost>, quem: string, doPainel = false) {
  const antes = await db.post.findUnique({ where: { id }, include: INCLUI_POST });
  if (!antes) throw new ErroConteudo("Post não encontrado.");
  if (d.status && d.status !== antes.status) conferirAprovacao(d.status, doPainel);
  const dados: Prisma.PostUncheckedUpdateInput = {};
  const mudou: string[] = [];
  const simples = (k: "titulo" | "conta" | "legenda" | "observacoes" | "tema" | "responsavel" | "link" | "falha", nome: string, curto = false) => {
    if (d[k] === undefined) return;
    const novo = d[k] || null;
    if (k === "titulo" && !novo) return;
    if (novo === antes[k]) return;
    (dados as Record<string, unknown>)[k] = novo;
    mudou.push(curto ? `${nome}: ${antes[k] ?? "—"} → ${novo ?? "—"}` : `${nome} alterada`);
  };
  simples("titulo", "título", true);
  simples("legenda", "legenda");
  simples("observacoes", "observação");
  simples("conta", "conta", true);
  simples("tema", "tema", true);
  simples("responsavel", "responsável", true);
  simples("link", "link", true);
  simples("falha", "motivo", true);
  if (d.marca) {
    const m = await marcaCerta(d.marca);
    if (m !== antes.marca) {
      dados.marca = m;
      mudou.push(`marca: ${antes.marca} → ${m}`);
    }
  }
  if (d.rede && d.rede !== antes.rede) {
    dados.rede = d.rede;
    mudou.push(`rede: ${antes.rede} → ${d.rede}`);
  }
  if (d.formato && d.formato !== antes.formato) {
    dados.formato = d.formato;
    mudou.push(`formato: ${antes.formato} → ${d.formato}`);
  }
  if (d.dia !== undefined || d.hora !== undefined) {
    const diaNovo = d.dia !== undefined ? d.dia : antes.publicarEm ? isoDia(antes.publicarEm) : null;
    const horaNova = d.hora ?? (antes.publicarEm ? antes.publicarEm.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "12:00");
    const novo = diaNovo ? instante(diaNovo, horaNova) : null;
    if ((novo?.getTime() ?? null) !== (antes.publicarEm?.getTime() ?? null)) {
      dados.publicarEm = novo;
      mudou.push(`data: ${quandoTexto(antes.publicarEm)} → ${quandoTexto(novo)}`);
    }
  }
  if (d.ideiaId !== undefined && (d.ideiaId || null) !== antes.ideiaId) {
    dados.ideiaId = await conferirIdeia(d.ideiaId);
    mudou.push("ideia ligada");
  }
  if (d.status && d.status !== antes.status) {
    dados.status = d.status;
    mudou.push(`etapa: ${statusPost(antes.status).nome} → ${statusPost(d.status).nome}`);
    if (d.status === "POSTADO") dados.postadoEm = antes.postadoEm ?? new Date();
    else if (antes.status === "POSTADO") dados.postadoEm = null;
    if (d.status === "APROVADO") {
      dados.aprovadoPor = quem;
      dados.aprovadoEm = new Date();
    }
    if (d.status !== "FALHOU" && antes.falha && d.falha === undefined) dados.falha = null;
  }
  // Mudou a legenda de um post já aprovado: a aprovação era da outra versão.
  if (dados.legenda !== undefined && antes.aprovadoEm && !doPainel && antes.status !== "POSTADO") {
    dados.aprovadoEm = null;
    dados.aprovadoPor = null;
    mudou.push("aprovação retirada (a legenda mudou depois)");
    if (antes.status === "APROVADO" && !dados.status) dados.status = "REVISAR";
  }
  if (!mudou.length) return { post: antes, mudou };
  const post = await db.post.update({ where: { id }, data: { ...dados, eventos: { create: { quem, tipo: "MUDOU", texto: mudou.join("; ").slice(0, 2000) } } }, include: INCLUI_POST });
  if (post.ideiaId) await sincronizarIdeia(post.ideiaId, quem);
  return { post, mudou };
}

/** Um agente mexeu nos arquivos de um post aprovado: a aprovação era da versão anterior. */
export async function retirarAprovacao(postId: string, quem: string, motivo: string) {
  const n = await db.post.updateMany({ where: { id: postId, aprovadoEm: { not: null }, status: { not: "POSTADO" } }, data: { aprovadoEm: null, aprovadoPor: null } });
  if (!n.count) return;
  await db.post.updateMany({ where: { id: postId, status: "APROVADO" }, data: { status: "REVISAR" } });
  await db.conteudoEvento.create({ data: { postId, quem, tipo: "MUDOU", texto: `aprovação retirada (${motivo})` } });
}

export async function anotarPost(id: string, t: string, quem: string) {
  if (!(await db.post.findUnique({ where: { id }, select: { id: true } }))) throw new ErroConteudo("Post não encontrado.");
  return db.conteudoEvento.create({ data: { postId: id, quem, tipo: "NOTA", texto: t } });
}

/** A dona pede ajuste: volta para produção, vira anotação e demanda para quem fez. */
export async function pedirAjuste(id: string, t: string, quem: string, link: string) {
  const p = await db.post.findUnique({ where: { id }, select: { titulo: true, responsavel: true, criadoPor: true, publicarEm: true } });
  if (!p) throw new ErroConteudo("Post não encontrado.");
  await atualizarPost(id, { status: "EM_PRODUCAO" }, quem, true);
  await db.post.update({ where: { id }, data: { aprovadoEm: null, aprovadoPor: null } });
  await anotarPost(id, `Ajuste pedido: ${t}`, quem);
  const dono = p.responsavel || (p.criadoPor !== quem && p.criadoPor !== "Importação" ? p.criadoPor : await responsavelPadrao());
  await criarDemanda({ titulo: `Ajustar post: ${p.titulo}`.slice(0, 160), descricao: `${t}\n\nPost: ${link}`, responsavel: dono, prazo: p.publicarEm ? isoDia(p.publicarEm) : null, prioridade: "ALTA" }, quem);
  return dono;
}

export async function marcarPasso(id: string, passoId: string, feito: boolean, quem: string) {
  const passo = await db.postPasso.findFirst({ where: { id: passoId, postId: id } });
  if (!passo) throw new ErroConteudo("Passo não encontrado.");
  if (passo.feito === feito) return passo;
  const [r] = await db.$transaction([
    db.postPasso.update({ where: { id: passoId }, data: { feito, feitoPor: feito ? quem : null, feitoEm: feito ? new Date() : null } }),
    db.conteudoEvento.create({ data: { postId: id, quem, tipo: "MUDOU", texto: `passo "${passo.texto}": ${feito ? "feito" : "reaberto"}` } }),
  ]);
  return r;
}

export async function apagarPost(id: string) {
  const p = await db.post.findUnique({ where: { id }, include: { midias: { select: { id: true, extensao: true } } } });
  if (!p) throw new ErroConteudo("Post não encontrado.");
  await db.post.delete({ where: { id } });
  await apagarArquivos(p.midias);
}

export async function apagarMidia(id: string, quem: string) {
  const m = await db.midia.findUnique({ where: { id } });
  if (!m) throw new ErroConteudo("Arquivo não encontrado.");
  await db.midia.delete({ where: { id } });
  await apagarArquivos([m]);
  await db.conteudoEvento.create({ data: { postId: m.postId, quem, tipo: "MUDOU", texto: `arquivo removido: ${m.nome}` } });
}

// ------------------------------------------------------------ números

export const ESQUEMA_NUMEROS = z.object({
  dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  ...Object.fromEntries([...CAMPOS_NUMERO.map((c) => c.id), "investido"].map((k) => [k, z.number().int().min(0).max(2_000_000_000).nullish()])),
} as { dia: z.ZodOptional<z.ZodString> } & Record<keyof NumerosPost, z.ZodOptional<z.ZodNullable<z.ZodNumber>>>);

export async function registrarNumeros(postId: string, n: NumerosPost & { dia?: string }, origem: string) {
  const p = await db.post.findUnique({ where: { id: postId }, select: { id: true } });
  if (!p) throw new ErroConteudo("Post não encontrado.");
  const { dia: d, ...resto } = n;
  const dados = Object.fromEntries(Object.entries(resto).filter(([, v]) => v !== null && v !== undefined)) as NumerosPost;
  if (!Object.keys(dados).length) throw new ErroConteudo("Mande pelo menos um número.");
  const quando = dia(d ?? isoDia());
  return db.postNumero.upsert({ where: { postId_dia: { postId, dia: quando } }, update: { ...dados, origem }, create: { postId, dia: quando, ...dados, origem } });
}

export type LinhaDesempenho = { post: PostCompleto; n: NumerosPost; taxa: number | null; inter: number; contraMedia: number | null };

/** Posts publicados com números, e quanto cada um ficou acima da média da mesma marca e rede. */
export async function desempenho(f: { marca?: string | null; rede?: string | null; dias?: number } = {}) {
  const desde = new Date(Date.now() - (f.dias ?? 90) * DIA);
  const posts = await db.post.findMany({ where: { status: "POSTADO", postadoEm: { gte: desde }, ...(f.marca ? { marca: f.marca } : {}), ...(f.rede ? { rede: f.rede } : {}) }, include: INCLUI_POST, orderBy: { postadoEm: "desc" }, take: 400 });
  const com = posts.filter((p) => p.numeros[0]).map((p) => ({ post: p, n: p.numeros[0] as NumerosPost, taxa: engajamento(p.numeros[0]), inter: interacoes(p.numeros[0]) }));
  const grupos = new Map<string, number[]>();
  for (const x of com) {
    if (x.n.visualizacoes === null || x.n.visualizacoes === undefined) continue;
    const k = `${x.post.marca}|${x.post.rede}`;
    grupos.set(k, [...(grupos.get(k) ?? []), x.n.visualizacoes]);
  }
  const linhas: LinhaDesempenho[] = com.map((x) => {
    const g = grupos.get(`${x.post.marca}|${x.post.rede}`) ?? [];
    const media = g.length >= 3 ? g.reduce((a, b) => a + b, 0) / g.length : null;
    return { ...x, contraMedia: media && x.n.visualizacoes ? x.n.visualizacoes / media : null };
  });
  return { linhas, semNumeros: posts.filter((p) => !p.numeros[0]) };
}

// ------------------------------------------------------------ ideias

export const ESQUEMA_IDEIA = z.object({
  titulo: z.string().trim().min(1, "Escreva a ideia.").max(200),
  descricao: texto(8000),
  marca: texto(40),
  rede: z.enum(ids(REDES)).nullish(),
  formato: z.enum(ids(FORMATOS)).nullish(),
  tema: texto(120),
  fonte: z.enum(ids(FONTES)).optional(),
  fonteRef: texto(500),
  status: z.enum(ids(STATUS_IDEIA)).optional(),
  responsavel: texto(60),
  chaveExterna: texto(190),
});
export type DadosIdeia = z.infer<typeof ESQUEMA_IDEIA>;

export async function criarIdeia(d: DadosIdeia, quem: string, fontePadrao = "PAINEL") {
  if (d.chaveExterna) {
    const ja = await db.ideia.findUnique({ where: { chaveExterna: d.chaveExterna } });
    if (ja) return { ideia: ja, nova: false };
  }
  // Mesmo título ainda vivo no banco: devolve a que já existe em vez de duplicar.
  const iguais = await db.ideia.findMany({ where: { status: { not: "DESCARTADA" } }, select: { id: true, titulo: true, marca: true } });
  const marca = d.marca ? await marcaCerta(d.marca) : null;
  const igual = iguais.find((i) => semAcento(i.titulo) === semAcento(d.titulo) && (i.marca ?? null) === marca);
  if (igual) return { ideia: (await db.ideia.findUnique({ where: { id: igual.id } }))!, nova: false };
  const ideia = await db.ideia.create({
    data: { titulo: d.titulo, descricao: d.descricao || null, marca, rede: d.rede || null, formato: d.formato || null, tema: d.tema || null, fonte: d.fonte ?? fontePadrao, fonteRef: d.fonteRef || null, status: d.status ?? "IDEIA", responsavel: d.responsavel || null, chaveExterna: d.chaveExterna || null, criadaPor: quem, eventos: { create: { quem, tipo: "CRIOU", texto: "Colocou no banco de ideias." } } },
  });
  return { ideia, nova: true };
}

export async function atualizarIdeia(id: string, d: Partial<DadosIdeia>, quem: string) {
  const antes = await db.ideia.findUnique({ where: { id } });
  if (!antes) throw new ErroConteudo("Ideia não encontrada.");
  const dados: Prisma.IdeiaUncheckedUpdateInput = {};
  const mudou: string[] = [];
  for (const [k, nome] of [["titulo", "título"], ["descricao", "descrição"], ["tema", "tema"], ["fonteRef", "origem"], ["responsavel", "responsável"], ["rede", "rede"], ["formato", "formato"]] as const) {
    if (d[k] === undefined) continue;
    const novo = d[k] || null;
    if (k === "titulo" && !novo) continue;
    if (novo === antes[k]) continue;
    (dados as Record<string, unknown>)[k] = novo;
    mudou.push(k === "descricao" ? "descrição alterada" : `${nome}: ${antes[k] ?? "—"} → ${novo ?? "—"}`);
  }
  if (d.marca !== undefined) {
    const m = d.marca ? await marcaCerta(d.marca) : null;
    if (m !== antes.marca) {
      dados.marca = m;
      mudou.push(`marca: ${antes.marca ?? "—"} → ${m ?? "—"}`);
    }
  }
  if (d.fonte && d.fonte !== antes.fonte) dados.fonte = d.fonte;
  if (d.status && d.status !== antes.status) {
    dados.status = d.status;
    mudou.push(`${statusIdeia(antes.status).nome} → ${statusIdeia(d.status).nome}`);
  }
  if (!mudou.length && dados.fonte === undefined) return { ideia: antes, mudou };
  const ideia = await db.ideia.update({ where: { id }, data: { ...dados, ...(mudou.length ? { eventos: { create: { quem, tipo: "MUDOU", texto: mudou.join("; ").slice(0, 2000) } } } : {}) } });
  return { ideia, mudou };
}

export async function anotarIdeia(id: string, t: string, quem: string) {
  if (!(await db.ideia.findUnique({ where: { id }, select: { id: true } }))) throw new ErroConteudo("Ideia não encontrada.");
  return db.conteudoEvento.create({ data: { ideiaId: id, quem, tipo: "NOTA", texto: t } });
}

/** Ideia anda com os posts: criou post → Em andamento; todos no ar → Feita. */
async function sincronizarIdeia(id: string, quem: string) {
  const i = await db.ideia.findUnique({ where: { id }, include: { posts: { select: { status: true } } } });
  if (!i || i.status === "DESCARTADA") return;
  const vivos = i.posts.filter((p) => p.status !== "CANCELADO");
  if (!vivos.length) return;
  const alvo = vivos.every((p) => p.status === "POSTADO") ? "FEITA" : "EM_ANDAMENTO";
  if (alvo !== i.status) await atualizarIdeia(id, { status: alvo }, quem);
}

// ------------------------------------------------------------ calendário

/** Segunda-feira da semana de um dia AAAA-MM-DD. */
export function segundaDe(iso: string): string {
  const d = dia(iso);
  return isoDia(new Date(d.getTime() - ((d.getUTCDay() || 7) - 1) * DIA));
}
export const somarDias = (iso: string, n: number) => isoDia(new Date(dia(iso).getTime() + n * DIA));
const inicioDoDia = (iso: string) => instante(iso, "00:00")!;

export async function postsEntre(de: string, ate: string, f: { marca?: string | null; rede?: string | null; responsavel?: string | null } = {}) {
  return db.post.findMany({
    where: { publicarEm: { gte: inicioDoDia(de), lt: inicioDoDia(somarDias(ate, 1)) }, ...(f.marca ? { marca: f.marca } : {}), ...(f.rede ? { rede: f.rede } : {}), ...(f.responsavel ? { responsavel: f.responsavel } : {}) },
    include: INCLUI_POST,
    orderBy: { publicarEm: "asc" },
  });
}

/** O que pede atenção: passou da hora sem confirmação, falhou e esperando revisão. */
export async function atencaoConteudo(pausados?: Pausados) {
  // telas: marcas pausadas não contam. A API chama sem o parâmetro e vê tudo.
  const fora = pausados ? (await marcasUsadas()).filter((m) => marcaPausada(m, pausados)) : [];
  const marca = fora.length ? { marca: { notIn: fora } } : {};
  const agora = Date.now();
  const limite = new Date(agora - 30 * 60_000);
  const [semConfirmacao, falhou, revisar] = await Promise.all([
    db.post.count({ where: { status: { in: ["AGENDADO", "APROVADO"] }, publicarEm: { lt: limite }, ...marca } }),
    db.post.count({ where: { status: "FALHOU", ...marca } }),
    db.post.count({ where: { status: "REVISAR", ...marca } }),
  ]);
  return { semConfirmacao, falhou, revisar, total: semConfirmacao + falhou + revisar };
}

/** Para a API: o post como o agente vê, com os links dos arquivos. */
export function postParaApi(p: PostCompleto, base: string) {
  const e = estadoPost(p, Date.now());
  return {
    ...p,
    dia: p.publicarEm ? isoDia(p.publicarEm) : null,
    hora: p.publicarEm ? p.publicarEm.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : null,
    estado: e.id,
    aprovado: !!p.aprovadoEm,
    naTela: `${base}/conteudo/posts/${p.id}`,
    midias: p.midias.map((m) => ({ id: m.id, nome: m.nome, tipo: m.tipo, tamanho: m.tamanho, ordem: m.ordem, capa: m.capa, alt: m.alt, baixar: `${base}/api/v1/conteudo/midias/${m.id}` })),
    numeros: p.numeros[0] ?? null,
  };
}

/** Marcas, responsáveis e ideias para os formulários das telas (sem as marcas pausadas). */
export async function opcoesConteudo() {
  const [pausados, todas, usuarios, chaves, freelas] = await Promise.all([
    lerPausados(),
    marcasUsadas(),
    db.usuario.findMany({ orderBy: { criadoEm: "asc" }, select: { nome: true } }),
    db.chaveApi.findMany({ where: { ativa: true }, orderBy: { nome: "asc" }, select: { nome: true } }),
    db.freela.findMany({ where: { ativo: true }, orderBy: { nome: "asc" }, select: { nome: true } }),
  ]);
  const responsaveis = [...chaves.map((c) => ({ nome: c.nome, tipo: "Agente" })), ...usuarios.map((u) => ({ nome: u.nome, tipo: "Você" })), ...freelas.map((f) => ({ nome: f.nome, tipo: "Freela" }))].filter((r, i, l) => l.findIndex((x) => x.nome === r.nome) === i);
  const marcas = todas.filter((m) => !marcaPausada(m, pausados));
  return { marcas, responsaveis };
}
