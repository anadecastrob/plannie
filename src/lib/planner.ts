import "server-only";

import { z } from "zod";

import { carregarCentral, mesmaPessoa, rotuloRede } from "@/lib/central";
import { IDS_AREA } from "@/lib/central-tipos";
import { lerPausados } from "@/lib/pausados";
import { foraDaTela, marcaPausada } from "@/lib/recursos";
import { postsEntre } from "@/lib/conteudo";
import { dia, isoDia } from "@/lib/datas";
import { db } from "@/lib/db";
import { podeGastar } from "@/lib/financas-pessoais";
import { ehDona } from "@/lib/dona";
import { notasFixadas } from "@/lib/notas";
import { humorEntre } from "@/lib/pixels";
import { ABERTAS } from "@/lib/rotulos";
import { agoraSP, AREAS_BLOCO, ICONES_HABITO, somarDiasIso, TONS, type Flor } from "@/lib/planner-tipos";

/**
 * Central: o que as telas novas leem do banco. Tudo que é novo (blocos,
 * hábitos, foco, 3 principais) fica nas tabelas novas ou em campos novos e
 * opcionais da demanda; nada do que já existia muda de significado.
 */

// ------------------------------------------------------------------ esquemas

export const ESQUEMA_BLOCO = z
  .object({
    dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    inicio: z.number().int().min(0).max(24 * 60 - 15),
    fim: z.number().int().min(15).max(24 * 60),
    titulo: z.string().trim().min(1, "Diga o que é o bloco.").max(120),
    area: z.enum(AREAS_BLOCO).nullish(),
    demandaId: z.string().trim().max(40).nullish(),
  })
  .refine((b) => b.fim > b.inicio, { message: "O fim precisa ser depois do início." });

export const ESQUEMA_HABITO = z.object({
  nome: z.string().trim().min(1, "Dê um nome ao hábito.").max(60, "Nome longo demais (até 60 letras)."),
  tipo: z.enum(["check", "tempo", "conta"], { error: "Tipo de hábito inválido." }).default("check"),
  meta: z.number({ error: "Meta inválida." }).int("Meta inválida.").min(1, "A meta é pelo menos 1.").max(600, "Meta alta demais.").default(1),
  icone: z.enum(ICONES_HABITO, { error: "Ícone inválido." }).nullish(),
  tom: z.enum(TONS, { error: "Cor inválida." }).default("broto"),
  detalhe: z.string().trim().max(60, "Detalhe longo demais (até 60 letras).").nullish(),
});

/** Encaixa em 15 min. */
export const encaixar = (min: number) => Math.round(min / 15) * 15;

// ---------------------------------------------------------------------- Hoje

export type HabitoHoje = {
  id: string;
  nome: string;
  tipo: string;
  meta: number;
  icone: string | null;
  tom: string;
  detalhe: string | null;
  valorHoje: number;
  feito: boolean;
  semana: boolean[]; // 7 dias, o último é hoje
  sequencia: number;
  /** v6: hoje foi pulado de propósito ("Pular hoje"). */
  pulado: boolean;
};

const TETO_SEQUENCIA = 1000;

export async function habitosDoDia(hoje: string): Promise<HabitoHoje[]> {
  // rodada 2: a sequência não trava mais em 60 dias (olha até ~2,7 anos para trás)
  const desde = somarDiasIso(hoje, -TETO_SEQUENCIA);
  const habitos = await db.habito.findMany({
    where: { ativo: true },
    orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }],
    include: { marcacoes: { where: { dia: { gte: desde } }, select: { dia: true, valor: true, pulado: true } } },
  });
  return habitos.map((h) => {
    const porDia = new Map(h.marcacoes.map((m) => [m.dia, m.valor]));
    const pulados = new Set(h.marcacoes.filter((m) => m.pulado && m.valor < h.meta).map((m) => m.dia));
    const feitoEm = (d: string) => (porDia.get(d) ?? 0) >= h.meta;
    const semana = Array.from({ length: 7 }, (_, i) => feitoEm(somarDiasIso(hoje, i - 6)));
    // sequência: dias seguidos até hoje (ou até ontem, se hoje ainda não foi).
    // Dia pulado ("Pular hoje") não conta nem quebra: a contagem passa por cima dele.
    let seq = 0;
    let d = feitoEm(hoje) ? hoje : somarDiasIso(hoje, -1);
    for (let passos = 0; passos < TETO_SEQUENCIA && (feitoEm(d) || pulados.has(d)); passos++) {
      if (feitoEm(d)) seq++;
      d = somarDiasIso(d, -1);
    }
    return { id: h.id, nome: h.nome, tipo: h.tipo, meta: h.meta, icone: h.icone, tom: h.tom, detalhe: h.detalhe, valorHoje: porDia.get(hoje) ?? 0, feito: feitoEm(hoje), semana, sequencia: seq, pulado: pulados.has(hoje) };
  });
}

export const floresDe = (hs: HabitoHoje[]): Flor[] => hs.slice(0, 7).map((h) => ({ feito: h.feito, cor: `var(--${h.tom}-bar)`, nome: h.nome }));

export async function carregarHoje(dona = false) {
  const agora = agoraSP();
  const h = agora.iso;
  const [c, pausados] = await Promise.all([carregarCentral(), lerPausados()]);
  const inicioHoje = new Date(`${h}T03:00:00.000Z`);
  const [blocos, habitos, sessoes, notas, humores, gastar, blocosAmanha, posts, destacadas] = await Promise.all([
    db.blocoDia.findMany({ where: { dia: h }, orderBy: { inicio: "asc" } }),
    // hábitos (e o timer ligado a eles) são só da dona
    dona ? habitosDoDia(h) : Promise.resolve([]),
    db.sessaoFoco.findMany({ where: { dia: h, ...(dona ? {} : { habitoId: null }) }, orderBy: { inicio: "asc" } }),
// notas, humor e dinheiro: só a dona
    dona ? notasFixadas() : Promise.resolve([]),
    dona ? humorEntre(somarDiasIso(h, -6), h) : Promise.resolve(new Map<string, { humor: number; nota: string | null }>()),
    dona ? podeGastar() : Promise.resolve(null),
    db.blocoDia.count({ where: { dia: somarDiasIso(h, 1) } }),
    postsEntre(h, h),
    db.demanda.findMany({ where: { destaqueDia: h, destaque: { not: null } }, orderBy: { destaque: "asc" }, select: { id: true, titulo: true, status: true, area: true, destaque: true, clienteId: true, projetoId: true, descricao: true, frente: true } }),
  ]);

  // Para hoje: tarefas da dona que vencem hoje ou atrasaram (as mesmas do "Meu dia")
  const hojeMs = dia(h).getTime();
  const daTitular = c.abertas.filter((d) => mesmaPessoa(d.responsavel, c.titular));
  const paraHoje = daTitular.filter((d) => d.prazo && d.prazo.getTime() <= hojeMs);
  const feitasHojeTitular = (await db.demanda.findMany({ where: { status: "FEITA", concluidaEm: { gte: inicioHoje }, responsavel: { contains: c.titular.split(/\s+/)[0] } }, select: { titulo: true, frente: true, descricao: true } })).filter((d) => !foraDaTela(d, pausados)).length;

  const top3 = destacadas.filter((d) => !foraDaTela(d, pausados)).slice(0, 3).map((d) => ({ id: d.id, titulo: d.titulo, feito: d.status === "FEITA", area: c.abertas.find((x) => x.id === d.id)?.areaFinal ?? d.area }));
  const resto = paraHoje.filter((d) => !top3.some((t) => t.id === d.id)).map((d) => ({ id: d.id, titulo: d.titulo, area: d.areaFinal, atrasada: d.prazo!.getTime() < hojeMs }));

  const postsHoje = posts
    .filter((p) => p.status !== "CANCELADO" && p.publicarEm && !marcaPausada(p.marca, pausados))
    .map((p) => ({
      id: p.id,
      rede: rotuloRede(p.rede),
      hora: p.publicarEm!.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }),
      status: p.status,
    }));

  return {
    agora,
    central: c,
    blocos: blocos.map((b) => ({ id: b.id, inicio: b.inicio, fim: b.fim, titulo: b.titulo, area: b.area, demandaId: b.demandaId })),
    blocosAmanha,
    habitos,
    sessoes: sessoes.map((s) => ({ id: s.id, inicio: s.inicio.toISOString(), minutos: s.minutos, titulo: s.titulo })),
    notas,
    humor: { hoje: humores.get(h)?.humor ?? null, semana: Array.from({ length: 7 }, (_, i) => ({ dia: somarDiasIso(h, i - 6), humor: humores.get(somarDiasIso(h, i - 6))?.humor ?? 0 })) },
    gastar,
    /** Tarefas da dona que podem entrar nas principais: as de hoje e depois as outras. */
    candidatas: [...resto, ...daTitular.filter((d) => !paraHoje.includes(d) && !top3.some((t) => t.id === d.id)).map((d) => ({ id: d.id, titulo: d.titulo, area: d.areaFinal, atrasada: false }))].slice(0, 25),
    paraHoje: { total: paraHoje.length + feitasHojeTitular, feitas: feitasHojeTitular },
    top3,
    resto,
    postsHoje,
  };
}

// --------------------------------------------------------------- calendário

export type EventoCal = {
  id: string;
  tipo: "tarefa" | "post" | "conta";
  dia: string;
  titulo: string;
  href: string;
  feito: boolean;
  atrasado: boolean;
  /** Só tarefas mudam de dia ao arrastar. */
  arrastavel: boolean;
  area: string | null;
};

/** Prazos das demandas, posts e contas a pagar entre dois dias (inclusive). Conta paga sai do calendário. */
export async function eventosEntre(de: string, ate: string): Promise<EventoCal[]> {
  const hoje = isoDia();
  const dona = await ehDona();
  const ini = dia(de);
  const fim = dia(ate);
  const [demandas, posts, despesas, pessoais] = await Promise.all([
    db.demanda.findMany({
      where: { prazo: { gte: ini, lte: fim }, status: { in: [...ABERTAS, "FEITA"] } },
      select: { id: true, titulo: true, prazo: true, status: true, area: true, clienteId: true, projetoId: true, frente: true, descricao: true },
      orderBy: { prazo: "asc" },
      take: 600,
    }),
    postsEntre(de, ate),
    db.despesa.findMany({ where: { status: "PENDENTE", vencimento: { gte: ini, lte: fim } }, select: { id: true, descricao: true, vencimento: true, status: true }, take: 300 }),
    !dona ? Promise.resolve([]) : db.lancamentoPessoal.findMany({ where: { tipo: "SAIDA", pagoEm: null, vencimento: { gte: ini, lte: fim } }, select: { id: true, descricao: true, vencimento: true, pagoEm: true }, take: 300 }),
  ]);
  const pausados = await lerPausados();
  const ev: EventoCal[] = [];
  for (const d of demandas) {
    if (foraDaTela(d, pausados)) continue;
    const iso = isoDia(d.prazo!);
    const feito = d.status === "FEITA";
    ev.push({ id: d.id, tipo: "tarefa", dia: iso, titulo: d.titulo, href: `/demandas/${d.id}`, feito, atrasado: !feito && iso < hoje, arrastavel: !feito, area: d.area ?? (d.clienteId || d.projetoId ? "Empresa" : null) });
  }
  for (const p of posts) {
    if (p.status === "CANCELADO" || !p.publicarEm || marcaPausada(p.marca, pausados)) continue;
    const hora = p.publicarEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
    ev.push({ id: p.id, tipo: "post", dia: isoDia(p.publicarEm), titulo: `${hora} ${rotuloRede(p.rede)} · ${p.titulo}`, href: `/conteudo/posts/${p.id}`, feito: p.status === "POSTADO", atrasado: false, arrastavel: false, area: null });
  }
  for (const d of despesas) {
    const iso = isoDia(d.vencimento);
    ev.push({ id: d.id, tipo: "conta", dia: iso, titulo: d.descricao, href: "/financeiro/pagar", feito: d.status === "PAGA", atrasado: d.status !== "PAGA" && iso < hoje, arrastavel: false, area: "Empresa" });
  }
  for (const l of pessoais) {
    const iso = isoDia(l.vencimento);
    ev.push({ id: l.id, tipo: "conta", dia: iso, titulo: l.descricao, href: "/dinheiro", feito: !!l.pagoEm, atrasado: !l.pagoEm && iso < hoje, arrastavel: false, area: "Pessoal" });
  }
  return ev;
}

/** Tarefas abertas sem prazo, para arrastar a um dia no calendário. */
export async function semData(area?: string | null, limite = 8): Promise<EventoCal[]> {
  const lista = await db.demanda.findMany({
    where: { prazo: null, status: { in: [...ABERTAS] }, ...(area === "Empresa" ? { OR: [{ area: "Empresa" }, { area: null, clienteId: { not: null } }, { area: null, projetoId: { not: null } }] } : area ? { area } : {}) },
    select: { id: true, titulo: true, area: true, clienteId: true, projetoId: true, frente: true, descricao: true },
    orderBy: { criadoEm: "desc" },
    take: 300,
  });
  const pausados = await lerPausados();
  return lista.filter((d) => !foraDaTela(d, pausados)).slice(0, limite).map((d) => ({ id: d.id, tipo: "tarefa", dia: "", titulo: d.titulo, href: `/demandas/${d.id}`, feito: false, atrasado: false, arrastavel: true, area: d.area ?? (d.clienteId || d.projetoId ? "Empresa" : null) }));
}

export const ehAreaDemanda = (v: unknown): v is (typeof IDS_AREA)[number] => IDS_AREA.includes(v as (typeof IDS_AREA)[number]);
