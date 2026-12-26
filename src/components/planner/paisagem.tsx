import type { Fase, Flor } from "@/lib/planner-tipos";

/**
 * Paisagem do Hoje em "papel recortado": céu, morros, rio, casa, sol ou lua
 * num arco e o canteiro dos hábitos. desenho original (v4), todo em
 * SVG, reescrito em componente. Só decoração: aria-hidden, menos as flores,
 * que têm <title> com o nome e o estado do hábito.
 */

type Cores = {
  ceu: [string, string, string];
  sol: string;
  longe: string;
  meio: string;
  perto: string;
  frente: string;
  rio: string;
  arv: [string, string, string];
  casa: string;
  telhado: string;
  janela: string;
  nuvem: string;
  /** contorno de caneta */
  tinta: string;
  estrelas: number;
};

/**
 * Linha (21/12/2026): papel e aquarela em verde-musgo, com contorno de caneta
 * nos morros e borda tremida. Fica parecida com a paisagem dos vídeos de
 * referência, mas não igual.
 */
export const CORES_FASE: Record<Fase, Cores> = {
  amanhecer: { ceu: ["#F2D2B6", "#F3E3CC", "#DCE6DA"], sol: "#F6C46A", longe: "#E9CFA6", meio: "#CDBF94", perto: "#9DB88A", frente: "#6E9468", rio: "#9CBFC4", arv: ["#4F7A4A", "#D98A3D", "#A36B8C"], casa: "#FFFBF0", telhado: "#A2481C", janela: "#F6CB74", nuvem: "#FFF8EE", tinta: "#3A4A32", estrelas: 0 },
  dia: { ceu: ["#CFE2E4", "#E3EDE2", "#F1F1E2"], sol: "#F3C04A", longe: "#E8DDB5", meio: "#C3D6A0", perto: "#93BA86", frente: "#5E8C5F", rio: "#8DB7C4", arv: ["#3F6E45", "#D98A3D", "#A36B8C"], casa: "#FFFEF8", telhado: "#A2481C", janela: "#BFD9D6", nuvem: "#FFFFFF", tinta: "#2F4A32", estrelas: 0 },
  entardecer: { ceu: ["#E7B48E", "#D9A79A", "#9C8FA8"], sol: "#F2A65A", longe: "#D8A27E", meio: "#A88C86", perto: "#7E8A6E", frente: "#55684F", rio: "#A49BB8", arv: ["#3E5238", "#D9763F", "#9C5A78"], casa: "#F6E6D4", telhado: "#8C3B1A", janela: "#F6CB74", nuvem: "#F4D2BE", tinta: "#3A3A2C", estrelas: 0.35 },
  noite: { ceu: ["#0F1A16", "#17261F", "#22352B"], sol: "#F1EBCF", longe: "#2A3B2E", meio: "#22332A", perto: "#1B2A21", frente: "#14201A", rio: "#3D5A55", arv: ["#13201A", "#6E7F4E", "#7E5A6E"], casa: "#2F4034", telhado: "#25332A", janela: "#F6CB74", nuvem: "#2A3A30", tinta: "#0A120D", estrelas: 1 },
};

/** brotar: as flores crescem só na primeira paisagem; ao trocar de fase elas já estão lá (não somem nem brotam de novo). */
function Canteiro({ flores, c, pap, brotar = true, passo = 50 }: { flores: Flor[]; c: Cores; pap: string; brotar?: boolean; passo?: number }) {
  const noite = c.estrelas > 0;
  if (!flores.length) return null;
  return (
    <g>
      {flores.slice(0, 7).map((f, i) => {
        const x = 690 + i * passo + (i % 2 ? 4 : -2);
        const y = 364 + (i % 2 ? 4 : 0);
        const h = 30 + ((i * 7) % 10);
        return (
          <g key={i} transform={`translate(${x} ${y}) scale(1.3)`}>
            <g className={`pl-flor ${brotar ? "" : "pl-flor-fixa"}`} style={{ ["--i" as string]: i }} filter={`url(#${pap})`}>
              <title>{`${f.nome}: ${f.feito ? "feito hoje" : "ainda não"}`}</title>
              <path d={`M0 0 C-3 -${h * 0.4} 3 -${h * 0.7} 0 -${h}`} stroke={noite ? "#5E64B8" : c.arv[0]} strokeWidth="3" fill="none" strokeLinecap="round" />
              <path d={`M0 -${h * 0.38} C8 -${h * 0.5} 14 -${h * 0.42} 16 -${h * 0.3} C9 -${h * 0.24} 3 -${h * 0.28} 0 -${h * 0.38}Z`} fill={noite ? "#454CA6" : c.perto} />
              {f.feito ? (
                <g className="pl-petalas" transform={`translate(0 -${h})`}>
                  {[0, 72, 144, 216, 288].map((a) => (
                    <ellipse key={a} cx="0" cy="-8" rx="5.6" ry="8.5" fill={f.cor} transform={`rotate(${a})`} />
                  ))}
                  <circle r="4.6" fill="#FFE3A3" />
                </g>
              ) : (
                <path d={`M0 -${h + 13} C7 -${h + 6} 6 -${h} 0 -${h} C-6 -${h} -7 -${h + 6} 0 -${h + 13}Z`} fill={f.cor} opacity={noite ? 0.9 : 0.55} />
              )}
            </g>
          </g>
        );
      })}
    </g>
  );
}

const Nuvem = ({ x, y, s, c, pap }: { x: number; y: number; s: number; c: Cores; pap: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} filter={`url(#${pap})`}>
    <path d="M0 30 C0 12 22 6 34 16 C40 0 70 -2 80 14 C96 6 116 16 112 32 Z" fill={c.nuvem} opacity=".95" stroke={c.tinta} strokeWidth="1.4" strokeOpacity=".35" />
  </g>
);
const ArvR = ({ x, y, s, cor, pap }: { x: number; y: number; s: number; cor: string; pap: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} filter={`url(#${pap})`}>
    <rect x="-2.5" y="0" width="5" height="22" rx="2" fill="#5A4636" opacity=".8" />
    <circle cx="0" cy="-6" r="15" fill={cor} />
  </g>
);
const Cip = ({ x, y, s, cor, pap }: { x: number; y: number; s: number; cor: string; pap: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} filter={`url(#${pap})`}>
    <rect x="-2" y="2" width="4" height="14" fill="#5A4636" opacity=".8" />
    <path d="M0 -40 C10 -20 12 -2 0 4 C-12 -2 -10 -20 0 -40Z" fill={cor} />
  </g>
);

/** uid: prefixo dos ids do SVG (cada paisagem na página precisa do seu). acender: estrelas acendem uma a uma (Fechar o dia). parado: sem o pisca das estrelas (menos movimento). */
export type EstadoRotina = { tipo: "manha" | "noite"; feitos: number; total: number };

/**
 * A casa responde à rotina da janela atual (movimento 29). Manhã: um pássaro por
 * passo feito (até 5), cortinas abrindo e fumaça na chaminé ao fechar. Noite: a
 * luz da janela baixa a cada passo e apaga ao fechar.
 */
function Casa({ c, luz, rot, pap }: { c: Cores; luz: boolean; rot: EstadoRotina | null; pap: string }) {
  const p = rot && rot.total ? Math.min(1, rot.feitos / rot.total) : 0;
  const fim = !!rot && rot.total > 0 && rot.feitos >= rot.total;
  const manha = rot?.tipo === "manha";
  const noiteR = rot?.tipo === "noite";
  const luzJ = noiteR ? (fim ? 0.15 : 1 - 0.85 * p) : 1;
  const cort = manha ? 1 - p : 0; // cada cortina cobre até metade da janela
  const aves = manha ? [[-46, -46], [-14, -66], [26, -56], [62, -74], [92, -48]].slice(0, Math.min(5, rot!.feitos)) : [];
  return (
    <g transform="translate(700 198)">
      {aves.map(([x, y], i) => (
        <path key={i} className="pl-passaro" d={`M${x} ${y} l7 5 7-5`} stroke={c.tinta} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".6" />
      ))}
      <g filter={`url(#${pap})`}>
        {manha && fim && <path className="pl-fumaca" d="M37 -2 C31 -12 43 -18 37 -30 C31 -40 43 -46 37 -58" stroke={c.nuvem} strokeWidth="4.5" fill="none" strokeLinecap="round" opacity=".75" />}
        <rect x="33" y="0" width="7" height="14" fill={c.telhado} />
        <rect x="0" y="18" width="46" height="34" fill={c.casa} />
        <path d="M-6 20 L23 -4 L52 20Z" fill={c.telhado} />
        <rect className="pl-janela" x="17" y="28" width="12" height="12" rx="2" fill={c.janela} style={{ opacity: luzJ }} />
        {manha && (
          <>
            <rect className="pl-cortina" x="17" y="28" width="6" height="12" fill={c.telhado} opacity=".85" style={{ transform: `scaleX(${cort})`, transformOrigin: "17px 34px" }} />
            <rect className="pl-cortina" x="23" y="28" width="6" height="12" fill={c.telhado} opacity=".85" style={{ transform: `scaleX(${cort})`, transformOrigin: "29px 34px" }} />
          </>
        )}
        {luz && !(noiteR && fim) && <circle className="pl-janela" cx="23" cy="34" r="22" fill={c.janela} style={{ opacity: 0.22 * luzJ }} />}
      </g>
    </g>
  );
}

/** Casinhas a mais, só quando a cena é larga. */
const Casinha = ({ x, y, s, c, luz, pap }: { x: number; y: number; s: number; c: Cores; luz: boolean; pap: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} filter={`url(#${pap})`}>
    <path d="M0 40 V14 L20 -4 L40 14 V40Z" fill={c.casa} />
    <path d="M-5 15 L20 -8 L45 15 L40 19 L20 2 L0 19Z" fill={c.telhado} />
    <path d="M13 40 V26 A7 7 0 0 1 27 26 V40Z" fill={c.janela} />
    {luz && <circle cx="20" cy="30" r="26" fill={c.janela} opacity=".20" />}
  </g>
);

/**
 * W: largura do desenho (a altura é sempre 420). Passe a proporção do bloco e a
 * cena cresce para os lados, sem ampliar nem cortar o céu e o chão.
 */
export function Paisagem({ W = 1200, fase, hora, flores = [], uid, acender = false, parado = false, brotar = true, rotina = null }: { W?: number; fase: Fase; hora: number; flores?: Flor[]; uid: string; acender?: boolean; parado?: boolean; brotar?: boolean; rotina?: EstadoRotina | null }) {
  const c = CORES_FASE[fase];
  const noite = fase === "noite";
  const t = noite ? ((hora + 24 - 18) % 24) / 12 : Math.min(1, Math.max(0, (hora - 6) / 12));
  const sx = 520 + 460 * t;
  const sy = Math.round((236 - 176 * Math.sin(Math.PI * t)) * 100) / 100;
  const id = (n: string) => `${uid}-${n}`;
  const pap = id("pap");
  const luz = noite || fase === "entardecer";
  const k = W / 1200;
  const dx = Math.round((W - 1200) * 0.52);
  const f = (x: number) => Math.round(x * W);
  const largo = W > 1500;
  const ultra = W > 2000;
  const morro = `scale(${k.toFixed(4)} 1)`;
  const esquerda = ultra ? 0.36 : largo ? 0.48 : 0.135;
  return (
    <svg viewBox={`0 0 ${W} 420`} preserveAspectRatio="xMidYMid slice" aria-hidden={flores.length ? undefined : true} role={flores.length ? "img" : undefined} aria-label={flores.length ? `${flores.filter((f) => f.feito).length} de ${flores.length} hábitos floresceram hoje` : undefined}>
      <defs>
        <linearGradient id={id("ceu")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.ceu[0]} />
          <stop offset=".55" stopColor={c.ceu[1]} />
          <stop offset="1" stopColor={c.ceu[2]} />
        </linearGradient>
        <radialGradient id={id("halo")}>
          <stop offset="0" stopColor={c.sol} stopOpacity=".55" />
          <stop offset="1" stopColor={c.sol} stopOpacity="0" />
        </radialGradient>
        {/* borda tremida, como desenhado à mão, e uma sombra de papel bem leve */}
        <filter id={pap} x="-10%" y="-30%" width="120%" height="160%">
          <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves={2} seed={7} result="r" />
          <feDisplacementMap in="SourceGraphic" in2="r" scale="5" xChannelSelector="R" yChannelSelector="G" result="d" />
          <feDropShadow in="d" dx="0" dy="-2" stdDeviation="1.6" floodColor="#1b2a1b" floodOpacity=".14" />
        </filter>
        <filter id={id("grao")}>
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves={3} stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .55 0" />
        </filter>
        <linearGradient id={id("vela")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b2a1b" stopOpacity="0" />
          <stop offset="1" stopColor="#1b2a1b" stopOpacity={noite ? 0.3 : 0.1} />
        </linearGradient>
      </defs>
      <rect width={W} height="420" fill={`url(#${id("ceu")})`} />
      {c.estrelas > 0 && (
        <g>
          {Array.from({ length: Math.round(46 * k) }, (_, i) => {
            const x = (i * 263) % W;
            const y = ((i * 97) % 190) + 8;
            const r = i % 5 === 0 ? 1.8 : 1.1;
            return (
              <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={(0.45 + ((i * 7) % 5) / 10) * c.estrelas} className={acender ? "pl-estrela-acende" : undefined} style={acender ? { ["--i" as string]: i } : undefined}>
                {!parado && <animate attributeName="opacity" values={`${0.3 * c.estrelas};${c.estrelas};${0.3 * c.estrelas}`} dur={`${3 + (i % 4)}s`} repeatCount="indefinite" />}
              </circle>
            );
          })}
        </g>
      )}
      <g transform={`translate(${dx} 0)`}>
      <circle cx={sx} cy={sy} r="120" fill={`url(#${id("halo")})`} />
      {noite && rotina?.tipo === "noite" && rotina.total > 0 && rotina.feitos >= rotina.total && (
        <g>
          <circle className="pl-halo-lua" cx={sx} cy={sy} r="64" fill={c.sol} opacity=".16" />
          {[[630, 36], [686, 118], [744, 58], [806, 22], [824, 140], [600, 150]].map(([x, y], i) => (
            <path key={i} className="pl-estrela-nova" style={{ ["--i" as string]: i }} d={`M${x} ${y - 5} L${x + 1.4} ${y - 1.4} L${x + 5} ${y} L${x + 1.4} ${y + 1.4} L${x} ${y + 5} L${x - 1.4} ${y + 1.4} L${x - 5} ${y} L${x - 1.4} ${y - 1.4}Z`} fill="#fff" opacity=".9" />
          ))}
        </g>
      )}
      <g filter={`url(#${pap})`}>
        <circle cx={sx} cy={sy} r={noite ? 30 : 40} fill={c.sol} stroke={c.tinta} strokeWidth="1.6" strokeOpacity=".4" />
        {noite && <circle cx={sx + 12} cy={sy - 8} r="26" fill={c.ceu[1]} />}
      </g>
      <g className="pl-nuvens">
        <Nuvem x={560} y={150} s={0.7} c={c} pap={pap} />
        <Nuvem x={740} y={36} s={0.8} c={c} pap={pap} />
        <Nuvem x={1010} y={110} s={1.2} c={c} pap={pap} />
        {largo && <Nuvem x={1330} y={46} s={0.9} c={c} pap={pap} />}
        {largo && <Nuvem x={180} y={70} s={0.8} c={c} pap={pap} />}
      </g>
      {!noite && <path d="M540 92 l8 6 8-6 M566 78 l6 5 6-5" stroke={c.tinta} strokeWidth="2" fill="none" opacity=".55" strokeLinecap="round" />}
      </g>
      <path transform={morro} filter={`url(#${pap})`} fill={c.longe} stroke={c.tinta} strokeWidth="1.8" strokeOpacity=".55" vectorEffect="non-scaling-stroke" d="M0 205 C120 160 250 175 380 198 S640 150 800 178 S1060 160 1200 182 V420 H0Z" />
      <path transform={morro} filter={`url(#${pap})`} fill={c.meio} stroke={c.tinta} strokeWidth="1.8" strokeOpacity=".55" vectorEffect="non-scaling-stroke" d="M0 262 C160 222 320 250 470 240 S760 205 930 238 S1120 228 1200 236 V420 H0Z" />
      <ArvR x={f(esquerda)} y={236} s={1} cor={c.arv[1]} pap={pap} />
      <Cip x={f(esquerda) + 42} y={246} s={1} cor={c.arv[0]} pap={pap} />
      <ArvR x={f(0.9)} y={224} s={0.9} cor={c.arv[2]} pap={pap} />
      {largo && (
        <>
          <ArvR x={f(0.47)} y={224} s={0.8} cor={c.arv[2]} pap={pap} />
          <Casinha x={f(0.79)} y={176} s={1} c={c} luz={luz} pap={pap} />
          <Cip x={f(0.83)} y={220} s={0.9} cor={c.arv[0]} pap={pap} />
          {ultra && <Casinha x={f(0.41)} y={196} s={0.9} c={c} luz={luz} pap={pap} />}
        </>
      )}
      <g transform={`translate(${dx} 0)`}>
        <Casa c={c} luz={luz} rot={rotina} pap={pap} />
      </g>
      <path transform={morro} filter={`url(#${pap})`} fill={c.perto} stroke={c.tinta} strokeWidth="1.8" strokeOpacity=".55" vectorEffect="non-scaling-stroke" d="M0 316 C200 284 380 318 590 300 S960 280 1200 306 V420 H0Z" />
      <g transform={`translate(${dx} 0)`}>
      <path d="M640 420 C600 380 700 350 650 318 S560 296 600 284" stroke={c.rio} strokeWidth="26" fill="none" strokeLinecap="round" opacity=".9" />
      <Cip x={420} y={306} s={1.25} cor={c.arv[0]} pap={pap} />
      <Cip x={450} y={312} s={0.9} cor={c.arv[0]} pap={pap} />
      <ArvR x={770} y={300} s={1.2} cor={c.arv[1]} pap={pap} />
      <ArvR x={980} y={304} s={1} cor={c.arv[0]} pap={pap} />
      {fase === "dia" && (
        <g className="pl-pipa" transform="translate(660 120) rotate(-12)">
          <path d="M0 -26 L18 0 L0 26 L-18 0Z" fill="#E25B70" />
          <path d="M0 -26 L0 26 M-18 0 L18 0" stroke="#fff" strokeWidth="1.6" opacity=".7" />
          <path d="M0 26 C 8 60, -14 90, 10 130" stroke={c.tinta} strokeWidth="1.4" fill="none" opacity=".5" />
        </g>
      )}
      </g>
      {largo && (
        <>
          <ArvR x={f(0.8)} y={300} s={1.3} cor={c.arv[2]} pap={pap} />
          <Cip x={f(0.86)} y={300} s={1.3} cor={c.arv[0]} pap={pap} />
          <Cip x={f(0.875)} y={306} s={0.95} cor={c.arv[0]} pap={pap} />
          {ultra && <ArvR x={f(0.385)} y={312} s={1.1} cor={c.arv[1]} pap={pap} />}
        </>
      )}
      <path transform={morro} filter={`url(#${pap})`} fill={c.frente} stroke={c.tinta} strokeWidth="1.8" strokeOpacity=".55" vectorEffect="non-scaling-stroke" d="M0 372 C180 346 340 372 560 360 S940 340 1200 366 V420 H0Z" />
      <ArvR x={f(0.075)} y={360} s={1.4} cor={c.arv[2]} pap={pap} />
      <ArvR x={f(0.95)} y={356} s={1.3} cor={c.arv[1]} pap={pap} />
      <g transform={`translate(${dx} 0)`}>
        <Canteiro flores={flores} c={c} pap={pap} brotar={brotar} passo={largo ? 64 : 50} />
      </g>
      <rect width={W} height="420" fill={`url(#${id("vela")})`} />
      <rect width={W} height="420" filter={`url(#${id("grao")})`} opacity=".10" style={{ mixBlendMode: "overlay" }} />
    </svg>
  );
}
