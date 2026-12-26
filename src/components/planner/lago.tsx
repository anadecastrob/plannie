import { CORES_FASE } from "@/components/planner/paisagem";
import type { Fase, Flor } from "@/lib/planner-tipos";

/**
 * Lago do Hoje: no lugar do jardim, um lago visto
 * de cima com carpas e peixinhos nadando. Desenho original no traço "Linha":
 * contorno de caneta, borda tremida nas folhas e pedras, cores de papel e
 * sálvia. Cada hábito é uma flor de lótus: aberta quando feito, botão quando não.
 *
 * Movimento em SVG (animateMotion), sem JavaScript por quadro. Com "menos
 * movimento" os peixes ficam parados, cada um num ponto do caminho. O filtro de
 * borda tremida fica só no que não se mexe, para não pesar no computador.
 */

type CoresLago = { agua: [string, string, string]; folha: string; folha2: string; pedra: string; musgo: string; brilho: string; sombra: string };

const LAGO: Record<Fase, CoresLago> = {
  amanhecer: { agua: ["#EBDCC9", "#C4D8CE", "#97BDB6"], folha: "#86A86E", folha2: "#B5CB94", pedra: "#7B806F", musgo: "#9DB07A", brilho: "#FFF7EA", sombra: "#2B3D33" },
  dia: { agua: ["#D7EBE2", "#A8D1C7", "#79B1AA"], folha: "#76A464", folha2: "#A9CB8A", pedra: "#6E7A6B", musgo: "#94B072", brilho: "#FFFFFF", sombra: "#1F3A33" },
  entardecer: { agua: ["#E9C6AE", "#B9B2B2", "#8798A8"], folha: "#6E8A5E", folha2: "#9DAF7E", pedra: "#6A6460", musgo: "#8C9A68", brilho: "#FFE9D6", sombra: "#2A2A33" },
  noite: { agua: ["#1B302E", "#1F3C39", "#244641"], folha: "#3E6146", folha2: "#5A7E55", pedra: "#1E2A25", musgo: "#334A30", brilho: "#DDE9D8", sombra: "#000000" },
};

/** Valores com 2 casas: servidor e navegador precisam desenhar igual (hidratação). */
const r2 = (n: number) => Math.round(n * 100) / 100;
const grau = (a: number) => (a * Math.PI) / 180;

/** Laço quase oval, com as quatro curvas um pouco tortas (fica mais vivo). horario=false nada ao contrário. */
function laco(cx: number, cy: number, rx: number, ry: number, horario = true, torto = 0.08) {
  const k = 0.5523;
  const a = 1 + torto;
  const b = 1 - torto;
  const p = (x: number, y: number) => `${r2(x)} ${r2(y)}`;
  const d = horario
    ? `M${p(cx + rx, cy)} C${p(cx + rx, cy + ry * k * a)} ${p(cx + rx * k * b, cy + ry)} ${p(cx, cy + ry)} C${p(cx - rx * k * a, cy + ry)} ${p(cx - rx, cy + ry * k * b)} ${p(cx - rx, cy)} C${p(cx - rx, cy - ry * k * a)} ${p(cx - rx * k * b, cy - ry)} ${p(cx, cy - ry)} C${p(cx + rx * k * a, cy - ry)} ${p(cx + rx, cy - ry * k * b)} ${p(cx + rx, cy)}Z`
    : `M${p(cx + rx, cy)} C${p(cx + rx, cy - ry * k * a)} ${p(cx + rx * k * b, cy - ry)} ${p(cx, cy - ry)} C${p(cx - rx * k * a, cy - ry)} ${p(cx - rx, cy - ry * k * b)} ${p(cx - rx, cy)} C${p(cx - rx, cy + ry * k * a)} ${p(cx - rx * k * b, cy + ry)} ${p(cx, cy + ry)} C${p(cx + rx * k * a, cy + ry)} ${p(cx + rx, cy + ry * k * b)} ${p(cx + rx, cy)}Z`;
  return d;
}

/** Ponto e direção num oval (para os peixes parados). */
function pose(cx: number, cy: number, rx: number, ry: number, horario: boolean, ang: number) {
  const t = grau(ang);
  const x = cx + rx * Math.cos(t);
  const y = horario ? cy + ry * Math.sin(t) : cy - ry * Math.sin(t);
  const dx = -rx * Math.sin(t);
  const dy = horario ? ry * Math.cos(t) : -ry * Math.cos(t);
  return { x: r2(x), y: r2(y), rot: r2((Math.atan2(dy, dx) * 180) / Math.PI) };
}

// ---------------------------------------------------------------- peixes

type Tipo = "kohaku" | "tancho" | "showa" | "ogon" | "laranja" | "peixinho";

const CORPO = "M36 0 C35 -9 23 -14 7 -13.5 C-9 -13 -23 -7.5 -33 -2.5 L-33 2.5 C-23 7.5 -9 13 7 13.5 C23 14 35 9 36 0Z";
const RABO = "M-31 0 C-39 -6 -49 -17 -62 -15 C-56 -7 -54 -3 -49 0 C-54 3 -56 7 -62 15 C-49 17 -39 6 -31 0Z";
const BARB_E = "M15 -11 C9 -23 0 -26 -4 -22 C0 -17 7 -13 15 -11Z";
const BARB_D = "M15 11 C9 23 0 26 -4 22 C0 17 7 13 15 11Z";

const BASE: Record<Tipo, string> = { kohaku: "#FBF4E8", tancho: "#FBF4E8", showa: "#2A2622", ogon: "#E8B13F", laranja: "#E7732E", peixinho: "#7E9AA2" };

function Manchas({ tipo }: { tipo: Tipo }) {
  const ver = "#D5432B";
  if (tipo === "kohaku")
    return (
      <>
        <ellipse cx="20" cy="-3" rx="11" ry="9" fill={ver} />
        <ellipse cx="-4" cy="4" rx="13" ry="8" fill={ver} />
        <ellipse cx="-22" cy="-2" rx="7" ry="5" fill={ver} />
      </>
    );
  if (tipo === "tancho") return <circle cx="24" cy="0" r="6.5" fill={ver} />;
  if (tipo === "showa")
    return (
      <>
        <ellipse cx="19" cy="2" rx="10" ry="8" fill={ver} />
        <ellipse cx="2" cy="-6" rx="9" ry="6" fill="#F4EDE0" />
        <ellipse cx="-14" cy="5" rx="10" ry="6" fill={ver} />
      </>
    );
  if (tipo === "ogon") return <path d="M30 0 C10 -3 -10 -2 -30 0 C-10 2 10 3 30 0Z" fill="#F7D987" />;
  if (tipo === "laranja") return <ellipse cx="4" cy="-4" rx="14" ry="6" fill="#F7E2C9" opacity=".9" />;
  return <path d="M30 -2 C10 -5 -10 -4 -30 -1" stroke="#C9DADD" strokeWidth="3" fill="none" />;
}

/** Peixe visto de cima, de frente para a direita (+x). O rabo balança. */
function Peixe({ tipo, tinta, uid, parado, ritmo }: { tipo: Tipo; tinta: string; uid: string; parado: boolean; ritmo: number }) {
  const veu = tipo === "laranja" || tipo === "kohaku";
  const rabo = veu ? "#F3E6D6" : BASE[tipo];
  const dur = `${ritmo}s`;
  return (
    <g>
      <g>
        {!parado && <animateTransform attributeName="transform" type="rotate" values="-17 -31 0;17 -31 0;-17 -31 0" dur={dur} repeatCount="indefinite" />}
        <path d={RABO} fill={rabo} opacity={veu ? 0.85 : 1} stroke={tinta} strokeWidth="1.1" strokeOpacity=".6" />
      </g>
      <g opacity=".8">
        <g>
          {!parado && <animateTransform attributeName="transform" type="rotate" values="0 14 -11;-16 14 -11;0 14 -11" dur={dur} repeatCount="indefinite" />}
          <path d={BARB_E} fill={rabo} stroke={tinta} strokeWidth="1" strokeOpacity=".5" />
        </g>
        <g>
          {!parado && <animateTransform attributeName="transform" type="rotate" values="0 14 11;16 14 11;0 14 11" dur={dur} repeatCount="indefinite" />}
          <path d={BARB_D} fill={rabo} stroke={tinta} strokeWidth="1" strokeOpacity=".5" />
        </g>
      </g>
      <path d={CORPO} fill={BASE[tipo]} />
      <g clipPath={`url(#${uid}-corpo)`}>
        <Manchas tipo={tipo} />
      </g>
      <path d={CORPO} fill="none" stroke={tinta} strokeWidth="1.2" strokeOpacity=".7" />
      <path d="M26 -3 C24 -1 24 1 26 3" stroke={tinta} strokeWidth="1" fill="none" strokeOpacity=".45" />
      <circle cx="29" cy="-5.5" r="1.4" fill={tinta} />
      <circle cx="29" cy="5.5" r="1.4" fill={tinta} />
    </g>
  );
}

type Nado = { tipo: Tipo; cx: number; cy: number; rx: number; ry: number; horario: boolean; s: number; vel: number; atraso: number; ang: number };

/** Os peixes e seus laços, distribuídos pela largura da cena. */
function cardume(W: number): Nado[] {
  const f = (x: number) => r2(x * W);
  const base: Nado[] = [
    { tipo: "kohaku", cx: f(0.6), cy: 215, rx: f(0.3), ry: 135, horario: true, s: 1.15, vel: 42, atraso: 0, ang: 30 },
    { tipo: "showa", cx: f(0.42), cy: 225, rx: f(0.27), ry: 118, horario: false, s: 1.05, vel: 36, atraso: 20, ang: 200 },
    { tipo: "ogon", cx: f(0.76), cy: 200, rx: f(0.17), ry: 120, horario: true, s: 0.95, vel: 46, atraso: 6, ang: 120 },
    { tipo: "tancho", cx: f(0.5), cy: 235, rx: f(0.42), ry: 150, horario: false, s: 1.25, vel: 34, atraso: 31, ang: 330 },
    { tipo: "laranja", cx: f(0.86), cy: 265, rx: f(0.09), ry: 92, horario: false, s: 0.75, vel: 40, atraso: 3, ang: 250 },
    { tipo: "laranja", cx: f(0.24), cy: 205, rx: f(0.19), ry: 128, horario: true, s: 0.85, vel: 44, atraso: 12, ang: 80 },
  ];
  // um cardume de peixinhos no mesmo caminho, um atrás do outro
  const fila: Nado[] = [0, 1, 2, 3].map((i) => ({ tipo: "peixinho", cx: f(0.66), cy: 150, rx: f(0.2), ry: 80, horario: false, s: 0.36 - (i % 2) * 0.04, vel: 62, atraso: 40 + i * 0.7, ang: 140 + i * 5 }));
  const largo: Nado[] =
    W > 2000
      ? [
          { tipo: "kohaku", cx: f(0.18), cy: 250, rx: f(0.14), ry: 110, horario: false, s: 1, vel: 40, atraso: 9, ang: 160 },
          { tipo: "ogon", cx: f(0.9), cy: 160, rx: f(0.08), ry: 90, horario: true, s: 0.85, vel: 44, atraso: 17, ang: 300 },
        ]
      : [];
  return [...base, ...largo, ...fila];
}

function Nadando({ n, tinta, sombra, uid, parado, i }: { n: Nado; tinta: string; sombra: string; uid: string; parado: boolean; i: number }) {
  const d = laco(n.cx, n.cy, n.rx, n.ry, n.horario);
  const volta = 2 * Math.PI * Math.sqrt((n.rx * n.rx + n.ry * n.ry) / 2);
  const dur = r2(volta / n.vel);
  const ritmo = r2(n.tipo === "peixinho" ? 0.55 : 1.1 + (i % 3) * 0.18);
  const corpo = (
    <>
      <g transform={`translate(6 10) scale(${n.s})`} opacity=".16">
        <path d={CORPO} fill={sombra} />
        <path d={RABO} fill={sombra} />
      </g>
      <g transform={`scale(${n.s})`}>
        <Peixe tipo={n.tipo} tinta={tinta} uid={uid} parado={parado} ritmo={ritmo} />
      </g>
    </>
  );
  if (parado) {
    const p = pose(n.cx, n.cy, n.rx, n.ry, n.horario, n.ang);
    return <g transform={`translate(${p.x} ${p.y}) rotate(${p.rot})`}>{corpo}</g>;
  }
  return (
    <g>
      <animateMotion dur={`${dur}s`} begin={`-${r2(n.atraso + (n.ang / 360) * dur)}s`} repeatCount="indefinite" rotate="auto" path={d} />
      {corpo}
    </g>
  );
}

// ------------------------------------------------------- folhas e lótus

/** Vitória-régia vista de cima: um círculo com o corte em V. */
function Folha({ x, y, r, rot, c, tinta }: { x: number; y: number; r: number; rot: number; c: CoresLago; tinta: string }) {
  const a1 = grau(rot + 13);
  const a2 = grau(rot - 13);
  const p1 = `${r2(x + r * Math.cos(a1))} ${r2(y + r * Math.sin(a1))}`;
  const p2 = `${r2(x + r * Math.cos(a2))} ${r2(y + r * Math.sin(a2))}`;
  return (
    <g>
      <path d={`M${x} ${y} L${p1} A${r} ${r} 0 1 1 ${p2}Z`} fill={c.folha} stroke={tinta} strokeWidth="1.4" strokeOpacity=".55" strokeLinejoin="round" />
      <circle cx={x} cy={y} r={r2(r * 0.55)} fill={c.folha2} opacity=".35" />
      {[40, 95, 150, 205, 260, 315].map((a) => {
        const t = grau(rot + a);
        return <path key={a} d={`M${x} ${y} L${r2(x + r * 0.82 * Math.cos(t))} ${r2(y + r * 0.82 * Math.sin(t))}`} stroke={c.folha2} strokeWidth="1.2" opacity=".55" />;
      })}
    </g>
  );
}

function Lotus({ f, i, brotar, tinta }: { f: Flor; i: number; brotar: boolean; tinta: string }) {
  const R = 24;
  if (!f.feito)
    return (
      <g>
        <title>{`${f.nome}: ainda não`}</title>
        <g className={`pl-lotus ${brotar ? "" : "pl-lotus-fixa"}`} style={{ ["--i" as string]: i }}>
          <ellipse cx="0" cy="0" rx="9" ry="14" fill={f.cor} opacity=".75" stroke={tinta} strokeWidth="1" strokeOpacity=".5" transform="rotate(-25)" />
          <path d="M0 -13 C4 -5 4 5 0 13" stroke="#FFF6EE" strokeWidth="1.2" fill="none" opacity=".7" transform="rotate(-25)" />
        </g>
      </g>
    );
  return (
    <g className={f.nova ? "pl-lotus-nasce" : undefined}>
      <title>{`${f.nome}: feito hoje`}</title>
      <g className={`pl-lotus ${brotar ? "" : "pl-lotus-fixa"}`} style={{ ["--i" as string]: i }}>
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <ellipse key={a} cx="0" cy={-R * 0.62} rx={R * 0.33} ry={R * 0.62} fill={f.cor} opacity=".88" stroke={tinta} strokeWidth=".9" strokeOpacity=".45" transform={`rotate(${a})`} />
        ))}
        {[22.5, 112.5, 202.5, 292.5].map((a) => (
          <ellipse key={a} cx="0" cy={-R * 0.42} rx={R * 0.27} ry={R * 0.46} fill="#FFF6EE" opacity=".92" stroke={tinta} strokeWidth=".8" strokeOpacity=".35" transform={`rotate(${a})`} />
        ))}
        <circle r={R * 0.24} fill="#F3C64A" stroke={tinta} strokeWidth=".9" strokeOpacity=".5" />
        {[0, 72, 144, 216, 288].map((a) => (
          <circle key={a} cx={r2(Math.cos(grau(a)) * 2)} cy={r2(Math.sin(grau(a)) * 2)} r=".9" fill="#B9822A" />
        ))}
      </g>
    </g>
  );
}

/** Tufo de folhas da margem, visto de cima. */
function Tufo({ x, y, s, ang, c, tinta, pap }: { x: number; y: number; s: number; ang: number; c: CoresLago; tinta: string; pap: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${ang}) scale(${s})`} filter={`url(#${pap})`}>
      {[-70, -45, -20, 5, 30, 55, 80].map((a, i) => (
        <path key={a} d="M0 0 C6 -20 6 -44 0 -64 C-6 -44 -6 -20 0 0Z" transform={`rotate(${a}) scale(${0.8 + (i % 3) * 0.15})`} fill={i % 2 ? c.musgo : c.folha} stroke={tinta} strokeWidth="1.2" strokeOpacity=".5" />
      ))}
    </g>
  );
}

const Pedra = ({ x, y, rx, ry, c, tinta, pap }: { x: number; y: number; rx: number; ry: number; c: CoresLago; tinta: string; pap: string }) => (
  <g filter={`url(#${pap})`}>
    <ellipse cx={x + 5} cy={y + 8} rx={rx} ry={ry} fill={c.sombra} opacity=".18" />
    <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={c.pedra} stroke={tinta} strokeWidth="1.4" strokeOpacity=".55" />
    <ellipse cx={x - rx * 0.2} cy={y - ry * 0.25} rx={rx * 0.55} ry={ry * 0.45} fill={c.musgo} opacity=".55" />
  </g>
);

// ------------------------------------------------------------------- cena

/** Mesmas regras da Paisagem: W é a largura (altura 420), uid prefixa os ids, parado tira o movimento. */
export function Lago({ W = 1200, fase, flores = [], uid, acender = false, parado = false, brotar = true }: { W?: number; fase: Fase; flores?: Flor[]; uid: string; acender?: boolean; parado?: boolean; brotar?: boolean }) {
  const c = LAGO[fase];
  const tinta = CORES_FASE[fase].tinta;
  const noite = fase === "noite";
  const id = (n: string) => `${uid}-${n}`;
  const pap = id("pap");
  const f = (x: number) => r2(x * W);
  const largo = W > 1500;

  // folhas com lótus (uma por hábito), do meio para a direita, longe do texto
  const casas: [number, number, number][] = [
    [0.62, 304, 46],
    [0.7, 120, 42],
    [0.79, 322, 50],
    [0.86, 200, 44],
    [0.95, 306, 42],
    [0.565, 168, 38],
    [0.93, 84, 38],
  ];
  const soltas: [number, number, number][] = [
    [0.04, 396, 56],
    [0.13, 14, 42],
    [0.36, 410, 46],
    [0.47, 22, 34],
    [0.995, 214, 54],
    ...(largo ? ([[0.27, 416, 40], [0.74, 420, 42], [0.53, 400, 30]] as [number, number, number][]) : []),
  ];
  const feitos = flores.filter((x) => x.feito).length;
  const luzes = Array.from({ length: noite ? 12 : 0 }, (_, i) => ({ x: f(0.5 + ((i * 37) % 50) / 100), y: 30 + ((i * 71) % 330), r: i % 3 ? 1.8 : 2.6 }));
  const brilhos = Array.from({ length: Math.round(16 * (W / 1200)) }, (_, i) => ({ x: (i * 211 + 60) % W, y: 24 + ((i * 89) % 372), w: 26 + (i % 4) * 10 }));
  const ondas: [number, number][] = [
    [f(0.7), 220],
    [f(0.53), 330],
    [f(0.88), 120],
  ];

  return (
    <svg viewBox={`0 0 ${W} 420`} preserveAspectRatio="xMidYMid slice" aria-hidden={flores.length ? undefined : true} role={flores.length ? "img" : undefined} aria-label={flores.length ? `Lago do dia: ${feitos} de ${flores.length} lótus abertas, uma por hábito feito` : undefined}>
      <defs>
        <radialGradient id={id("agua")} cx="62%" cy="46%" r="75%">
          <stop offset="0" stopColor={c.agua[0]} />
          <stop offset=".55" stopColor={c.agua[1]} />
          <stop offset="1" stopColor={c.agua[2]} />
        </radialGradient>
        <filter id={pap} x="-15%" y="-15%" width="130%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency=".04" numOctaves={2} seed={11} result="r" />
          <feDisplacementMap in="SourceGraphic" in2="r" scale="4" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <clipPath id={id("corpo")}>
          <path d={CORPO} />
        </clipPath>
        <linearGradient id={id("vela")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0d1a16" stopOpacity="0" />
          <stop offset="1" stopColor="#0d1a16" stopOpacity={noite ? 0.32 : 0.08} />
        </linearGradient>
      </defs>

      <rect width={W} height="420" fill={`url(#${id("agua")})`} />

      {/* fundo: seixos e o reflexo do céu */}
      <g opacity={noite ? 0.3 : 0.13}>
        {Array.from({ length: Math.round(26 * (W / 1200)) }, (_, i) => (
          <ellipse key={i} cx={(i * 157 + 40) % W} cy={12 + ((i * 113) % 400)} rx={5 + (i % 4) * 3} ry={4 + (i % 3) * 2} fill={c.sombra} transform={`rotate(${(i * 37) % 180} ${(i * 157 + 40) % W} ${12 + ((i * 113) % 400)})`} />
        ))}
      </g>
      {noite ? (
        <g>
          <ellipse cx={f(0.72)} cy="104" rx="70" ry="24" fill="#F1EBCF" opacity=".12" />
          <ellipse cx={f(0.72)} cy="104" rx="30" ry="10" fill="#F1EBCF" opacity=".22" />
        </g>
      ) : (
        <g stroke={c.brilho} strokeWidth="2" strokeLinecap="round" fill="none" opacity=".45">
          {brilhos.map((b, i) => (
            <path key={i} d={`M${b.x} ${b.y} c${b.w * 0.25} -5 ${b.w * 0.5} 5 ${b.w * 0.75} 0 s${b.w * 0.2} -4 ${b.w * 0.3} -2`} />
          ))}
        </g>
      )}

      {/* os peixes nadam por baixo das folhas */}
      {cardume(W).map((n, i) => (
        <Nadando key={i} n={n} i={i} tinta={tinta} sombra={c.sombra} uid={uid} parado={parado} />
      ))}

      {!parado &&
        ondas.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="4" fill="none" stroke={c.brilho} strokeWidth="1.6">
            <animate attributeName="r" values="4;38" dur="5.5s" begin={`${-i * 1.8}s`} repeatCount="indefinite" />
            <animate attributeName="opacity" values=".6;0" dur="5.5s" begin={`${-i * 1.8}s`} repeatCount="indefinite" />
          </circle>
        ))}

      <g filter={`url(#${pap})`}>
        {soltas.map(([x, y, r], i) => (
          <Folha key={`s${i}`} x={f(x)} y={y} r={r} rot={(i * 67) % 360} c={c} tinta={tinta} />
        ))}
        {casas.slice(0, Math.max(flores.length, 3)).map(([x, y, r], i) => (
          <Folha key={`c${i}`} x={f(x)} y={y} r={r} rot={(i * 83 + 20) % 360} c={c} tinta={tinta} />
        ))}
      </g>
      {flores.slice(0, casas.length).map((fl, i) => {
        const [x, y, r] = casas[i];
        // a flor fica um pouco fora do centro da folha, como na água
        return (
          <g key={i} transform={`translate(${r2(f(x) + r * 0.18)} ${r2(y - r * 0.12)})`}>
            <Lotus f={fl} i={i} brotar={brotar} tinta={tinta} />
          </g>
        );
      })}

      <Pedra x={f(0.84)} y={44} rx={44} ry={28} c={c} tinta={tinta} pap={pap} />
      <Pedra x={f(0.5)} y={392} rx={38} ry={24} c={c} tinta={tinta} pap={pap} />
      <Pedra x={f(0.015)} y={150} rx={46} ry={34} c={c} tinta={tinta} pap={pap} />
      <Tufo x={W + 6} y={360} s={1.2} ang={-60} c={c} tinta={tinta} pap={pap} />
      <Tufo x={f(0.66)} y={-6} s={0.9} ang={170} c={c} tinta={tinta} pap={pap} />
      {largo && <Tufo x={f(0.2)} y={428} s={1} ang={10} c={c} tinta={tinta} pap={pap} />}

      {/* noite: vaga-lumes sobre a água; acendem um a um ao fechar o dia */}
      {luzes.map((l, i) => (
        <circle key={i} cx={l.x} cy={l.y} r={l.r} fill="#F6E08A" opacity=".85" className={acender ? "pl-estrela-acende" : undefined} style={acender ? { ["--i" as string]: i } : undefined}>
          {!parado && <animate attributeName="opacity" values=".2;.95;.2" dur={`${2.6 + (i % 4) * 0.7}s`} repeatCount="indefinite" />}
        </circle>
      ))}

      <rect width={W} height="420" fill={`url(#${id("vela")})`} />
    </svg>
  );
}
