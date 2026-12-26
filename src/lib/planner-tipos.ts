/**
 * Central: listas e contas pequenas que a tela e o servidor usam juntos
 * (sem "server-only").
 */

export const TONS = ["ceu", "broto", "lavanda", "mel", "coral"] as const;
export type Tom = (typeof TONS)[number];
export const ehTom = (v: unknown): v is Tom => TONS.includes(v as Tom);

export const TIPOS_HABITO = [
  { id: "check", nome: "Feito ou não" },
  { id: "tempo", nome: "Por tempo (min)" },
  { id: "conta", nome: "Por vezes (+1)" },
] as const;
export type TipoHabito = (typeof TIPOS_HABITO)[number]["id"];
export const ehTipoHabito = (v: unknown): v is TipoHabito => TIPOS_HABITO.some((t) => t.id === v);

/** Ícones que um hábito pode ter (nomes do lucide). */
export const ICONES_HABITO = ["footprints", "book", "pen", "droplet", "moon", "dumbbell", "leaf", "coffee", "music", "brain", "heart", "sprout"] as const;
export type IconeHabito = (typeof ICONES_HABITO)[number];

/** Cor de cada área no v4: a -forte leva texto branco (blocos da linha do tempo). */
export const COR_FORTE_AREA: Record<string, string> = {
  Pessoal: "var(--ceu-forte)",
  Empresa: "var(--coral-forte)",
  Central: "var(--lavanda-forte)",
};
export const corForteArea = (a: string | null | undefined) => (a && COR_FORTE_AREA[a]) || "var(--lavanda-forte)";

export const AREAS_BLOCO = ["Pessoal", "Empresa", "Central"] as const;

/** 570 -> "09:30" */
export const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(Math.round(min % 60)).padStart(2, "0")}`;

/** Fase da paisagem pela hora (decimal): troca às 5h30, 8h, 17h e 19h30. */
export type Fase = "amanhecer" | "dia" | "entardecer" | "noite";
export const FASES: Fase[] = ["amanhecer", "dia", "entardecer", "noite"];
export const faseDaHora = (h: number): Fase => (h < 5.5 ? "noite" : h < 8 ? "amanhecer" : h < 17 ? "dia" : h < 19.5 ? "entardecer" : "noite");

/** Data e minutos agora em São Paulo (o painel inteiro usa esse fuso). */
export function agoraSP(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  const minutos = Number(p.hour) * 60 + Number(p.minute);
  return { iso: `${p.year}-${p.month}-${p.day}`, minutos, segundos: minutos * 60 + Number(p.second), hora: minutos / 60 };
}

export const somarDiasIso = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export type Flor = { feito: boolean; cor: string; nome: string; /** v6: acabou de ser feito (a lótus abre no lago) */ nova?: boolean };

/** Ícones das metas (nomes do lucide). */
export const ICONES_META = ["footprints", "book", "piggy-bank", "calendar", "plane", "sprout", "heart", "camera", "flag", "briefcase"] as const;
export type IconeMeta = (typeof ICONES_META)[number];

/** Passos da revisão da semana. */
export const PASSOS_REVISAO = ["A semana", "Esvaziar o caderno", "O que ficou", "Metas e contas", "As 3 da semana"] as const;

/** Ano em pixels: 1 a 5, na ordem. */
export const HUMORES = ["péssimo", "ruim", "ok", "bom", "ótimo"] as const;
export const nomeHumor = (n: number) => HUMORES[n - 1] ?? "sem marca";
