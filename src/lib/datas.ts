/**
 * Datas do studio. Dia sem hora (vencimento, domínio, entrega) fica guardado
 * ao meio-dia UTC: em qualquer fuso do Brasil continua sendo o mesmo dia.
 * Compartilhado entre servidor e tela.
 */
export const FUSO = "America/Sao_Paulo";

/** "2026-11-27" → Date ao meio-dia UTC. */
export function dia(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T12:00:00.000Z`);
}

/** Date → "2026-11-27" no fuso do negócio. */
export function isoDia(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Hoje (meio-dia UTC do dia de hoje em São Paulo). */
export const hoje = () => dia(isoDia());

/** "2026-11" do dia. */
export const competenciaDe = (d: Date = new Date()) => isoDia(d).slice(0, 7);

/** Primeiro e último dia do mês "2026-11". */
export function limitesMes(comp: string): { inicio: Date; fim: Date } {
  const [a, m] = comp.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { inicio: dia(`${comp}-01`), fim: dia(`${comp}-${String(ultimo).padStart(2, "0")}`) };
}

/** Dia de vencimento dentro do mês (31 em fevereiro vira 28/29). */
export function vencimentoNoMes(comp: string, diaVenc: number): Date {
  const [a, m] = comp.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return dia(`${comp}-${String(Math.min(diaVenc, ultimo)).padStart(2, "0")}`);
}

export function somarMeses(comp: string, n: number): string {
  const [a, m] = comp.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export const ehCompetencia = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

export function dataCurta(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSO });
}

export function diaMes(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: FUSO }).replace(".", "");
}

export function mesAno(comp: string) {
  const t = new Date(`${comp}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Dias de hoje até a data (negativo = já passou). */
export function diasAte(d: Date | string): number {
  return Math.round((dia(isoDia(new Date(d))).getTime() - hoje().getTime()) / 86_400_000);
}

/** Campo <input type="date"> → Date ou null. */
export function lerDia(v: FormDataEntryValue | null | undefined): Date | null {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? dia(s) : null;
}

/** "1.234,56" ou "1234.56" → centavos (ou null). */
export function lerReais(v: FormDataEntryValue | null | undefined): number | null {
  let s = String(v ?? "").trim().replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Math.round(Number(s) * 100);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export const reaisParaCampo = (centavos: number | null | undefined) => (centavos ? (centavos / 100).toFixed(2).replace(".", ",") : "");
