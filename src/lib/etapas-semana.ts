/**
 * Etapas da semana: uma etapa de meta pode valer
 * "toda semana, nestes dias" em vez de "uma vez". Funções puras, usadas no
 * servidor e na tela.
 */

/** 0 = domingo … 6 = sábado. */
export const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;
/** Ordem de exibição: a semana começa na segunda. */
export const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0] as const;

/** "1,3,5" → [1, 3, 5] (sem repetição, só 0 a 6, em ordem de segunda a domingo). */
export function diasDe(s: string | null | undefined): number[] {
  const set = new Set(
    String(s ?? "")
      .split(",")
      .filter((x) => x.trim() !== "") // "" viraria 0 (domingo)
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6),
  );
  return ORDEM_DIAS.filter((d) => set.has(d));
}

export const textoDias = (dias: number[]) => (dias.length === 7 ? "todo dia" : dias.map((d) => DIAS_CURTOS[d]).join(", "));

/** Dias espalhados pela semana para N vezes. */
const ESPALHADOS: Record<number, number[]> = { 1: [1], 2: [2, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 0] };

/**
 * Se o texto da etapa fala em semana ("3 vezes por semana", "2 treinos por semana",
 * "1 bloco semanal"), sugere dias espalhados. Senão, null.
 */
export function sugerirDias(texto: string): number[] | null {
  const t = texto.toLowerCase();
  if (!/semana/.test(t)) return null;
  const m = t.match(/(\d+)\s*(x\b|vezes|vez\b|treinos?|blocos?|sess[õo]es|sess[ãa]o|dias?\b|aulas?|encontros?|corridas?)/);
  const n = m ? Number(m[1]) : 3;
  return ESPALHADOS[Math.min(7, Math.max(1, n))] ?? ESPALHADOS[3];
}

/** Dia da semana de um AAAA-MM-DD (0 = domingo). */
export const diaDaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

/** Segunda-feira da semana de um AAAA-MM-DD. */
export function segundaDe(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  const dow = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + (dow === 0 ? -6 : 1 - dow));
  return d.toISOString().slice(0, 10);
}

/** Último dia do mês de um prazo AAAA-MM. */
export function fimDoPrazo(prazo: string) {
  const [a, m] = prazo.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0, 12)).toISOString().slice(0, 10);
}

/**
 * Quantas sessões se espera de uma etapa da semana até o prazo da meta: dias por
 * semana × semanas entre a segunda em que ela virou semanal e o fim do mês do prazo.
 * Sem prazo, conta 52 semanas.
 */
export function sessoesEsperadas(dias: number, desde: string, prazo: string | null) {
  if (!dias) return 0;
  const ini = new Date(`${segundaDe(desde)}T12:00:00Z`).getTime();
  const semanas = prazo ? Math.ceil((new Date(`${fimDoPrazo(prazo)}T12:00:00Z`).getTime() - ini + 86_400_000) / (7 * 86_400_000)) : 52;
  return dias * Math.max(1, semanas);
}

type EtapaResumo = { feita: boolean; dias: number[]; sessoes: number; esperadas: number };

/** Parte da etapa no progresso: única vale 0 ou 1; da semana vale sessões feitas / esperadas (até 1). */
export const parteEtapa = (e: EtapaResumo) => (e.dias.length ? (e.esperadas ? Math.min(1, e.sessoes / e.esperadas) : 0) : e.feita ? 1 : 0);

/** "2 de 5 etapas", "12 de 156 sessões" ou os dois juntos. */
export function andamentoEtapas(etapas: EtapaResumo[]) {
  const unicas = etapas.filter((e) => !e.dias.length);
  const semanais = etapas.filter((e) => e.dias.length);
  const partes: string[] = [];
  if (unicas.length) partes.push(`${unicas.filter((e) => e.feita).length} de ${unicas.length} ${unicas.length === 1 ? "etapa" : "etapas"}`);
  if (semanais.length) {
    const s = semanais.reduce((a, e) => a + e.sessoes, 0);
    const t = semanais.reduce((a, e) => a + e.esperadas, 0);
    partes.push(`${s} de ${t} ${t === 1 ? "sessão" : "sessões"}`);
  }
  return partes.join(" · ");
}
