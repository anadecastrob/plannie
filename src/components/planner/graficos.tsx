import { Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { mesAno } from "@/lib/datas";
import { brl } from "@/lib/etapas";

/** Peças de gráfico do v5: sem dependência, só variáveis de cor. */

export type MesCaixa = { comp: string; entrou: number; saiu: number };
const curto = (comp: string) => new Date(`${comp}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");
const cheio = (c: number) => Math.round(Math.abs(c) / 100).toLocaleString("pt-BR");

export const LegendaCaixa = () => (
  <>
    <span className="pl-chip">
      <i className="pl-lg e" aria-hidden />
      entrou
    </span>
    <span className="pl-chip">
      <i className="pl-lg s" aria-hidden />
      saiu
    </span>
  </>
);

/** 6 meses: entrou cheio, saiu só com contorno (dá para ler sem depender da cor). Mês com zero não desenha barra. */
export function SeisMeses({ hist, atual, link }: { hist: MesCaixa[]; atual: string; link?: (comp: string) => string }) {
  const max = Math.max(1, ...hist.flatMap((m) => [m.entrou, m.saiu]));
  const alt = (v: number) => (v ? `${Math.max(2, (v / max) * 100)}%` : "0");
  return (
    <div className="pl-m6" role={link ? undefined : "img"} aria-label={hist.map((m) => `${mesAno(m.comp)}: entrou ${brl(m.entrou)}, saiu ${brl(m.saiu)}`).join("; ")}>
      {hist.map((m, i) => {
        const s = m.entrou - m.saiu;
        const dentro = (
          <>
            <div className="pl-m6-b" aria-hidden>
              <i className={`pl-grow e ${m.entrou ? "" : "zero"}`} style={{ height: alt(m.entrou), ["--i" as string]: i * 2 }} />
              <i className={`pl-grow s ${m.saiu ? "" : "zero"}`} style={{ height: alt(m.saiu), ["--i" as string]: i * 2 + 1 }} />
            </div>
            <b>{curto(m.comp)}</b>
            <span className={s < 0 ? "neg" : m.entrou || m.saiu ? "" : "nada"}>
              {s < 0 ? "−" : s > 0 ? "+" : ""}
              {cheio(s)}
            </span>
          </>
        );
        const cls = `pl-m6-c ${m.comp === atual ? "hoje" : ""}`;
        const titulo = `${mesAno(m.comp)}: entrou ${brl(m.entrou)}, saiu ${brl(m.saiu)}`;
        return link ? (
          <Link key={m.comp} href={link(m.comp)} className={cls} title={titulo} aria-label={titulo}>
            {dentro}
          </Link>
        ) : (
          <div key={m.comp} className={cls} title={titulo}>
            {dentro}
          </div>
        );
      })}
    </div>
  );
}

export function Barra({ pct, tom, i = 0, rotulo }: { pct: number; tom: string; i?: number; rotulo?: string }) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="pl-pb" {...(rotulo ? { role: "progressbar", "aria-valuenow": p, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": rotulo } : { "aria-hidden": true })}>
      <i className="pl-growx" style={{ width: `${p}%`, background: `var(--${tom}-bar)`, ["--i" as string]: i }} />
    </div>
  );
}

export function VazioCartao({ icone, titulo, texto, acao }: { icone: ReactNode; titulo: string; texto: string; acao?: { rotulo: string; href: string } }) {
  return (
    <div className="pl-vz">
      <span className="pl-vz-i" aria-hidden>
        {icone}
      </span>
      <b>{titulo}</b>
      <p>{texto}</p>
      {acao && (
        <Link href={acao.href} className="btn btn-acao">
          <Plus size={16} strokeWidth={2} />
          {acao.rotulo}
        </Link>
      )}
    </div>
  );
}
