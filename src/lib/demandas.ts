import "server-only";

import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { ErroApi } from "@/lib/api";
import {
  competenciaDe,
  dataCurta,
  dia,
  hoje,
  isoDia,
  mesAno,
  somarMeses,
  vencimentoNoMes,
} from "@/lib/datas";
import { IDS_AREA, IDS_MOTIVO, nomeMotivo } from "@/lib/central-tipos";
import { frentesTodas } from "@/lib/empresas";
import { lerPausados } from "@/lib/pausados";
import { foraDaTela } from "@/lib/recursos";
import { db } from "@/lib/db";
import {
  ABERTAS,
  NA_SUA_VEZ,
  PRIORIDADES,
  prioridade,
  STATUS_DEMANDA,
  statusDemanda,
} from "@/lib/rotulos";

/**
 * Demandas do studio: o que fazer, para quem, por quem e até quando.
 * Painel e API passam por aqui, então o histórico (quem mudou o quê) é o
 * mesmo dos dois lados.
 */

const DIA = 86_400_000;
const IDS_STATUS = STATUS_DEMANDA.map((s) => s.id) as [string, ...string[]];
const IDS_PRIO = PRIORIDADES.map((p) => p.id) as [string, ...string[]];

export const VISOES = [
  { id: "hoje", nome: "Hoje", texto: "Vencem hoje ou já passaram do prazo." },
  {
    id: "semana",
    nome: "Semana",
    texto: "Vencem nos próximos 7 dias (e as atrasadas).",
  },
  {
    id: "atrasadas",
    nome: "Atrasadas",
    texto: "Passaram do prazo e estão com você.",
  },
  {
    id: "aguardando",
    nome: "Aguardando cliente",
    texto: "Paradas esperando o cliente.",
  },
  { id: "abertas", nome: "Todas abertas", texto: "Tudo que não foi feito." },
  { id: "feitas", nome: "Feitas", texto: "Concluídas nos últimos 60 dias." },
] as const;
export type Visao = (typeof VISOES)[number]["id"];
export const ehVisao = (v: unknown): v is Visao =>
  VISOES.some((x) => x.id === v);

export function ondeVisao(visao: Visao): Prisma.DemandaWhereInput {
  const h = hoje();
  const vez = { status: { in: [...NA_SUA_VEZ] } };
  switch (visao) {
    case "hoje":
      return { ...vez, prazo: { lte: h } };
    case "semana":
      return { ...vez, prazo: { lte: new Date(h.getTime() + 7 * DIA) } };
    case "atrasadas":
      return { ...vez, prazo: { lt: h } };
    case "aguardando":
      return { status: "AGUARDANDO_CLIENTE" };
    case "feitas":
      return {
        status: "FEITA",
        concluidaEm: { gte: new Date(Date.now() - 60 * DIA) },
      };
    default:
      return { status: { in: [...ABERTAS] } };
  }
}

export const INCLUI_DEMANDA = {
  cliente: { select: { id: true, nome: true } },
  projeto: { select: { id: true, nome: true } },
  recorrente: { select: { id: true, frequencia: true } },
} as const;

/** Prazo primeiro (sem prazo no fim), depois prioridade. Feitas: mais recentes primeiro. */
export function ordenar<
  T extends {
    prazo: Date | null;
    prioridade: string;
    criadoEm: Date;
    concluidaEm?: Date | null;
  },
>(lista: T[], visao?: Visao) {
  if (visao === "feitas")
    return [...lista].sort(
      (a, b) =>
        (b.concluidaEm?.getTime() ?? 0) - (a.concluidaEm?.getTime() ?? 0),
    );
  return [...lista].sort(
    (a, b) =>
      (a.prazo?.getTime() ?? Infinity) - (b.prazo?.getTime() ?? Infinity) ||
      prioridade(b.prioridade).peso - prioridade(a.prioridade).peso ||
      a.criadoEm.getTime() - b.criadoEm.getTime(),
  );
}

export async function listarDemandas(
  f: {
    visao?: Visao;
    clienteId?: string | null;
    projetoId?: string | null;
    responsavel?: string | null;
    status?: string | null;
    q?: string | null;
    limite?: number;
    /** Telas: tira o que está pausado. A API não usa e recebe tudo. */
    semPausados?: boolean;
  } = {},
) {
  const visao = f.visao ?? "abertas";
  const where: Prisma.DemandaWhereInput = {
    ...(f.status ? { status: f.status } : ondeVisao(visao)),
    ...(f.clienteId ? { clienteId: f.clienteId } : {}),
    ...(f.projetoId ? { projetoId: f.projetoId } : {}),
    ...(f.responsavel ? { responsavel: f.responsavel } : {}),
    ...(f.q
      ? {
          OR: [{ titulo: { contains: f.q } }, { descricao: { contains: f.q } }],
        }
      : {}),
  };
  const lista = await db.demanda.findMany({
    where,
    include: INCLUI_DEMANDA,
    take: f.semPausados ? 500 : Math.min(f.limite ?? 300, 500),
    orderBy: visao === "feitas" ? { concluidaEm: "desc" } : { criadoEm: "asc" },
  });
  if (!f.semPausados) return ordenar(lista, visao);
  const pausados = await lerPausados();
  return ordenar(lista.filter((d) => !foraDaTela(d, pausados)), visao).slice(0, f.limite ?? 300);
}

/** Contagem sem o que está pausado (só para as telas). */
async function contarNaTela(where: Prisma.DemandaWhereInput) {
  const [l, pausados] = await Promise.all([db.demanda.findMany({ where, select: { titulo: true, frente: true, descricao: true } }), lerPausados()]);
  return l.filter((d) => !foraDaTela(d, pausados)).length;
}

/** Quantas em cada visão (para as abas e o menu). */
export async function contarVisoes(
  f: { clienteId?: string | null; responsavel?: string | null; semPausados?: boolean } = {},
) {
  const extra = {
    ...(f.clienteId ? { clienteId: f.clienteId } : {}),
    ...(f.responsavel ? { responsavel: f.responsavel } : {}),
  };
  const pares = await Promise.all(
    VISOES.map(
      async (v) =>
        [
          v.id,
          await (f.semPausados ? contarNaTela({ ...ondeVisao(v.id), ...extra }) : db.demanda.count({ where: { ...ondeVisao(v.id), ...extra } })),
        ] as const,
    ),
  );
  return Object.fromEntries(pares) as Record<Visao, number>;
}

export const demandasAtrasadas = () => contarNaTela(ondeVisao("atrasadas"));

// ------------------------------------------------------------ criar e mudar

export const ESQUEMA_DEMANDA = z.object({
  titulo: z.string().trim().min(1, "Diga o que é a demanda.").max(160),
  descricao: z.string().trim().max(4000).nullish(),
  clienteId: z.string().trim().max(40).nullish(),
  projetoId: z.string().trim().max(40).nullish(),
  responsavel: z.string().trim().max(60).nullish(),
  prazo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Prazo no formato AAAA-MM-DD.")
    .nullish(),
  prioridade: z.enum(IDS_PRIO).optional(),
  status: z.enum(IDS_STATUS).optional(),
  // Central (Central)
  area: z.enum(IDS_AREA).nullish(),
  frente: z.string().trim().max(60).nullish(),
  motivoDona: z.enum(IDS_MOTIVO).nullish(),
  oQueFazer: z.string().trim().max(500).nullish(),
  link: z.string().trim().max(1000).regex(/^https?:\/\/\S+$/i, "Link precisa começar com http:// ou https://.").nullish(),
});
export type DadosDemanda = z.infer<typeof ESQUEMA_DEMANDA>;

export class ErroDemanda extends Error {}

/** Para as rotas da API: erro de demanda vira 400/404. */
export const comoErroApi = (e: unknown): never => {
  if (e instanceof ErroDemanda) {
    const nf = /não encontrad/.test(e.message);
    throw new ErroApi(
      nf ? 404 : 400,
      nf ? "nao_encontrado" : "invalido",
      e.message,
    );
  }
  throw e;
};

/** Nome padrão do responsável: quem usa o painel (a dona). */
export async function responsavelPadrao() {
  const u = await db.usuario.findFirst({
    orderBy: { criadoEm: "asc" },
    select: { nome: true },
  });
  return u?.nome ?? "Dona";
}

/** Confere cliente e projeto; o projeto completa o cliente. */
async function vinculos(
  clienteId: string | null | undefined,
  projetoId: string | null | undefined,
) {
  let cliente = clienteId || null;
  const projeto = projetoId || null;
  if (projeto) {
    const p = await db.projeto.findUnique({
      where: { id: projeto },
      select: { clienteId: true },
    });
    if (!p) throw new ErroDemanda("Projeto não encontrado.");
    if (cliente && cliente !== p.clienteId)
      throw new ErroDemanda("Esse projeto é de outro cliente.");
    cliente = p.clienteId;
  }
  if (
    cliente &&
    !(await db.cliente.findUnique({
      where: { id: cliente },
      select: { id: true },
    }))
  )
    throw new ErroDemanda("Cliente não encontrado.");
  return { clienteId: cliente, projetoId: projeto };
}

export async function criarDemanda(
  d: DadosDemanda,
  quem: string,
  extra: { recorrenteId?: string; ocorrencia?: string } = {},
) {
  const v = await vinculos(d.clienteId, d.projetoId);
  const status = d.status ?? "A_FAZER";
  const nova = await db.demanda.create({
    data: {
      titulo: d.titulo,
      descricao: d.descricao || null,
      ...v,
      responsavel: d.responsavel || (await responsavelPadrao()),
      prazo: d.prazo ? dia(d.prazo) : null,
      prioridade: d.prioridade ?? "NORMAL",
      status,
      concluidaEm: status === "FEITA" ? new Date() : null,
      criadaPor: quem,
      area: d.area || null,
      frente: d.frente || null,
      motivoDona: d.motivoDona || null,
      oQueFazer: d.oQueFazer || null,
      link: d.link || null,
      ...extra,
      eventos: {
        create: {
          quem,
          tipo: "CRIOU",
          texto: extra.recorrenteId
            ? "Criada pela recorrência."
            : "Criou a demanda.",
        },
      },
    },
    include: INCLUI_DEMANDA,
  });
  return nova;
}

/** Muda só o que veio e anota cada mudança no histórico. */
export async function atualizarDemanda(
  id: string,
  d: Partial<DadosDemanda>,
  quem: string,
) {
  const antes = await db.demanda.findUnique({
    where: { id },
    include: INCLUI_DEMANDA,
  });
  if (!antes) throw new ErroDemanda("Demanda não encontrada.");
  const dados: Prisma.DemandaUncheckedUpdateInput = {};
  const mudou: string[] = [];

  if (d.titulo !== undefined && d.titulo !== antes.titulo) {
    dados.titulo = d.titulo;
    mudou.push(`título: "${antes.titulo}" → "${d.titulo}"`);
  }
  if (d.descricao !== undefined && (d.descricao || null) !== antes.descricao) {
    dados.descricao = d.descricao || null;
    mudou.push("descrição alterada");
  }
  if (d.clienteId !== undefined || d.projetoId !== undefined) {
    const v = await vinculos(
      d.clienteId !== undefined
        ? d.clienteId
        : d.projetoId
          ? null
          : antes.clienteId,
      d.projetoId !== undefined ? d.projetoId : antes.projetoId,
    );
    if (v.clienteId !== antes.clienteId) {
      const c = v.clienteId
        ? await db.cliente.findUnique({
            where: { id: v.clienteId },
            select: { nome: true },
          })
        : null;
      dados.clienteId = v.clienteId;
      mudou.push(`cliente: ${antes.cliente?.nome ?? "—"} → ${c?.nome ?? "—"}`);
    }
    if (v.projetoId !== antes.projetoId) {
      const p = v.projetoId
        ? await db.projeto.findUnique({
            where: { id: v.projetoId },
            select: { nome: true },
          })
        : null;
      dados.projetoId = v.projetoId;
      mudou.push(`projeto: ${antes.projeto?.nome ?? "—"} → ${p?.nome ?? "—"}`);
    }
  }
  if (
    d.responsavel !== undefined &&
    d.responsavel &&
    d.responsavel !== antes.responsavel
  ) {
    dados.responsavel = d.responsavel;
    mudou.push(`responsável: ${antes.responsavel} → ${d.responsavel}`);
  }
  if (d.prazo !== undefined) {
    const novo = d.prazo ? dia(d.prazo) : null;
    if ((novo?.getTime() ?? null) !== (antes.prazo?.getTime() ?? null)) {
      dados.prazo = novo;
      mudou.push(
        `prazo: ${antes.prazo ? dataCurta(antes.prazo) : "sem prazo"} → ${novo ? dataCurta(novo) : "sem prazo"}`,
      );
    }
  }
  if (d.prioridade !== undefined && d.prioridade !== antes.prioridade) {
    dados.prioridade = d.prioridade;
    mudou.push(
      `prioridade: ${prioridade(antes.prioridade).nome} → ${prioridade(d.prioridade).nome}`,
    );
  }
  if (d.status !== undefined && d.status !== antes.status) {
    dados.status = d.status;
    dados.concluidaEm = d.status === "FEITA" ? new Date() : null;
    mudou.push(
      `situação: ${statusDemanda(antes.status).nome} → ${statusDemanda(d.status).nome}`,
    );
  }
  if (d.area !== undefined && (d.area || null) !== antes.area) {
    dados.area = d.area || null;
    mudou.push(`área: ${antes.area ?? "—"} → ${d.area || "—"}`);
  }
  if (d.frente !== undefined && (d.frente || null) !== antes.frente) {
    dados.frente = d.frente || null;
    mudou.push(`projeto: ${antes.frente ?? "—"} → ${d.frente || "—"}`);
  }
  if (d.motivoDona !== undefined && (d.motivoDona || null) !== antes.motivoDona) {
    dados.motivoDona = d.motivoDona || null;
    mudou.push(`motivo: ${antes.motivoDona ? nomeMotivo(antes.motivoDona) : "—"} → ${d.motivoDona ? nomeMotivo(d.motivoDona) : "—"}`);
  }
  if (d.oQueFazer !== undefined && (d.oQueFazer || null) !== antes.oQueFazer) {
    dados.oQueFazer = d.oQueFazer || null;
    mudou.push("o que fazer alterado");
  }
  if (d.link !== undefined && (d.link || null) !== antes.link) {
    dados.link = d.link || null;
    mudou.push("link alterado");
  }
  if (!mudou.length) return { demanda: antes, mudou };
  const demanda = await db.demanda.update({
    where: { id },
    data: {
      ...dados,
      eventos: { create: { quem, tipo: "MUDOU", texto: mudou.join("; ") } },
    },
    include: INCLUI_DEMANDA,
  });
  return { demanda, mudou };
}

export async function anotarDemanda(id: string, texto: string, quem: string) {
  if (!(await db.demanda.findUnique({ where: { id }, select: { id: true } })))
    throw new ErroDemanda("Demanda não encontrada.");
  const [ev] = await db.$transaction([
    db.demandaEvento.create({
      data: { demandaId: id, quem, tipo: "NOTA", texto },
    }),
    db.demanda.update({ where: { id }, data: { atualizadoEm: new Date() } }),
  ]);
  return ev;
}

// ------------------------------------------------------------ recorrência

type Recorrente = {
  frequencia: string;
  diaSemana: number | null;
  diaMes: number | null;
  inicio: Date;
};

/** Próxima ocorrência a partir de hoje (ou do início, se ainda não começou). */
export function proximaOcorrencia(r: Recorrente, h = hoje()): Date {
  const ref = r.inicio.getTime() > h.getTime() ? dia(isoDia(r.inicio)) : h;
  if (r.frequencia === "MENSAL") {
    const comp = competenciaDe(ref);
    const neste = vencimentoNoMes(comp, r.diaMes ?? 1);
    return neste.getTime() >= ref.getTime()
      ? neste
      : vencimentoNoMes(somarMeses(comp, 1), r.diaMes ?? 1);
  }
  const alvo = r.diaSemana ?? 1; // 1 = segunda
  const noDia = (d: Date) => {
    const iso = d.getUTCDay() || 7;
    return new Date(d.getTime() + ((alvo - iso + 7) % 7) * DIA);
  };
  if (r.frequencia === "QUINZENAL") {
    const base = noDia(dia(isoDia(r.inicio)));
    if (base.getTime() >= ref.getTime()) return base;
    const voltas = Math.ceil((ref.getTime() - base.getTime()) / (14 * DIA));
    return new Date(base.getTime() + voltas * 14 * DIA);
  }
  return noDia(ref);
}

const sufixo = (frequencia: string, d: Date) =>
  frequencia === "MENSAL"
    ? mesAno(isoDia(d).slice(0, 7)).split(" ")[0].toLowerCase()
    : d.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        timeZone: "UTC",
      });

/**
 * Cria as demandas das recorrentes que já entraram na antecedência.
 * Nunca duplica (índice único por recorrente + dia). Roda de hora em hora.
 */
export async function gerarRecorrentes(): Promise<number> {
  const h = hoje();
  const lista = await db.demandaRecorrente.findMany({ where: { ativa: true } });
  let criadas = 0;
  for (const r of lista) {
    const oc = proximaOcorrencia(r, h);
    if (
      oc.getTime() - Math.min(Math.max(r.antecedencia, 0), 27) * DIA >
      h.getTime()
    )
      continue;
    const ocorrencia = isoDia(oc);
    if (
      await db.demanda.findUnique({
        where: { recorrenteId_ocorrencia: { recorrenteId: r.id, ocorrencia } },
        select: { id: true },
      })
    )
      continue;
    try {
      await criarDemanda(
        {
          titulo: `${r.titulo} · ${sufixo(r.frequencia, oc)}`.slice(0, 160),
          descricao: r.descricao,
          clienteId: r.clienteId,
          projetoId: r.projetoId,
          responsavel: r.responsavel,
          prazo: ocorrencia,
          prioridade: r.prioridade as DadosDemanda["prioridade"],
        },
        "Recorrência",
        { recorrenteId: r.id, ocorrencia },
      );
      criadas++;
    } catch {
      /* criada ao mesmo tempo por outra chamada, ou cliente apagado */
    }
  }
  return criadas;
}

export const ESQUEMA_RECORRENTE = z
  .object({
    titulo: z.string().trim().min(1, "Diga o que se repete.").max(140),
    descricao: z.string().trim().max(4000).nullish(),
    clienteId: z.string().trim().max(40).nullish(),
    projetoId: z.string().trim().max(40).nullish(),
    responsavel: z.string().trim().max(60).nullish(),
    prioridade: z.enum(IDS_PRIO).optional(),
    frequencia: z.enum(["SEMANAL", "QUINZENAL", "MENSAL"]),
    diaSemana: z.number().int().min(1).max(7).nullish(),
    diaMes: z.number().int().min(1).max(31).nullish(),
    antecedencia: z.number().int().min(0).max(27).optional(),
    inicio: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullish(),
    ativa: z.boolean().optional(),
  })
  .refine((r) => (r.frequencia === "MENSAL" ? !!r.diaMes : !!r.diaSemana), {
    message:
      "Diga o dia: diaMes (mensal) ou diaSemana 1-7 (semanal e quinzenal).",
  });
export type DadosRecorrente = z.infer<typeof ESQUEMA_RECORRENTE>;

export async function criarRecorrente(d: DadosRecorrente, quem: string) {
  const v = await vinculos(d.clienteId, d.projetoId);
  const r = await db.demandaRecorrente.create({
    data: {
      titulo: d.titulo,
      descricao: d.descricao || null,
      ...v,
      responsavel: d.responsavel || (await responsavelPadrao()),
      prioridade: d.prioridade ?? "NORMAL",
      frequencia: d.frequencia,
      diaSemana: d.frequencia === "MENSAL" ? null : (d.diaSemana ?? 1),
      diaMes: d.frequencia === "MENSAL" ? (d.diaMes ?? 1) : null,
      antecedencia: d.antecedencia ?? 3,
      inicio: d.inicio ? dia(d.inicio) : hoje(),
      ativa: d.ativa ?? true,
      criadaPor: quem,
    },
  });
  await gerarRecorrentes();
  return r;
}

export async function editarRecorrente(id: string, d: DadosRecorrente) {
  const v = await vinculos(d.clienteId, d.projetoId);
  const r = await db.demandaRecorrente.update({
    where: { id },
    data: {
      titulo: d.titulo,
      descricao: d.descricao || null,
      ...v,
      ...(d.responsavel ? { responsavel: d.responsavel } : {}),
      prioridade: d.prioridade ?? "NORMAL",
      frequencia: d.frequencia,
      diaSemana: d.frequencia === "MENSAL" ? null : (d.diaSemana ?? 1),
      diaMes: d.frequencia === "MENSAL" ? (d.diaMes ?? 1) : null,
      antecedencia: d.antecedencia ?? 3,
      ...(d.inicio ? { inicio: dia(d.inicio) } : {}),
      ...(d.ativa !== undefined ? { ativa: d.ativa } : {}),
    },
  });
  await gerarRecorrentes();
  return r;
}

// ------------------------------------------------------------ opções

/** Clientes, projetos e responsáveis para os formulários. */
export async function opcoesDemandas() {
  const [clientes, projetos, usuarios, chaves, freelas] = await Promise.all([
    db.cliente.findMany({
      where: { status: { not: "CANCELADO" } },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true },
    }),
    db.projeto.findMany({
      where: { status: { not: "ENCERRADO" } },
      orderBy: [{ cliente: { nome: "asc" } }, { nome: "asc" }],
      select: { id: true, nome: true, cliente: { select: { nome: true } } },
    }),
    db.usuario.findMany({
      orderBy: { criadoEm: "asc" },
      select: { nome: true },
    }),
    db.chaveApi.findMany({
      where: { ativa: true },
      orderBy: { nome: "asc" },
      select: { nome: true },
    }),
    db.freela.findMany({
      where: { ativo: true },
      orderBy: { nome: "asc" },
      select: { nome: true },
    }),
  ]);
  const responsaveis = [
    ...usuarios.map((u) => ({ nome: u.nome, tipo: "Você" })),
    ...chaves.map((c) => ({ nome: c.nome, tipo: "Agente" })),
    ...freelas.map((f) => ({ nome: f.nome, tipo: "Freela" })),
  ].filter((r, i, l) => l.findIndex((x) => x.nome === r.nome) === i);
  return {
    frentes: await frentesTodas(),
    clientes,
    projetos: projetos.map((p) => ({
      id: p.id,
      nome: `${p.nome} · ${p.cliente.nome}`,
    })),
    responsaveis,
  };
}
