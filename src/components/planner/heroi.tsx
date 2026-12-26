"use client";

import { Moon, MoonStar, Sun } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

import { useAbaVisivel, useAgora, useMenosMovimento } from "@/components/planner/ganchos";
import { usePlanner } from "@/components/planner/interface";
import { Lago } from "@/components/planner/lago";
import type { EstadoRotina } from "@/components/planner/paisagem";
import { type Fase, faseDaHora, type Flor, hhmm } from "@/lib/planner-tipos";

/** Arredonda coordenadas do SVG: servidor e navegador divergem na última casa do seno e quebram a hidratação. */
const r2 = (n: number) => Math.round(n * 100) / 100;

type BlocoRel = { inicio: number; fim: number; titulo: string; cor: string };
type Agora = { iso: string; minutos: number; segundos: number; hora: number };

// ------------------------------------------------------------------ contador

/** Número que conta de 0 até o valor em 700 ms (uma vez por sessão; parado em menos movimento). */
export function Contador({ valor, formato = (n: number) => n.toLocaleString("pt-BR") }: { valor: number; formato?: (n: number) => string }) {
  const parado = useMenosMovimento();
  const [n, setN] = useState(valor);
  const primeira = useRef(true);
  useEffect(() => {
    const jaEntrou = document.documentElement.dataset.jaEntrou;
    if (parado || jaEntrou || !primeira.current || valor === 0) {
      setN(valor);
      return;
    }
    primeira.current = false;
    let raf = 0;
    const t0 = performance.now();
    const passo = (t: number) => {
      const p = Math.min(1, (t - t0) / 700);
      const e = 1 - Math.pow(1 - p, 3);
      setN(Math.round(valor * e));
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [valor, parado]);
  return <span className="pl-num">{formato(n)}</span>;
}

// ------------------------------------------------------------------- relógio

function arco(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => {
    const t = ((a - 90) * Math.PI) / 180;
    return [r2(cx + r * Math.cos(t)), r2(cy + r * Math.sin(t))];
  };
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

export function agoraDoDia(blocos: BlocoRel[], min: number) {
  const b = blocos.find((x) => min >= x.inicio && min < x.fim) ?? blocos.find((x) => x.inicio > min);
  if (!b) return { rot: "AGORA", titulo: "Sem blocos agora", falta: "livre", prep: "", ate: "", bloco: null as BlocoRel | null };
  const dentro = min >= b.inicio;
  const m = Math.max(0, (dentro ? b.fim : b.inicio) - min);
  return {
    rot: dentro ? "AGORA" : "A SEGUIR",
    titulo: b.titulo.length > 22 ? `${b.titulo.slice(0, 21)}…` : b.titulo,
    falta: m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m}min`,
    prep: dentro ? "até" : "começa às",
    ate: hhmm(dentro ? b.fim : b.inicio),
    bloco: b,
  };
}

/** Relógio de 24 h com os blocos do dia em arcos. O leitor de tela lê "Relógio do dia: agora …". */
export function Relogio({ blocos, minutos }: { blocos: BlocoRel[]; minutos: number }) {
  const cx = 120;
  const cy = 120;
  const R = 96;
  const ang = (min: number) => (min / (24 * 60)) * 360;
  const ag = agoraDoDia(blocos, minutos);
  // ponteiro: anda a cada minuto (o valor muda por minuto; a transição faz os 600 ms)
  const giro = ang(minutos);
  const lab = (t: string, x: number, y: number) => (
    <text x={x} y={y} fill="#fff" fontFamily="var(--font-mono)" fontSize="10.5" fontWeight="600" textAnchor="middle" opacity=".9">
      {t}
    </text>
  );
  const rotulo = ag.bloco ? `Relógio do dia: agora ${ag.titulo}, ${ag.rot === "AGORA" ? `faltam ${ag.falta}` : `começa às ${ag.ate}`}` : "Relógio do dia: agora sem blocos";
  return (
    <svg className="pl-dial" viewBox="-14 -14 268 268" width="230" height="230" role="img" aria-label={rotulo}>
      <circle cx={cx} cy={cy} r={R} stroke="rgba(255,255,255,.22)" strokeWidth="15" fill="none" />
      {Array.from({ length: 48 }, (_, i) => {
        const a = ((i * 7.5 - 90) * Math.PI) / 180;
        const big = i % 12 === 0;
        const r0 = big ? 110 : 113;
        return <line key={i} x1={r2(cx + r0 * Math.cos(a))} y1={r2(cy + r0 * Math.sin(a))} x2={r2(cx + 117 * Math.cos(a))} y2={r2(cy + 117 * Math.sin(a))} stroke="#fff" strokeOpacity={big ? 0.9 : 0.45} strokeWidth={big ? 2 : 1.2} />;
      })}
      {blocos.map((b, i) => (
        <path key={i} className="pl-draw" style={{ ["--len" as string]: 400, ["--i" as string]: i }} d={arco(cx, cy, R, ang(b.inicio) + 1, Math.max(ang(b.inicio) + 2, ang(b.fim) - 1))} stroke={b.cor} strokeWidth="15" fill="none" strokeLinecap="round" />
      ))}
      {lab("00", cx, -3)}
      {lab("06", 250, cy + 4)}
      {lab("12", cx, 252)}
      {lab("18", -10, cy + 4)}
      <circle cx={cx} cy={cy} r="70" fill="var(--surface)" />
      <g className="pl-centro" key={`${ag.rot}${ag.titulo}`} style={{ animation: "pl-veu var(--dur-2) var(--ease-out) both" }}>
        <text className="pl-so-d" x={cx} y={cy - 26} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fontWeight="700" letterSpacing=".12em" fill="var(--now)">
          ● {ag.rot}
        </text>
        <text className="pl-so-d" x={cx} y={cy - 8} textAnchor="middle" fontFamily="var(--font-sans)" fontSize="12" fontWeight="650" fill="var(--ink)">
          {ag.titulo}
        </text>
        <text className="pl-falta" x={cx} y={cy + 24} textAnchor="middle" fontFamily="var(--font-display)" fontSize="32" fill="var(--ink)">
          {ag.falta}
        </text>
        {ag.prep && (
          <text className="pl-so-d" x={cx} y={cy + 42} textAnchor="middle" fontFamily="var(--font-sans)" fontSize="10.5" fill="var(--muted)">
            {ag.prep} {ag.ate}
          </text>
        )}
      </g>
      <g className="pl-ponteiro" style={{ transformOrigin: `${cx}px ${cy}px`, transform: `rotate(${giro}deg)` }}>
        <circle cx={cx} cy={cy - R} r="11" fill="var(--now)" opacity=".25" />
        <circle cx={cx} cy={cy - R} r="6.5" fill="#fff" stroke="var(--now)" strokeWidth="3" />
      </g>
    </svg>
  );
}

// ------------------------------------------------------------------- herói

function useDiaFechado(hoje: string) {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("planner:noite", cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener("planner:noite", cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => {
      try {
        return localStorage.getItem("planner:diaFechado") === hoje;
      } catch {
        return false;
      }
    },
    () => false,
  );
}

/** Hoje: lago com carpas, baixo e largo. A cena acompanha a proporção do bloco. rotina segue aceita, mas o lago não usa (era a casinha do jardim). */
export function Heroi({ agoraInicial, nome, dataExtenso, tagline, blocos, flores, rotina = null, proxima = null }: { agoraInicial: Agora; nome: string; dataExtenso: string; tagline: string; blocos: BlocoRel[]; flores: Flor[]; rotina?: EstadoRotina | null; proxima?: { tipo: "manha" | "noite"; texto: string } | null }) {
  const agora = useAgora(agoraInicial, 1000);
  const uid = useId().replace(/:/g, "");
  const parado = useMenosMovimento();
  const visivel = useAbaVisivel();
  const { abrir } = usePlanner();
  const fechado = useDiaFechado(agora.iso);
  const faseHora = fechado ? "noite" : faseDaHora(agora.hora);
  const fase: Fase = faseHora;
  // v6: os hábitos do Hoje mandam as flores na hora do toque (antes do servidor responder);
  // a lótus do hábito que acabou de ser feito vem com nova = true e abre sozinha.
  const [floresVivas, setFloresVivas] = useState<Flor[] | null>(null);
  const [nova, setNova] = useState<string | null>(null);
  useEffect(() => setFloresVivas(null), [flores]);
  useEffect(() => {
    let t = 0;
    const ouvir = (ev: Event) => {
      const d = (ev as CustomEvent<{ flores: Flor[]; nova: string | null }>).detail;
      setFloresVivas(d.flores);
      if (d.nova) {
        setNova(d.nova);
        clearTimeout(t);
        t = window.setTimeout(() => setNova(null), 1700);
      }
    };
    window.addEventListener("planner:flores", ouvir);
    return () => {
      window.removeEventListener("planner:flores", ouvir);
      clearTimeout(t);
    };
  }, []);
  const floresLago = (floresVivas ?? flores).map((f) => (nova && f.feito && f.nome === nova ? { ...f, nova: true } : f));
  // troca de fase com fade: a camada nova entra por cima da antiga
  const [camadas, setCamadas] = useState<{ fase: Fase; chave: number; rapida: boolean }[]>([{ fase, chave: 0, rapida: false }]);
  useEffect(() => {
    setCamadas((c) => (c[c.length - 1].fase === fase ? c : [...c.slice(-1), { fase, chave: Date.now(), rapida: false }]));
  }, [fase]);
  const [mostrar, setMostrar] = useState(true);
  useEffect(() => {
    if (camadas.length < 2) return;
    setMostrar(false);
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setMostrar(true)));
    const t = window.setTimeout(() => setCamadas((c) => c.slice(-1)), camadas[camadas.length - 1].rapida ? 650 : 1250);
    return () => {
      cancelAnimationFrame(r);
      clearTimeout(t);
    };
  }, [camadas]);

  // parallax leve (0,15× da rolagem), só no computador e sem "menos movimento"
  const terra = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(1600);
  useEffect(() => {
    const el = terra.current;
    if (!el) return;
    const medir = () => {
      const b = el.getBoundingClientRect();
      if (b.width && b.height) setW(Math.max(1200, Math.round((420 * b.width) / (b.height * 1.06) / 20) * 20));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (parado || !window.matchMedia("(min-width: 1024px)").matches) return;
    let raf = 0;
    const rolar = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = Math.min(window.scrollY, 600) * 0.15;
        terra.current?.querySelectorAll<HTMLElement>(".pl-camada").forEach((el) => (el.style.transform = `translateY(${y}px)`));
      });
    };
    window.addEventListener("scroll", rolar, { passive: true });
    return () => {
      window.removeEventListener("scroll", rolar);
      cancelAnimationFrame(raf);
    };
  }, [parado]);

  // peixes e vaga-lumes (SMIL) param com a aba escondida ou com o lago fora da tela
  const [naTela, setNaTela] = useState(true);
  useEffect(() => {
    const el = terra.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setNaTela(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    terra.current?.querySelectorAll("svg").forEach((s) => (visivel && naTela ? s.unpauseAnimations() : s.pauseAnimations()));
  }, [visivel, naTela, camadas]);

  // Dia fechado: a paisagem vira noite, e a saudação acompanha.
  const saud = fechado || agora.hora >= 18.5 ? "Boa noite" : agora.hora < 12 ? "Bom dia" : "Boa tarde";

  return (
    <section className="pl-hero pl-entra" data-fase={fase} style={{ ["--i" as string]: 0 }} aria-label="Hoje">
      <div className="pl-land" ref={terra}>
        {camadas.map((c, i) => (
          <div key={c.chave} className={`pl-camada ${c.rapida ? "rapida" : ""}`} style={{ opacity: i === camadas.length - 1 && camadas.length > 1 && !mostrar ? 0 : 1 }}>
            <Lago W={W} fase={c.fase} flores={floresLago} uid={`${uid}-${c.chave}`} acender={fechado && c.fase === "noite"} parado={parado} brotar={c.chave === 0} />
          </div>
        ))}
      </div>
      <div className="pl-hero-in">
        <div>
          <p className="pl-live">
            <i aria-hidden />
            {dataExtenso}
          </p>
          <h1 className="pl-hello">
            {saud}, <em>{nome}.</em>
          </h1>
          <p className="pl-tagline">{tagline}</p>
          <div className="pl-hacts">
            <button type="button" className="pl-btn-w" onClick={() => abrir("fechar")}>
              <MoonStar size={18} strokeWidth={1.8} />
              Fechar o dia
            </button>
            {proxima && (
              <span className="pl-chip pl-glass pl-rot-chip pl-hide-m">
                {proxima.tipo === "manha" ? <Sun size={14} strokeWidth={1.8} /> : <Moon size={14} strokeWidth={1.8} />}
                {proxima.texto}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
