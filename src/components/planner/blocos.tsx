import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Contador } from "@/components/planner/heroi";
import { quando } from "@/components/ui";
import type { DemandaCentral } from "@/lib/central";
import { EQUIPE, nomeArea, nomeMotivo } from "@/lib/central-tipos";
import type { Tom } from "@/lib/planner-tipos";

/** Cartão indicador (5 tons): ícone, título, número que conta, linha e barra. É um link de verdade. */
export function Indicador({ tom, icone, titulo, valor, prefixo, sufixo, frase, texto, progresso, href, i, extra }: { tom: Tom; icone: ReactNode; titulo: string; valor: number; prefixo?: string; sufixo?: string; /** no lugar do número */ frase?: string; texto: string; progresso?: number; href: string; i: number; extra?: ReactNode }) {
  return (
    <div className="relative">
      <Link href={href} className={`pl-tile pl-t-${tom} pl-entra`} style={{ ["--i" as string]: i }}>
        <div className="pl-th">
          <span className="pl-ti" aria-hidden>
            {icone}
          </span>
          {titulo}
        </div>
        <div className="pl-tn">
          {frase ? (
            <span className="pl-frase">{frase}</span>
          ) : (
            <>
              {prefixo}
              <Contador valor={valor} />
            </>
          )}
          {sufixo && !frase && <small>{sufixo}</small>}
        </div>
        <div className="pl-tx">{texto}</div>
        {progresso !== undefined && (
          <div className="pl-tb" aria-hidden>
            <i className="pl-growx" style={{ width: `${Math.max(0, Math.min(100, progresso))}%`, ["--i" as string]: i }} />
          </div>
        )}
      </Link>
      {extra}
    </div>
  );
}

export function TopoPagina({ titulo, sub, direita }: { titulo: ReactNode; sub?: ReactNode; direita?: ReactNode }) {
  return (
    <header className="pl-top pl-entra" style={{ ["--i" as string]: 0 }}>
      <div>
        <h1>{titulo}</h1>
        {sub && <div className="pl-sub">{sub}</div>}
      </div>
      {direita && <div className="pl-r">{direita}</div>}
    </header>
  );
}

/** De onde veio o pedido: o campo novo, ou deduzido (ligado à Entrada → Entrada; finanças → Dinheiro; resto → Equipe). */
export function origemDe(d: Pick<DemandaCentral, "criadaPor"> & { origem?: string | null; entradas?: unknown[] }) {
  if (d.origem === "ENTRADA" || d.origem === "DINHEIRO" || d.origem === "EQUIPE") return { ENTRADA: "Entrada", DINHEIRO: "Finanças", EQUIPE: "Equipe" }[d.origem];
  if (Array.isArray(d.entradas) && d.entradas.length) return "Entrada";
  return EQUIPE.some((n) => n.toLowerCase() === d.criadaPor.split(/\s+/)[0].toLowerCase()) ? "Equipe" : d.criadaPor;
}

export function Motivo({ m }: { m: string }) {
  return <span className={`etiqueta-motivo mot-${m}`}>{nomeMotivo(m)}</span>;
}

/** Linha do Precisa de mim no v4: etiqueta do motivo, título, quem pediu, quando, de onde veio e o atalho. */
export function LinhaPrecisa({ d, acoes, motivo = true }: { d: DemandaCentral & { origem?: string | null; entradas?: unknown[] }; acoes?: ReactNode; motivo?: boolean }) {
  const externo = d.linkFinal && /^https?:\/\//.test(d.linkFinal);
  const href = d.linkFinal || `/demandas/${d.id}`;
  return (
    <div className="pl-row" style={{ alignItems: "flex-start" }}>
      {motivo !== false && <Motivo m={d.motivo} />}
      <div style={{ minWidth: 0, flex: 1 }}>
        <Link href={`/demandas/${d.id}`} className="pl-t block hover:underline">
          {d.titulo}
        </Link>
        {d.fazer && <div className="pl-m" style={{ color: "var(--ink-2)" }}>{d.fazer}</div>}
        <div className="pl-m">
          {d.criadaPor} · {quando(d.criadoEm)} · <span className="pl-from">de {origemDe(d)}</span>
          {d.areaFinal ? ` · ${nomeArea(d.areaFinal)}${d.frenteFinal ? ` · ${d.frenteFinal}` : ""}` : ""}
        </div>
      </div>
      <div className="pl-r">
        {acoes}
        {externo ? (
          <a href={d.linkFinal!} target="_blank" rel="noreferrer" className="pl-go" aria-label={`Abrir: ${d.titulo}`}>
            <ArrowUpRight size={16} strokeWidth={1.8} />
          </a>
        ) : (
          <Link href={href} className="pl-go" aria-label={`Abrir: ${d.titulo}`}>
            <ArrowRight size={16} strokeWidth={1.8} />
          </Link>
        )}
      </div>
    </div>
  );
}
