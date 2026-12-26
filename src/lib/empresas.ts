import "server-only";

import { z } from "zod";

import { type Area, FRENTES, IDS_AREA } from "@/lib/central-tipos";
import { dia, isoDia, limitesMes, somarMeses } from "@/lib/datas";
import { db } from "@/lib/db";
import { lerPausados } from "@/lib/pausados";
import { pausaDoProjeto } from "@/lib/recursos";

/**
 * Empresas da Central: os projetos de cada uma
 * (os que nascem em FRENTES + os que você cria) e o fluxo de caixa.
 * O fluxo de caixa é só da dona e fica fora da API dos agentes.
 */

/**
 * Chave para comparar nomes de projeto: sem diferença de maiúscula, acento
 * nem espaços ("Projeto  Exemplo" = "projeto exemplo").
 */
export const chaveNome = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * Projetos de uma área: os fixos (FRENTES) e depois os criados, sem repetir
 * nome pela chaveNome. Entre criados repetidos fica o mais antigo.
 */
async function projetosPorArea() {
  const criados = await db.projetoArea.findMany({ where: { ativo: true }, orderBy: { criadoEm: "asc" } });
  const r = Object.fromEntries(IDS_AREA.map((a) => [a, FRENTES[a].map((nome) => ({ id: null as string | null, nome, descricao: null as string | null }))])) as Record<
    Area,
    { id: string | null; nome: string; descricao: string | null }[]
  >;
  for (const p of criados) {
    const lista = r[p.area as Area];
    if (lista && !lista.some((f) => chaveNome(f.nome) === chaveNome(p.nome))) lista.push({ id: p.id, nome: p.nome, descricao: p.descricao });
  }
  for (const a of IDS_AREA) {
    const fixos = r[a].slice(0, FRENTES[a].length);
    const novos = r[a].slice(FRENTES[a].length).sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
    r[a] = [...fixos, ...novos];
  }
  // projeto pausado sai das listas; continua no banco
  const pausados = await lerPausados();
  for (const a of IDS_AREA)
    r[a] = r[a].filter((p) => {
      const q = pausaDoProjeto(p.nome);
      return !(q && pausados[q]);
    });
  return r;
}

/** Nomes dos projetos de todas as áreas: os fixos primeiro, depois os criados, por nome. */
export async function frentesTodas(): Promise<Record<Area, string[]>> {
  const r = await projetosPorArea();
  return Object.fromEntries(IDS_AREA.map((a) => [a, r[a].map((p) => p.nome)])) as Record<Area, string[]>;
}

/** Projetos de uma área com a descrição (dos criados) e se dá para arquivar. */
export async function projetosDaArea(area: Area) {
  return (await projetosPorArea())[area];
}

export const ESQUEMA_PROJETO_AREA = z.object({
  area: z.enum(IDS_AREA),
  nome: z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1, "Dê um nome para o projeto.").max(60, "Nome curto, até 60 letras.").refine((s) => !s.includes("/"), "Sem barra no nome.")),
  descricao: z.string().trim().max(200).nullish(),
});

// ---------------------------------------------------------------- caixa

/** Áreas com fluxo de caixa próprio (a Pessoal usa Finanças pessoais). */
export const AREAS_COM_CAIXA = ["Empresa"] as const satisfies readonly Area[];
export const temCaixa = (a: string): a is (typeof AREAS_COM_CAIXA)[number] => (AREAS_COM_CAIXA as readonly string[]).includes(a);

/**
 * Teto de um lançamento: R$ 20 milhões (em centavos). Cabe no inteiro de 32
 * bits do Postgres (até R$ 21,4 milhões), caso o painel um dia saia do SQLite.
 */
export const TETO_LANCAMENTO = 2_000_000_000;

/** "2026-02-31" não existe: o dia precisa voltar igual depois de virar data. */
export function diaValido(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [a, me, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a < 2000 || a > 2100) return false;
  const t = new Date(Date.UTC(a, me - 1, d));
  return t.getUTCFullYear() === a && t.getUTCMonth() === me - 1 && t.getUTCDate() === d;
}

export const ESQUEMA_LANCAMENTO_AREA = z.object({
  area: z.enum(AREAS_COM_CAIXA, { error: "Essa área não tem fluxo de caixa aqui: o pessoal fica em Finanças pessoais." }),
  frente: z.string().trim().max(60).nullish(),
  tipo: z.enum(["ENTRADA", "SAIDA"], { error: "Escolha entrada ou saída." }),
  descricao: z.string().trim().min(1, "Escreva o que é.").max(120, "Descrição curta, até 120 letras."),
  valor: z
    .number({ error: "Escreva o valor, por exemplo 1.500,00." })
    .positive("Escreva o valor, por exemplo 1.500,00.")
    .max(TETO_LANCAMENTO, "Valor alto demais: o máximo por lançamento é R$ 20 milhões.")
    .int("Escreva o valor, por exemplo 1.500,00."),
  dia: z.string().refine(diaValido, "Esse dia não existe. Escolha no calendário."),
  realizado: z.boolean().default(false),
});

/** Fluxo de caixa de uma área (e projeto, se vier) no mês, com os últimos 6 meses. */
export async function caixaDaArea(area: Area, comp: string, frente?: string | null) {
  const { inicio, fim } = limitesMes(comp);
  const onde = { area, ...(frente ? { frente } : {}) };
  const lancamentos = await db.lancamentoArea.findMany({ where: { ...onde, dia: { gte: inicio, lte: fim } }, orderBy: [{ dia: "asc" }, { criadoEm: "asc" }] });
  const soma = (tipo: string, realizado?: boolean) =>
    lancamentos.filter((l) => l.tipo === tipo && (realizado === undefined || l.realizado === realizado)).reduce((s, l) => s + l.valor, 0);
  const entrou = soma("ENTRADA", true);
  const saiu = soma("SAIDA", true);
  const aEntrar = soma("ENTRADA", false);
  const aSair = soma("SAIDA", false);

  // saldo acumulado até o fim do mês anterior (só o que já aconteceu)
  const anteriores = await db.lancamentoArea.groupBy({ by: ["tipo"], where: { ...onde, realizado: true, dia: { lt: inicio } }, _sum: { valor: true } });
  const antes = (anteriores.find((a) => a.tipo === "ENTRADA")?._sum.valor ?? 0) - (anteriores.find((a) => a.tipo === "SAIDA")?._sum.valor ?? 0);

  const comps = Array.from({ length: 6 }, (_, i) => somarMeses(comp, i - 5));
  const desde = limitesMes(comps[0]).inicio;
  const hist = await db.lancamentoArea.findMany({ where: { ...onde, realizado: true, dia: { gte: desde, lte: fim } }, select: { tipo: true, valor: true, dia: true } });
  const historico = comps.map((c) => {
    const doMes = hist.filter((h) => isoDia(h.dia).slice(0, 7) === c);
    return {
      comp: c,
      entrou: doMes.filter((h) => h.tipo === "ENTRADA").reduce((s, h) => s + h.valor, 0),
      saiu: doMes.filter((h) => h.tipo === "SAIDA").reduce((s, h) => s + h.valor, 0),
    };
  });

  const porFrente = new Map<string, { entrou: number; saiu: number }>();
  for (const l of lancamentos.filter((l) => l.realizado)) {
    const k = l.frente || "Sem projeto";
    const v = porFrente.get(k) ?? { entrou: 0, saiu: 0 };
    if (l.tipo === "ENTRADA") v.entrou += l.valor;
    else v.saiu += l.valor;
    porFrente.set(k, v);
  }

  return {
    lancamentos: lancamentos.map((l) => ({ id: l.id, tipo: l.tipo, descricao: l.descricao, valor: l.valor, dia: l.dia, frente: l.frente, realizado: l.realizado })),
    entrou,
    saiu,
    aEntrar,
    aSair,
    saldoAntes: antes,
    saldoFim: antes + entrou - saiu,
    previstoFim: antes + entrou - saiu + aEntrar - aSair,
    historico,
    porFrente: [...porFrente.entries()].map(([nome, v]) => ({ nome, ...v })).sort((a, b) => b.entrou + b.saiu - (a.entrou + a.saiu)),
  };
}

export async function criarLancamentoArea(d: z.infer<typeof ESQUEMA_LANCAMENTO_AREA>, autor: string) {
  return db.lancamentoArea.create({
    data: { area: d.area, frente: d.frente || null, tipo: d.tipo, descricao: d.descricao, valor: d.valor, dia: dia(d.dia), realizado: d.realizado, criadoPor: autor },
  });
}
