/**
 * Interpretador de frase do Adicionar rápido (N) da Central.
 * Lê data, hora, #área, valor e tipo de uma frase solta, mostra o que
 * entendeu e nunca salva sozinho: quem salva é o botão (ou Enter).
 *
 *   "Pagar a luz amanhã R$ 180 #pessoal" -> conta, amanhã, R$ 180, Pessoal
 *   "Reunião com a contabilidade 14h às 15h #empresa" -> bloco de hoje, 14:00–15:00
 *   "nota: começar a proposta pelo problema" -> nota do dia (vai para a Entrada)
 *   "hábito: beber água" -> hábito novo
 *   "Enviar a proposta sexta" -> tarefa com prazo na sexta
 */

import { AREAS, type Area, nomeArea } from "@/lib/central-tipos";
import { somarDiasIso } from "@/lib/planner-tipos";

export const TIPOS_FRASE = [
  { id: "tarefa", nome: "Tarefa" },
  { id: "bloco", nome: "Bloco do dia" },
  { id: "nota", nome: "Nota" },
  { id: "conta", nome: "Conta" },
  { id: "habito", nome: "Hábito" },
] as const;
export type TipoFrase = (typeof TIPOS_FRASE)[number]["id"];
/** Gravam em áreas só da dona (Notas, hábitos, contas): outra conta não vê nem salva. */
export const PRIVADOS_RAPIDO: readonly TipoFrase[] = ["nota", "habito", "conta"];

export type Token = { tipo: "tipo" | "data" | "hora" | "area" | "valor"; texto: string };
export type Frase = {
  tipo: TipoFrase;
  titulo: string;
  data: string | null;
  inicio: number | null;
  fim: number | null;
  area: Area | null;
  valor: number | null;
  tokens: Token[];
};

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const NOME_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function diaDaSemana(iso: string) {
  return new Date(`${iso}T12:00:00Z`).getUTCDay();
}

export function dataLegivel(iso: string, hoje: string) {
  if (iso === hoje) return "hoje";
  if (iso === somarDiasIso(hoje, 1)) return "amanhã";
  const d = new Date(`${iso}T12:00:00Z`);
  return `${NOME_SEMANA[d.getUTCDay()]}, ${d.toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "")}`;
}

const hm = (h: string, m?: string) => {
  const hh = Number(h);
  const mm = m ? Number(m) : 0;
  return hh >= 0 && hh <= 24 && mm >= 0 && mm < 60 ? hh * 60 + mm : null;
};

/** privados = false (outra conta): nota, hábito e conta viram tarefa, sem dizer por quê. */
export function interpretar(texto: string, hoje: string, forcar?: TipoFrase | null, privados = true): Frase {
  let t = ` ${texto.normalize("NFC").trim()} `;
  const tokens: Token[] = [];
  let tipo: TipoFrase | null = null;
  let data: string | null = null;
  let inicio: number | null = null;
  let fim: number | null = null;
  let area: Frase["area"] = null;
  let valor: number | null = null;
  const tirar = (re: RegExp) => {
    t = t.replace(re, " ");
  };

  // prefixo de tipo: "nota:", "hábito:", "conta:", "tarefa:", "bloco:"
  const pre = t.match(/^\s*(nota|habito|hábito|conta|tarefa|bloco)\s*[:\-–]\s*/i);
  if (pre) {
    const p = sem(pre[1]);
    tipo = p === "habito" ? "habito" : (p as TipoFrase);
    t = t.slice(pre[0].length - 1);
  }

  // #área: o slug ou o nome da área, sem acento (#pessoal, #empresa…)
  const a = t.match(/\s#([\p{L}\d-]+)(?=\s|$)/iu);
  const achada = a ? AREAS.find((x) => x.slug === sem(a[1]) || sem(x.nome).replace(/\s+/g, "") === sem(a[1]) || sem(x.id) === sem(a[1])) : undefined;
  if (a && achada) {
    area = achada.id;
    tokens.push({ tipo: "area", texto: `#${nomeArea(area)}` });
    t = t.replace(a[0], " ");
  }

  // valor: R$ 180 · R$180,50 · 180 reais
  const v = t.match(/\s(?:R\$\s?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)|(\d+(?:,\d{1,2})?)\s?reais)\b/i);
  if (v) {
    const bruto = (v[1] ?? v[2]).replace(/\./g, "").replace(",", ".");
    valor = Math.round(Number(bruto) * 100);
    tokens.push({ tipo: "valor", texto: `R$ ${(valor / 100).toLocaleString("pt-BR", { minimumFractionDigits: valor % 100 ? 2 : 0 })}` });
    t = t.replace(v[0], " ");
  }

  // hora: "14h às 15h30", "das 9 às 11", "14:00-15:00", "14h", "às 9"
  const faixa = t.match(/\s(?:das\s)?(\d{1,2})(?:[h:](\d{2})?|h)\s?(?:-|–|a|às|as|até|ate)\s?(\d{1,2})(?:[h:](\d{2})?|h)?(?=\s)/i) ?? t.match(/\sdas\s(\d{1,2})\s(?:às|as|a)\s(\d{1,2})(?=\s)/i);
  if (faixa && faixa.length >= 5) {
    inicio = hm(faixa[1], faixa[2]);
    fim = hm(faixa[3], faixa[4]);
    t = t.replace(faixa[0], " ");
  } else if (faixa) {
    inicio = hm(faixa[1]);
    fim = hm(faixa[2]);
    t = t.replace(faixa[0], " ");
  } else {
    const h = t.match(/\s(?:às\s|as\s)?(\d{1,2})(?:h(\d{2})?|:(\d{2}))(?=\s)/i) ?? t.match(/\s(?:às|as)\s(\d{1,2})(?=\s)/i);
    if (h) {
      inicio = hm(h[1], h[2] ?? h[3]);
      t = t.replace(h[0], " ");
    }
  }
  if (inicio !== null && (fim === null || fim <= inicio)) fim = Math.min(inicio + 60, 24 * 60);
  if (inicio !== null) tokens.push({ tipo: "hora", texto: `${String(Math.floor(inicio / 60)).padStart(2, "0")}:${String(inicio % 60).padStart(2, "0")}–${String(Math.floor(fim! / 60)).padStart(2, "0")}:${String(fim! % 60).padStart(2, "0")}` });

  // data
  const s = sem(t);
  let m: RegExpMatchArray | null;
  if ((m = s.match(/\sdepois de amanha\b/))) {
    data = somarDiasIso(hoje, 2);
    t = t.slice(0, m.index!) + " " + t.slice(m.index! + m[0].length);
  } else if ((m = s.match(/\samanha\b/))) {
    data = somarDiasIso(hoje, 1);
    t = t.slice(0, m.index!) + " " + t.slice(m.index! + m[0].length);
  } else if ((m = s.match(/\shoje\b/))) {
    data = hoje;
    t = t.slice(0, m.index!) + " " + t.slice(m.index! + m[0].length);
  } else if ((m = s.match(/\s(?:dia\s)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    const ano = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : Number(hoje.slice(0, 4));
    let iso = `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (!m[3] && iso < hoje) iso = `${ano + 1}${iso.slice(4)}`;
    if (!Number.isNaN(new Date(`${iso}T12:00:00Z`).getTime())) data = iso;
    t = t.slice(0, m.index!) + " " + t.slice(m.index! + m[0].length);
  } else if ((m = s.match(/\sdia\s(\d{1,2})\b/))) {
    const d = Number(m[1]);
    let iso = `${hoje.slice(0, 8)}${String(d).padStart(2, "0")}`;
    if (iso < hoje) {
      const [y, mo] = hoje.split("-").map(Number);
      const prox = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
      iso = `${prox}-${String(d).padStart(2, "0")}`;
    }
    if (d >= 1 && d <= 31) data = iso;
    t = t.slice(0, m.index!) + " " + t.slice(m.index! + m[0].length);
  } else if ((m = s.match(new RegExp(`\\s(?:na\\s|no\\s|nesta\\s|neste\\s|proxima\\s|proximo\\s)?(${SEMANA.join("|")})(?:-feira)?\\b`)))) {
    const alvo = SEMANA.indexOf(m[1]);
    const hojeDs = diaDaSemana(hoje);
    const dif = ((alvo - hojeDs + 7) % 7) || 7;
    data = somarDiasIso(hoje, dif);
    t = t.slice(0, m.index!) + " " + t.slice(m.index! + m[0].length);
  }
  if (data) tokens.push({ tipo: "data", texto: dataLegivel(data, hoje) });

  // tipo pelo jeito da frase
  if (!tipo) {
    if (valor !== null && /\b(pagar|conta|boleto|fatura|aluguel)\b/i.test(sem(texto))) tipo = "conta";
    else if (valor !== null) tipo = "conta";
    else if (inicio !== null) tipo = "bloco";
    else tipo = "tarefa";
  }
  if (forcar) tipo = forcar;
  if (!privados && PRIVADOS_RAPIDO.includes(tipo)) tipo = "tarefa";
  tokens.unshift({ tipo: "tipo", texto: TIPOS_FRASE.find((x) => x.id === tipo)!.nome });

  const titulo = t.replace(/\s+/g, " ").replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, "").trim();
  return { tipo, titulo: titulo.charAt(0).toUpperCase() + titulo.slice(1), data, inicio, fim, area, valor, tokens };
}
