import "server-only";

import { db } from "@/lib/db";
import { agoraSP, somarDiasIso } from "@/lib/planner-tipos";

/** Biblioteca: só a dona, fora da API. As capas são desenhos nossos. */

const CHAVE = "biblioteca";
export type AjustesBiblioteca = { habitoId: string | null; metaAno: number | null };

export async function lerAjustesBiblioteca(): Promise<AjustesBiblioteca> {
  const v = (await db.config.findUnique({ where: { chave: CHAVE } }))?.valor;
  try {
    const j = JSON.parse(v ?? "{}") as Partial<AjustesBiblioteca>;
    return { habitoId: typeof j.habitoId === "string" ? j.habitoId : null, metaAno: typeof j.metaAno === "number" && j.metaAno > 0 ? j.metaAno : null };
  } catch {
    return { habitoId: null, metaAno: null };
  }
}

export async function gravarAjustesBiblioteca(a: AjustesBiblioteca) {
  const valor = JSON.stringify(a);
  await db.config.upsert({ where: { chave: CHAVE }, update: { valor }, create: { chave: CHAVE, valor } });
}

export type LivroTela = {
  id: string;
  titulo: string;
  autor: string | null;
  paginas: number | null;
  paginaAtual: number;
  estado: string;
  tom: string;
  desenho: number;
  comecouEm: string | null;
  terminouEm: string | null;
  ficou: string | null;
  /** Dia previsto para terminar; só depois de 3 dias com registro. */
  previsao: string | null;
  /** Páginas por dia nas últimas 2 semanas (livro aberto); null sem 3 dias de registro. */
  ritmo: number | null;
};

/** Média de páginas por dia das últimas 2 semanas, contando os dias parados desde o primeiro registro. */
export function ritmoLeitura(leituras: { dia: string; paginas: number }[], hoje: string): number | null {
  const desde = somarDiasIso(hoje, -13);
  const recentes = leituras.filter((l) => l.paginas > 0 && l.dia >= desde);
  if (recentes.length < 3) return null;
  const primeiro = recentes.reduce((m, l) => (l.dia < m ? l.dia : m), hoje);
  const dias = Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${primeiro}T12:00:00Z`)) / 86_400_000) + 1;
  return Math.max(1, Math.round(recentes.reduce((s, l) => s + l.paginas, 0) / dias));
}

/** Média por dia das últimas 2 semanas (conta os dias parados) e quando termina. */
export function preverFim(leituras: { dia: string; paginas: number }[], falta: number, hoje: string): string | null {
  const com = leituras.filter((l) => l.paginas > 0);
  if (com.length < 3 || falta <= 0) return null;
  const desde = somarDiasIso(hoje, -13);
  const recentes = com.filter((l) => l.dia >= desde);
  if (!recentes.length) return null;
  const primeiro = recentes.reduce((m, l) => (l.dia < m ? l.dia : m), hoje);
  const dias = Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${primeiro}T12:00:00Z`)) / 86_400_000) + 1;
  const media = recentes.reduce((s, l) => s + l.paginas, 0) / dias;
  const n = Math.ceil(falta / media);
  return n > 365 ? null : somarDiasIso(hoje, n);
}

export async function lerBiblioteca(): Promise<{ livros: LivroTela[]; hojePaginas: number; ajustes: AjustesBiblioteca; hoje: string }> {
  const hoje = agoraSP().iso;
  const [livros, ajustes, hj] = await Promise.all([
    db.livro.findMany({ orderBy: [{ criadoEm: "asc" }], include: { leituras: { select: { dia: true, paginas: true } } } }),
    lerAjustesBiblioteca(),
    db.leituraDia.aggregate({ where: { dia: hoje }, _sum: { paginas: true } }),
  ]);
  return {
    hoje,
    ajustes,
    hojePaginas: hj._sum.paginas ?? 0,
    livros: livros.map(({ leituras, ...l }) => ({
      id: l.id, titulo: l.titulo, autor: l.autor, paginas: l.paginas, paginaAtual: l.paginaAtual, estado: l.estado, tom: l.tom, desenho: l.desenho, comecouEm: l.comecouEm, terminouEm: l.terminouEm, ficou: l.ficou,
      previsao: l.estado === "LENDO" && l.paginas ? preverFim(leituras, l.paginas - l.paginaAtual, hoje) : null,
      ritmo: l.estado === "LENDO" ? ritmoLeitura(leituras, hoje) : null,
    })),
  };
}
