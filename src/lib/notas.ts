import "server-only";

import { db } from "@/lib/db";

/**
 * Notas: só a dona lê. Pela API um agente cria (POST /api/v1/notas), mas não
 * lista nem abre. As "notas do dia" antigas e os itens da Entrada que "viraram
 * nota" também aparecem; abrir um deles cria a nota ligada (entradaId) e o
 * item continua na Entrada.
 */

export type NotaTela = {
  id: string;
  /** Ainda é só um item da Entrada: vira nota ao abrir. */
  daEntrada: boolean;
  titulo: string;
  texto: string;
  area: string | null;
  fixada: boolean;
  arquivada: boolean;
  demandaId: string | null;
  em: string;
};

export async function lerNotas(): Promise<NotaTela[]> {
  const [notas, itens] = await Promise.all([
    db.nota.findMany({ orderBy: { atualizadoEm: "desc" }, take: 1000 }),
    db.entrada.findMany({
      where: { texto: { not: null }, OR: [{ origem: "nota", situacao: { notIn: ["ARQUIVADA", "VIROU_TAREFA"] } }, { situacao: "VIROU_NOTA" }] },
      orderBy: { criadoEm: "desc" },
      take: 300,
      select: { id: true, texto: true, area: true, criadoEm: true },
    }),
  ]);
  const ligadas = new Set(notas.map((n) => n.entradaId).filter(Boolean));
  return [
    ...notas.map((n) => ({ id: n.id, daEntrada: !!n.entradaId, titulo: n.titulo ?? "", texto: n.texto, area: n.area, fixada: n.fixada, arquivada: !!n.arquivadaEm, demandaId: n.demandaId, em: n.atualizadoEm.toISOString() })),
    ...itens
      .filter((e) => !ligadas.has(e.id))
      .map((e) => ({ id: `e:${e.id}`, daEntrada: true, titulo: "", texto: e.texto ?? "", area: e.area, fixada: false, arquivada: false, demandaId: null, em: e.criadoEm.toISOString() })),
  ].sort((a, b) => (a.em < b.em ? 1 : -1));
}

/** As fixadas, para o Hoje. */
export async function notasFixadas() {
  const l = await db.nota.findMany({ where: { fixada: true, arquivadaEm: null }, orderBy: { atualizadoEm: "desc" }, take: 5, select: { id: true, titulo: true, texto: true, area: true } });
  return l.map((n) => ({ id: n.id, area: n.area, texto: n.titulo || resumoNota(n.texto) || "Nota sem texto" }));
}

export const resumoNota = (t: string, max = 140) => {
  const s = t
    .replace(/\*\*/g, "")
    .replace(/^\s*(?:- )?\[[ x]\]\s*/gim, "")
    .replace(/^\s*- /gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};
