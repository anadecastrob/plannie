"use client";

import { X } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { useAbaVisivel } from "@/components/planner/ganchos";

/**
 * Respirar: três recortes de papel que enchem em 4 s e esvaziam em 6 s
 * (ciclo de 10 s). Em "reduzir movimento" os recortes ficam parados e só o
 * texto troca entre Inspire e Solte, no mesmo ritmo. Com a aba escondida, para.
 */

const CAMADAS = [
  ["ceu", 1, 0],
  ["lavanda", 0.86, -18],
  ["broto", 0.72, 22],
] as const;

export function Respiro({ tamanho = 132, grande = false, parado = false }: { tamanho?: number; grande?: boolean; parado?: boolean }) {
  return (
    <div className={`pl-respiro ${grande ? "grande" : ""} ${parado ? "parado" : ""}`} style={{ ["--t" as string]: `${tamanho}px` }} role="img" aria-label="Exercício de respiração: inspire em 4 segundos, solte em 6">
      <div className="pl-rs-anel" aria-hidden>
        {CAMADAS.map(([c, s, r]) => (
          <i key={c} style={{ ["--s" as string]: s, ["--r" as string]: `${r}deg`, background: `var(--${c}-bg)`, borderColor: `var(--${c}-bar)` }} />
        ))}
      </div>
      <div className="pl-rs-txt" aria-hidden>
        <span className="pl-rs-in">Inspire</span>
        <span className="pl-rs-out">Solte</span>
      </div>
    </div>
  );
}

export const DURACOES = [1, 3, 5, 10] as const;

export function SeletorDuracao({ valor, mudar }: { valor: number; mudar: (m: number) => void }) {
  return (
    <div className="pl-seg" role="radiogroup" aria-label="Duração">
      {DURACOES.map((m) => (
        <button key={m} type="button" role="radio" aria-checked={valor === m} onClick={() => mudar(m)}>
          {m} min
        </button>
      ))}
    </div>
  );
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** A janela (no celular, folha de baixo). Esc, X e Terminar fecham. */
export function JanelaRespirar({ fechar, minutosIniciais = 1 }: { fechar: () => void; minutosIniciais?: number }) {
  const [minutos, setMinutos] = useState(DURACOES.includes(minutosIniciais as 1) ? minutosIniciais : 1);
  const [passados, setPassados] = useState(0);
  const [chave, setChave] = useState(0);
  const visivel = useAbaVisivel();
  const uid = useId().replace(/:/g, "");
  const total = minutos * 60;
  const acabou = passados >= total;

  useEffect(() => {
    if (!visivel || acabou) return;
    const t = window.setInterval(() => setPassados((p) => Math.min(total, p + 1)), 1000);
    return () => clearInterval(t);
  }, [visivel, acabou, total]);

  function trocar(m: number) {
    setMinutos(m);
    setPassados(0);
    setChave((k) => k + 1); // recomeça o ciclo junto com a contagem
  }

  const ciclos = minutos * 6;
  const ciclo = Math.min(ciclos, Math.floor(passados / 10) + 1);
  return (
    <div className="pl-pal pl-pal-resp" role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`}>
      <div className="pl-pm-h">
        <div>
          <div className="pl-label">Pausa</div>
          <div id={`${uid}-t`} className="pl-serif" style={{ fontSize: 30, lineHeight: 1.1, marginTop: 4 }}>
            {minutos === 1 ? "Um minuto só seu." : `${minutos} minutos só seus.`}
          </div>
        </div>
        <button type="button" className="pl-icob2" onClick={fechar} aria-label="Fechar">
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>
      <div className="pl-resp-b">
        <Respiro key={chave} tamanho={250} grande parado={!visivel || acabou} />
        <div className="pl-mono" style={{ fontSize: 15, fontWeight: 600, marginTop: 18 }} aria-live="off">
          {acabou ? "Pronto." : mmss(total - passados)}
        </div>
        <div className="pl-muted" style={{ fontSize: 13, marginTop: 4 }} aria-live="polite">
          {acabou ? "Volte devagar. Quando quiser, é só abrir de novo." : `ciclo ${ciclo} de ${ciclos} · inspire em 4 s, solte em 6 s`}
        </div>
      </div>
      <div className="pl-pm-f" style={{ justifyContent: "space-between" }}>
        <SeletorDuracao valor={minutos} mudar={trocar} />
        <button type="button" className="btn btn-linha" onClick={fechar} autoFocus>
          Terminar
        </button>
      </div>
    </div>
  );
}
