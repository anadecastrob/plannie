import "server-only";

import { z } from "zod";

import { mesmaPessoa } from "@/lib/central";
import { IDS_AREA } from "@/lib/central-tipos";
import { db } from "@/lib/db";
import { atualizarDemanda, criarDemanda, responsavelPadrao } from "@/lib/demandas";
import { diaDaSemana, diasDe, parteEtapa, segundaDe, sessoesEsperadas } from "@/lib/etapas-semana";
import { eventosEntre } from "@/lib/planner";
import { agoraSP, ICONES_META, somarDiasIso, TONS } from "@/lib/planner-tipos";
import { ABERTAS } from "@/lib/rotulos";

/**
 * Planos: metas (em etapas ou por um número) e a revisão da semana.
 * A próxima etapa única de cada meta vira uma demanda de hoje na área da meta
 * (nunca mais de uma aberta); as etapas da semana entram nos dias escolhidos.
 */

const TEXTO_ETAPA = z.string().trim().min(1).max(120);
const DIAS = z.array(z.number().int().min(0).max(6)).max(7);

export const ESQUEMA_META = z
  .object({
    nome: z.string().trim().min(1, "Dê um nome para a meta.").max(80),
    porque: z.string().trim().max(200).nullish(),
    icone: z.enum(ICONES_META).default("flag"),
    area: z.enum(IDS_AREA).default("Pessoal"),
    prazo: z.string().regex(/^\d{4}-\d{2}$/, "Escolha mês e ano.").nullish(),
    medida: z.enum(["etapas", "numero"]),
    /** Texto (etapa única) ou { texto, dias } (etapa da semana, dias 0 = domingo … 6 = sábado). */
    etapas: z
      .array(z.union([TEXTO_ETAPA.transform((texto) => ({ texto, dias: [] as number[] })), z.object({ texto: TEXTO_ETAPA, dias: DIAS.default([]) })]))
      .max(20, "No máximo 20 etapas.")
      .default([]),
    atual: z.number().min(0).max(1e12).default(0),
    alvo: z.number().positive("O alvo precisa ser maior que zero.").max(1e12).nullish(),
    unidade: z.string().trim().max(20).nullish(),
    tom: z.enum(TONS).default("ceu"),
    levarAoHoje: z.boolean().default(true),
  })
  .refine((m) => m.medida !== "etapas" || m.etapas.length > 0, { message: "Escreva pelo menos uma etapa.", path: ["etapas"] })
  .refine((m) => m.medida !== "numero" || !!m.alvo, { message: "Diga o alvo.", path: ["alvo"] });

export type MetaTela = Awaited<ReturnType<typeof carregarMetas>>[number];

/** Progresso: número atual / alvo, ou a média das etapas (a da semana conta pelas sessões até o prazo). */
export const pctMeta = (m: { medida: string; atual: number; alvo: number | null; etapas: { feita: boolean; dias: number[]; sessoes: number; esperadas: number }[] }) =>
  m.medida === "numero" ? Math.round(Math.min(1, m.alvo ? m.atual / m.alvo : 0) * 100) : m.etapas.length ? Math.round((m.etapas.reduce((a, e) => a + parteEtapa(e), 0) / m.etapas.length) * 100) : 0;

/** Desde quando a etapa conta como da semana (a data gravada ou o dia em que foi criada). */
const desdeDe = (e: { semanalDesde: string | null; criadoEm: Date }) => e.semanalDesde ?? agoraSP(e.criadoEm).iso;

export async function carregarMetas() {
  const metas = await db.meta.findMany({
    where: { ativa: true },
    orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }],
    include: { etapas: { orderBy: { ordem: "asc" }, include: { sessoes: { select: { dia: true } } } } },
  });
  const ligadas = metas.flatMap((m) => m.etapas.filter((e) => e.demandaId && !e.feita).map((e) => e.demandaId!));
  const demandas = new Map((await db.demanda.findMany({ where: { id: { in: ligadas } }, select: { id: true, prazo: true, status: true } })).map((d) => [d.id, d]));
  const hoje = agoraSP().iso;
  const seg = segundaDe(hoje);
  return metas.map((m) => {
    const etapas = m.etapas.map((e) => {
      const dias = diasDe(e.diasSemana);
      const d = e.demandaId && !e.feita ? demandas.get(e.demandaId) : undefined;
      const aberta = !!d && (ABERTAS as readonly string[]).includes(d.status);
      const p = aberta ? (d!.prazo?.toISOString().slice(0, 10) ?? null) : null;
      const sessoes = dias.length ? e.sessoes.length : 0;
      return {
        id: e.id,
        texto: e.texto,
        feita: e.feita,
        noHoje: aberta && (!p || p <= hoje),
        amanha: !!p && p > hoje,
        /** Etapa da semana: dias escolhidos (vazio = etapa única). */
        dias,
        sessoes,
        esperadas: dias.length ? sessoesEsperadas(dias.length, desdeDe(e), m.prazo) : 0,
        /** Sessões desta semana (segunda a domingo) e se já fez hoje. */
        naSemana: dias.length ? e.sessoes.filter((s) => s.dia >= seg && s.dia <= hoje).length : 0,
        feitaHoje: dias.length ? e.sessoes.some((s) => s.dia === hoje) : false,
      };
    });
    return {
      id: m.id,
      nome: m.nome,
      porque: m.porque,
      icone: m.icone,
      area: m.area,
      prazo: m.prazo,
      medida: m.medida,
      atual: m.atual,
      alvo: m.alvo,
      unidade: m.unidade,
      tom: m.tom,
      levarAoHoje: m.levarAoHoje,
      pct: pctMeta({ ...m, etapas }),
      etapas,
    };
  });
}

/**
 * Confere as demandas das etapas e manda para o Hoje:
 * - etapas únicas: só a próxima, uma por vez (feita hoje, a seguinte entra amanhã);
 * - etapas da semana: nos dias escolhidos, até bater a conta da semana.
 * Pode rodar várias vezes.
 */
export async function sincronizarMetas() {
  const hoje = agoraSP().iso;
  const seg = segundaDe(hoje);
  const dow = diaDaSemana(hoje);
  const metas = await db.meta.findMany({ where: { ativa: true, medida: "etapas" }, include: { etapas: { orderBy: { ordem: "asc" }, include: { sessoes: { where: { dia: { gte: seg } }, select: { dia: true } } } } } });
  const titular = await responsavelPadrao();
  for (const m of metas) {
    const ligadas = m.etapas.filter((e) => e.demandaId && !e.feita);
    const ds = ligadas.length ? await db.demanda.findMany({ where: { id: { in: ligadas.map((e) => e.demandaId!) } }, select: { id: true, status: true, concluidaEm: true, prazo: true } }) : [];
    for (const e of ligadas) {
      const d = ds.find((x) => x.id === e.demandaId);
      if (!d || d.status === "CANCELADA") {
        await db.etapaMeta.update({ where: { id: e.id }, data: { demandaId: null } });
        e.demandaId = null;
      } else if (d.status === "FEITA") {
        const feitaEm = d.concluidaEm ?? new Date();
        if (e.diasSemana) {
          // etapa da semana: a tarefa feita vira uma sessão do dia (a ligação fica, para desfazer)
          const dia = agoraSP(feitaEm).iso;
          await db.sessaoEtapa.upsert({ where: { etapaId_dia: { etapaId: e.id, dia } }, create: { etapaId: e.id, dia, demandaId: d.id }, update: {} });
          if (dia >= seg && !e.sessoes.some((s) => s.dia === dia)) e.sessoes.push({ dia });
        } else {
          await db.etapaMeta.update({ where: { id: e.id }, data: { feita: true, feitaEm } });
          e.feita = true;
          e.feitaEm = feitaEm;
        }
      }
    }

    // etapas da semana
    for (const e of m.etapas.filter((x) => x.diasSemana)) {
      const dias = diasDe(e.diasSemana);
      const d = e.demandaId ? ds.find((x) => x.id === e.demandaId) : undefined;
      const aberta = !!d && d.status !== "FEITA" && d.status !== "CANCELADA";
      const bateu = e.sessoes.length >= dias.length;
      const fezHoje = e.sessoes.some((s) => s.dia === hoje);
      if (!m.levarAoHoje) continue;
      if (bateu) {
        // a conta da semana fechou: a tarefa que sobrou de outro dia sai do Hoje
        if (aberta && d!.prazo && d!.prazo.toISOString().slice(0, 10) < hoje) {
          await db.demanda.updateMany({ where: { id: d!.id, status: { notIn: ["FEITA", "CANCELADA"] } }, data: { status: "CANCELADA" } });
          await db.etapaMeta.update({ where: { id: e.id }, data: { demandaId: null } });
        }
        continue;
      }
      if (!dias.includes(dow) || fezHoje) continue;
      if (aberta) {
        // ficou de um dia anterior: passa para hoje em vez de criar outra
        if (d!.prazo && d!.prazo.toISOString().slice(0, 10) < hoje) await atualizarDemanda(d!.id, { prazo: hoje }, titular);
        continue;
      }
      const nova = await criarDemanda({ titulo: e.texto.slice(0, 160), descricao: `Etapa da semana da meta “${m.nome}” (Planos).`, prazo: hoje, area: m.area as "Pessoal", responsavel: titular }, titular);
      const r = await db.etapaMeta.updateMany({ where: { id: e.id, demandaId: e.demandaId }, data: { demandaId: nova.id } });
      if (r.count === 0) await db.demanda.delete({ where: { id: nova.id } }); // outra aba já mandou
    }

    // etapas únicas, uma por vez
    const unicas = m.etapas.filter((x) => !x.diasSemana);
    if (!m.levarAoHoje) continue;
    if (unicas.some((e) => !e.feita && e.demandaId)) continue;
    const prox = unicas.find((e) => !e.feita);
    if (!prox) continue;
    // quando uma etapa foi feita hoje, a seguinte entra amanhã
    const feitaHoje = unicas.some((e) => e.feita && e.feitaEm && agoraSP(e.feitaEm).iso === hoje);
    const nova = await criarDemanda(
      { titulo: prox.texto.slice(0, 160), descricao: `Etapa da meta “${m.nome}” (Planos).`, prazo: feitaHoje ? somarDiasIso(hoje, 1) : hoje, area: m.area as "Pessoal", responsavel: titular },
      titular, // criada em nome dela: é tarefa dela, não pedido da equipe (fica fora do "Precisa de mim")
    );
    const r = await db.etapaMeta.updateMany({ where: { id: prox.id, demandaId: null }, data: { demandaId: nova.id } });
    if (r.count === 0) await db.demanda.delete({ where: { id: nova.id } }); // outra aba já mandou
  }
}

// ------------------------------------------------------------ revisão

/** Semana revisada: no sábado e no domingo, a semana atual; nos outros dias, a anterior. Devolve a segunda-feira. */
export function semanaRevisada(hoje = agoraSP().iso) {
  const dow = new Date(`${hoje}T12:00:00Z`).getUTCDay();
  const seg = somarDiasIso(hoje, dow === 0 ? -6 : 1 - dow);
  return dow === 0 || dow === 6 ? seg : somarDiasIso(seg, -7);
}

export type Respostas = {
  /** Só existe na resposta para a dona: o texto vive no Diário, nunca em RevisaoSemana. */
  deuCerto?: string;
  diarioId?: string;
  /** Rascunho do caderno (passo 2): guardado só para a dona e devolvido só a ela. */
  caderno?: string;
  enviadosEntrada?: number;
  porque?: string;
  tres?: { id: string | null; titulo: string }[];
};

/** Campos que não saem de RevisaoSemana para quem não é a dona. */
const PRIVADOS_REVISAO = ["deuCerto", "diarioId", "caderno"] as const;

export function semPrivados(r: Respostas): Respostas {
  const c = { ...r };
  for (const k of PRIVADOS_REVISAO) delete c[k];
  return c;
}

export const prefixoDeuCerto = (semana: string) => `Semana de ${semana.slice(8, 10)}/${semana.slice(5, 7)}, o que deu certo: `;

export function lerRespostas(json: string | null | undefined): Respostas {
  try {
    const r = JSON.parse(json || "{}");
    return r && typeof r === "object" ? r : {};
  } catch {
    return {};
  }
}

/**
 * Progresso da revisão. Quem não é a dona recebe as respostas sem "O que deu certo?",
 * sem o id do Diário e sem o rascunho do caderno. Para a dona, o texto vem do próprio Diário.
 */
export async function progressoRevisao(semana = semanaRevisada(), dona = false) {
  const r = await db.revisaoSemana.findUnique({ where: { semana } });
  const todas = lerRespostas(r?.respostas);
  const respostas = semPrivados(todas);
  if (dona) {
    if (todas.caderno) respostas.caderno = todas.caderno;
    const diario = todas.diarioId ? await db.entradaDiario.findUnique({ where: { id: todas.diarioId } }) : null;
    if (diario) {
      respostas.diarioId = diario.id;
      const pre = prefixoDeuCerto(semana);
      respostas.deuCerto = diario.texto.startsWith(pre) ? diario.texto.slice(pre.length) : diario.texto;
    }
  }
  return { semana, passo: r?.passo ?? 0, concluida: !!r?.concluidaEm, respostas };
}

export async function dadosRevisao(dona = false) {
  const hoje = agoraSP().iso;
  const seg = semanaRevisada(hoje);
  const dom = somarDiasIso(seg, 6);
  const dias = Array.from({ length: 7 }, (_, i) => somarDiasIso(seg, i));
  const desde = somarDiasIso(dom, -83);
  const titular = await responsavelPadrao();
  const ini = new Date(`${seg}T03:00:00.000Z`);
  const fim = new Date(`${somarDiasIso(dom, 1)}T03:00:00.000Z`);
  const [habitos, focos, feitas, abertas, prog, metas, contas] = await Promise.all([
    // hábitos são só da dona: outra conta não recebe nomes, marcações nem constância
    dona ? db.habito.findMany({ where: { ativo: true }, orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }], include: { marcacoes: { where: { dia: { gte: desde, lte: dom } } } } }) : Promise.resolve([]),
    db.sessaoFoco.count({ where: { dia: { gte: seg, lte: dom }, ...(dona ? {} : { habitoId: null }) } }),
    db.demanda.findMany({ where: { status: "FEITA", concluidaEm: { gte: ini, lt: fim } }, select: { responsavel: true } }),
    db.demanda.findMany({ where: { status: { in: [...ABERTAS] } }, select: { id: true, titulo: true, prazo: true, area: true, responsavel: true }, orderBy: [{ prazo: "asc" }, { criadoEm: "asc" }], take: 400 }),
    progressoRevisao(seg, dona),
    carregarMetas(),
    eventosEntre(hoje, somarDiasIso(hoje, 7)),
  ]);
  const feitoEm = (h: (typeof habitos)[number], d: string) => (h.marcacoes.find((m) => m.dia === d)?.valor ?? 0) >= h.meta;
  const porHabito = habitos.map((h) => ({ id: h.id, nome: h.nome, icone: h.icone, tom: h.tom, feitos: dias.filter((d) => feitoEm(h, d)).length }));
  const marcacoes = porHabito.reduce((a, h) => a + h.feitos, 0);
  const possiveis = habitos.length * 7;
  const constancia = Array.from({ length: 84 }, (_, i) => {
    const d = somarDiasIso(desde, i);
    // 5 níveis pela parte dos hábitos feitos no dia (0 a 4)
    const n = habitos.filter((h) => feitoEm(h, d)).length;
    return habitos.length ? Math.min(4, Math.ceil((n / habitos.length) * 4)) : 0;
  });
  const daTitular = abertas.filter((d) => mesmaPessoa(d.responsavel, titular));
  const domMs = new Date(`${dom}T12:00:00Z`).getTime();
  const ficou = daTitular.filter((d) => d.prazo && d.prazo.getTime() <= domMs).slice(0, 12);
  const candidatas = daTitular.slice(0, 30);
  const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
  return {
    hoje,
    semana: { de: seg, ate: dom },
    habitos: porHabito,
    marcacoes,
    possiveis,
    pct: possiveis ? Math.round((marcacoes / possiveis) * 100) : 0,
    focos,
    tarefas: feitas.filter((d) => mesmaPessoa(d.responsavel, titular)).length,
    constancia,
    ficou: ficou.map((d) => ({ id: d.id, titulo: d.titulo, prazo: iso(d.prazo), area: d.area })),
    candidatas: candidatas.map((d) => ({ id: d.id, titulo: d.titulo, prazo: iso(d.prazo) })),
    metas: metas.map((m) => ({ id: m.id, nome: m.nome, pct: m.pct, tom: m.tom, medida: m.medida, atual: m.atual, alvo: m.alvo, unidade: m.unidade })),
    contas: contas.filter((e) => e.tipo === "conta" && !e.feito).map((e) => ({ id: e.id, titulo: e.titulo, dia: e.dia, href: e.href, area: e.area })),
    progresso: prog,
    /** A dona vê e escreve "O que deu certo?" (vai para o Diário dela). */
    dona,
  };
}
export type DadosRevisao = Awaited<ReturnType<typeof dadosRevisao>>;
