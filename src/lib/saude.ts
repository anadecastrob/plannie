import "server-only";

import { db } from "@/lib/db";
import { agoraSP, somarDiasIso } from "@/lib/planner-tipos";

/**
 * Saúde (só da dona): água vem do hábito "Água" (tipo conta, o mesmo do Hoje);
 * passos, sono, treino e refeições ficam em RegistroSaude.
 */

export const META_PASSOS = 8000;
export const META_SONO = 8;

export const ehHabitoAgua = (h: { nome: string; tipo: string }) => h.tipo === "conta" && /[aá]gua/i.test(h.nome);

/** Segunda-feira da semana de `iso`. */
export function segundaDe(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return somarDiasIso(iso, d === 0 ? -6 : 1 - d);
}

export async function carregarSaude() {
  const hoje = agoraSP().iso;
  const seg = segundaDe(hoje);
  const desde = somarDiasIso(hoje, -60);
  const [habitos, registros] = await Promise.all([
    db.habito.findMany({ where: { ativo: true, tipo: "conta" }, orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }], include: { marcacoes: { where: { dia: hoje } } } }),
    db.registroSaude.findMany({ where: { dia: { gte: desde } }, orderBy: [{ dia: "asc" }, { ordem: "asc" }, { criadoEm: "asc" }] }),
  ]);
  const agua = habitos.find(ehHabitoAgua);
  const doTipo = (t: string) => registros.filter((r) => r.tipo === t);

  const passosPorDia = new Map<string, number>();
  for (const r of doTipo("passos")) passosPorDia.set(r.dia, r.valor);
  const sonoPorDia = new Map<string, number>();
  for (const r of doTipo("sono")) sonoPorDia.set(r.dia, r.valor);
  const treinos = doTipo("treino");
  const treinoHoje = treinos.filter((t) => t.dia === hoje);

  const noites = Array.from({ length: 7 }, (_, i) => {
    const d = somarDiasIso(hoje, i - 6);
    return { dia: d, horas: sonoPorDia.get(d) ?? null };
  });
  const comSono = noites.filter((n) => n.horas !== null);
  const mediaSono = comSono.length ? comSono.reduce((a, n) => a + (n.horas ?? 0), 0) / comSono.length : null;

  // sequência: dias seguidos se mexendo (treino feito ou passos na meta), até hoje ou ontem
  const mexeu = (d: string) => (passosPorDia.get(d) ?? 0) >= META_PASSOS || treinos.some((t) => t.dia === d && t.feito);
  let sequencia = 0;
  let d = mexeu(hoje) ? hoje : somarDiasIso(hoje, -1);
  while (mexeu(d) && sequencia < 60) {
    sequencia++;
    d = somarDiasIso(d, -1);
  }

  const semana = Array.from({ length: 7 }, (_, i) => somarDiasIso(seg, i));
  const refeicoes = doTipo("refeicao").filter((r) => r.dia >= seg && r.dia <= semana[6]);
  const prato = (dia: string, qual: string) => refeicoes.find((r) => r.dia === dia && r.titulo === qual)?.texto ?? "";

  return {
    hoje,
    agua: agua ? { habitoId: agua.id, nome: agua.nome, copos: agua.marcacoes[0]?.valor ?? 0, meta: agua.meta } : null,
    passos: passosPorDia.get(hoje) ?? 0,
    noites,
    ultimaNoite: sonoPorDia.get(hoje) ?? null,
    mediaSono,
    treino: treinoHoje.map((t) => ({ id: t.id, titulo: t.titulo ?? "Treino", minutos: Math.round(t.valor), feito: t.feito })),
    sequencia,
    semana,
    refeicoes: semana.map((dia) => ({ dia, almoco: prato(dia, "almoco"), jantar: prato(dia, "jantar") })),
    vazio: registros.length === 0 && !agua,
  };
}

/** "7h24" */
export const horasTexto = (h: number) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
};
