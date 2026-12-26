import "server-only";

import { z } from "zod";

import { db } from "@/lib/db";
import { agoraSP, somarDiasIso } from "@/lib/planner-tipos";

/**
 * Rotinas fixas da manhã e da noite. Cada dia só vira registro quando o
 * primeiro passo é marcado. Constância calma: 14 pontos, sem sequência.
 */

export type TipoRotina = "manha" | "noite";
export const PADRAO: Record<TipoRotina, { nome: string; inicio: string; fim: string }> = {
  manha: { nome: "Manhã", inicio: "06:00", fim: "10:00" },
  noite: { nome: "Noite", inicio: "20:00", fim: "23:59" },
};
export const ehTipoRotina = (v: unknown): v is TipoRotina => v === "manha" || v === "noite";

const HORA = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora no formato HH:MM.");
export const ESQUEMA_ROTINA = z
  .object({
    nome: z.string().trim().min(1, "Dê um nome.").max(40),
    inicio: HORA,
    fim: HORA,
    dias: z.string().regex(/^[0-6]{1,7}$/, "Escolha pelo menos um dia."),
    passos: z
      .array(z.object({ id: z.string().max(40).nullish(), titulo: z.string().trim().min(1, "Passo sem nome.").max(80), minutos: z.number().int().min(1).max(240).nullish() }))
      .max(10, "No máximo 10 passos."),
  })
  .refine((r) => r.inicio < r.fim, { message: "A rotina termina antes de começar.", path: ["fim"] });

const minutosDe = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const lista = (json: string | null | undefined): string[] => {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

/** Cria as duas rotinas (sem passos) se ainda não existem. */
export async function garantirRotinas() {
  const ja = await db.rotina.findMany({ select: { tipo: true } });
  for (const tipo of ["manha", "noite"] as const) {
    if (ja.some((r) => r.tipo === tipo)) continue;
    await db.rotina.upsert({ where: { tipo }, update: {}, create: { tipo, ...PADRAO[tipo] } });
  }
}

/** 2 = feita, 1 = parcial, 0 = vazia */
function estadoDia(passos: string[], feitos: string[], pulados: string[]) {
  const validos = passos.filter((p) => !pulados.includes(p));
  if (!validos.length) return 0;
  const n = validos.filter((p) => feitos.includes(p)).length;
  return n === validos.length ? 2 : n * 2 >= validos.length ? 1 : 0;
}

export async function carregarRotinas() {
  await garantirRotinas();
  const agora = agoraSP();
  const hoje = agora.iso;
  const desde = somarDiasIso(hoje, -14);
  const rotinas = await db.rotina.findMany({ include: { passos: { orderBy: { ordem: "asc" } }, diasFeitos: { where: { dia: { gte: desde } } } } });
  const dow = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
  const r = rotinas
    .filter((x) => ehTipoRotina(x.tipo))
    .sort((a, b) => (a.tipo === "manha" ? -1 : 1) - (b.tipo === "manha" ? -1 : 1))
    .map((x) => {
      const ids = x.passos.map((p) => p.id);
      const dHoje = x.diasFeitos.find((d) => d.dia === hoje);
      const feitos = lista(dHoje?.feitos).filter((id) => ids.includes(id));
      const pulados = lista(dHoje?.pulados).filter((id) => ids.includes(id));
      // 14 dias, de 13 dias atrás até hoje; null = fora dos dias da rotina
      const constancia = Array.from({ length: 14 }, (_, i) => {
        const d = somarDiasIso(hoje, i - 13);
        if (!x.dias.includes(String(dow(d)))) return null;
        const reg = x.diasFeitos.find((z) => z.dia === d);
        return reg ? estadoDia(ids, lista(reg.feitos), lista(reg.pulados)) : 0;
      });
      const ontem = constancia[12];
      const vale = x.dias.includes(String(dow(hoje)));
      const ini = minutosDe(x.inicio);
      const fim = x.fim === "23:59" ? 24 * 60 : minutosDe(x.fim);
      const total = ids.length - pulados.length;
      return {
        id: x.id,
        tipo: x.tipo as TipoRotina,
        nome: x.nome,
        inicio: x.inicio,
        fim: x.fim,
        dias: x.dias,
        passos: x.passos.map((p) => ({ id: p.id, titulo: p.titulo, minutos: p.minutos })),
        feitos,
        pulados,
        total,
        fechadaEm: dHoje?.fechadaEm ? dHoje.fechadaEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : null,
        constancia,
        feitosEm14: constancia.filter((v) => v === 2).length,
        diasEm14: constancia.filter((v) => v !== null).length,
        recomeca: ontem === 0,
        naJanela: vale && ids.length > 0 && agora.minutos >= ini && agora.minutos < fim,
        comecaEm: ini,
        vale,
      };
    });
  const daJanela = r.find((x) => x.naJanela) ?? null;
  // chip do herói: a próxima rotina de hoje (com passos) que ainda vai começar
  const proxima = daJanela ? null : (r.filter((x) => x.vale && x.passos.length && x.comecaEm > agora.minutos).sort((a, b) => a.comecaEm - b.comecaEm)[0] ?? null);
  return { rotinas: r, daJanela, proxima };
}
export type RotinaTela = Awaited<ReturnType<typeof carregarRotinas>>["rotinas"][number];

export { estadoDia, lista as listaIds };
