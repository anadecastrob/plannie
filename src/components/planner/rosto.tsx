"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { marcarHumor } from "@/acoes/pixels";
import { usePlanner } from "@/components/planner/interface";
import { HUMORES, nomeHumor } from "@/lib/planner-tipos";

const BOCA = ["", "M10 21 Q15 16.5 20 21", "M10 20.5 Q15 18.5 20 20.5", "M10 19.5 H20", "M10 18.5 Q15 21.5 20 18.5", "M9.5 18 Q15 24 20.5 18"];
const TINTA = "#1B2035"; // olhos e boca: escuros nos dois temas, o rosto é sempre claro

export function Rosto({ n, tamanho = 30 }: { n: number; tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 30 30" aria-hidden>
      <circle cx="15" cy="15" r="14" style={{ fill: `var(--humor-${n})` }} />
      <circle cx="10.5" cy="12.5" r="1.7" fill={TINTA} />
      <circle cx="19.5" cy="12.5" r="1.7" fill={TINTA} />
      <path d={BOCA[n]} stroke={TINTA} strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** As 5 carinhas. Tocar na que está marcada limpa o dia. */
export function Rostos({ valor, escolher, rotulo }: { valor: number | null; escolher: (n: number | null) => void; rotulo: string }) {
  return (
    <div className="pl-faces5" role="radiogroup" aria-label={rotulo}>
      {HUMORES.map((nome, i) => (
        <button key={nome} type="button" role="radio" aria-checked={valor === i + 1} onClick={() => escolher(valor === i + 1 ? null : i + 1)}>
          <Rosto n={i + 1} tamanho={38} />
          <span>{nome}</span>
        </button>
      ))}
    </div>
  );
}

const letra = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");

/** Hoje: "Como você está?" grava no Ano em pixels. */
export function ComoVoceEsta({ hoje, semana }: { hoje: string; semana: { dia: string; humor: number }[] }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [, comecar] = useTransition();
  const [lista, setLista] = useState(semana);
  useEffect(() => setLista(semana), [semana]);
  const valor = lista.find((d) => d.dia === hoje)?.humor || null;

  function escolher(n: number | null) {
    setLista((l) => l.map((d) => (d.dia === hoje ? { ...d, humor: n ?? 0 } : d)));
    comecar(async () => {
      const r = await marcarHumor(hoje, n).catch(() => ({ ok: false, mensagem: "Sem conexão. Tente de novo." }));
      toast(r.mensagem, { erro: !r.ok });
      if (!r.ok) setLista(semana);
      router.refresh();
    });
  }

  return (
    <section className="pl-card pl-s4 pl-l3 pl-u3 pl-o3 pl-entra" style={{ ["--i" as string]: 9 }} aria-labelledby="pl-humor">
      <div className="pl-card-h">
        <h2 id="pl-humor">Como você está?</h2>
        <div className="pl-r">
          <Link href="/pixels" className="pl-link">
            Ano em pixels
          </Link>
        </div>
      </div>
      <Rostos valor={valor} escolher={escolher} rotulo="Como foi hoje" />
      <div className="pl-px7">
        {lista.map((d) => (
          <span key={d.dia} aria-label={`${letra(d.dia)}: ${d.humor ? nomeHumor(d.humor) : "sem marca"}`}>
            <i className={d.humor ? "" : "vazio"} style={d.humor ? { background: `var(--humor-${d.humor})` } : undefined} />
            {letra(d.dia)}
          </span>
        ))}
      </div>
    </section>
  );
}
