/**
 * Rostinho de cada agente da equipe, no traço de caneta da identidade Linha:
 * cabeça em papel, cabelo na cor do tom e um objeto da função no canto.
 * Desenho original (21/12/2026). Só cores do tema, então funciona no claro e no escuro.
 */

type Tom = "ceu" | "broto" | "lavanda" | "mel" | "coral";
type Cabelo = "curto" | "coque" | "longo" | "cacheado" | "boina" | "bone";
type Objeto = "lampada" | "envelope" | "lapis" | "pincel" | "claquete" | "codigo" | "lupa" | "barras" | "janela" | "check" | "moeda";
type Jeito = { tom: Tom; cabelo: Cabelo; objeto: Objeto; oculos?: boolean };

/**
 * Rosto fixo de alguém da equipe (nome sem acento, em minúsculas). Quem não
 * está aqui ganha um rosto calculado pelo nome. Exemplo:
 *   assistente: { tom: "lavanda", cabelo: "curto", objeto: "lampada" },
 */
const JEITO: Record<string, Jeito> = {};
const TONS: Tom[] = ["ceu", "broto", "lavanda", "mel", "coral"];
const CABELOS: Cabelo[] = ["curto", "coque", "longo", "cacheado"];

const chave = (n: string) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

function jeitoDe(nome: string): Jeito {
  const j = JEITO[chave(nome)];
  if (j) return j;
  let h = 0;
  for (const c of nome) h = (h * 31 + c.charCodeAt(0)) | 0;
  h = Math.abs(h);
  return { tom: TONS[h % TONS.length], cabelo: CABELOS[h % CABELOS.length], objeto: "check" };
}

const T = { stroke: "var(--ink)", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function CabeloDe({ tipo, cor }: { tipo: Cabelo; cor: string }) {
  const p = { ...T, fill: cor };
  switch (tipo) {
    case "coque":
      return (
        <>
          <circle cx="20" cy="9.6" r="3.6" {...p} />
          <path d="M10.7 20 C10.8 13.4 15 10.8 20 10.8 C25 10.8 29.2 13.4 29.3 20 C26 17 23 16.2 20 16.4 C16.6 16.6 13.6 17.6 10.7 20Z" {...p} />
        </>
      );
    case "longo":
      return <path d="M10.4 21.5 C9.8 13.6 14.4 10.4 20 10.4 C25.6 10.4 30.2 13.6 29.6 21.5 L30.6 29.6 C28.6 30.6 27 30 26.8 27.4 C27.4 22.6 27 18.8 24.4 16.4 C20.4 18 15.8 18.2 13.2 17.4 C12.8 21.4 13.2 25 13.3 27.4 C13 30 11.4 30.6 9.4 29.6Z" {...p} />;
    case "cacheado":
      return (
        <g {...p}>
          {[[12.2, 16.4], [14.4, 12.6], [18.4, 10.6], [22.6, 10.8], [26.2, 12.8], [28.2, 16.6]].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="3.3" />
          ))}
        </g>
      );
    case "boina":
      return (
        <>
          <path d="M11 17.2 C11.6 11.8 16 9.4 21.4 9.6 C26.6 9.8 30.2 12.4 29.8 16.2 C25 15 17 15.2 11 17.2Z" {...p} />
          <path d="M21.6 9.6 l0.6 -2.2" {...T} fill="none" />
        </>
      );
    case "bone":
      return (
        <>
          <path d="M11 18 C11 12.4 15 10 20 10 C25 10 29 12.4 29 18Z" {...p} />
          <path d="M26 18 C28.6 17.6 31.6 18 33 19.2 C31 20 28 20 25.4 19.4" {...p} />
        </>
      );
    default:
      return <path d="M10.6 19.6 C11 12.4 16.4 9.8 21 10.2 C26 10.6 29.6 14 29.4 19.6 C27 17 23.4 15.8 18.6 16.4 C15.4 16.8 12.8 18 10.6 19.6Z" {...p} />;
  }
}

function ObjetoDe({ tipo }: { tipo: Objeto }) {
  const f = { ...T, strokeWidth: 1.3, fill: "none" };
  switch (tipo) {
    case "lampada":
      return <path d="M32 27.4 a3 3 0 0 1 1.9 5.3 v1.3 h-3.8 v-1.3 a3 3 0 0 1 1.9 -5.3z M30.7 35.6 h2.6" {...f} />;
    case "envelope":
      return <path d="M28.6 29.6 h6.8 v5 h-6.8z M28.8 30 l3.2 2.4 3.2 -2.4" {...f} />;
    case "lapis":
      return <path d="M29.2 34.8 l0.9 -2.7 4.3 -4.3 1.8 1.8 -4.3 4.3z M33.4 28.8 l1.8 1.8" {...f} />;
    case "pincel":
      return <path d="M35 28.3 l-3.5 3.5 M31.4 31.9 c-1.4 0 -2.3 1 -2.2 2.6 c1.6 0.1 2.6 -0.8 2.6 -2.2z" {...f} />;
    case "claquete":
      return <path d="M28.6 31 h7 v4.4 h-7z M28.6 31 l6.6 -1.9 0.4 1.5 M31 30.3 l0.8 0.7 M33.3 29.7 l0.8 0.7" {...f} />;
    case "codigo":
      return <path d="M30.3 29.6 l-2.1 2.4 2.1 2.4 M33.7 29.6 l2.1 2.4 -2.1 2.4" {...f} />;
    case "lupa":
      return <path d="M33.2 31.2 a2.4 2.4 0 1 1 -4.8 0 a2.4 2.4 0 1 1 4.8 0z M32.5 33 l2.4 2.4" {...f} />;
    case "barras":
      return <path d="M29.2 35 v-2.4 M31.9 35 v-4.4 M34.6 35 v-6.2" {...f} strokeWidth={1.7} />;
    case "janela":
      return <path d="M28.4 29 h7.2 v6 h-7.2z M28.4 31 h7.2" {...f} />;
    case "moeda":
      return <path d="M35.3 32 a3.3 3.3 0 1 1 -6.6 0 a3.3 3.3 0 1 1 6.6 0z M32 30.4 v3.2" {...f} />;
    default:
      return <path d="M29.2 32.2 l1.9 1.9 3.8 -4" {...f} strokeWidth={1.6} />;
  }
}

export function RostoAgente({ nome, tamanho = 34 }: { nome: string; tamanho?: number }) {
  const j = jeitoDe(nome);
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 40 40" aria-hidden className="shrink-0">
      <circle cx="20" cy="20" r="19.2" fill={`var(--${j.tom}-bg)`} />
      <circle cx="20" cy="21.4" r="9.6" fill="var(--surface)" {...T} />
      <CabeloDe tipo={j.cabelo} cor={`var(--${j.tom}-bar)`} />
      {j.oculos ? (
        <path d="M19.6 21.6 a2.5 2.5 0 1 1 -5 0 a2.5 2.5 0 1 1 5 0z M25.4 21.6 a2.5 2.5 0 1 1 -5 0 a2.5 2.5 0 1 1 5 0z M19.6 21.4 h0.8" {...T} strokeWidth={1.2} fill="none" />
      ) : (
        <path d="M15.6 21.8 q1.4 -1.4 2.8 0 M21.6 21.8 q1.4 -1.4 2.8 0" {...T} strokeWidth={1.3} fill="none" />
      )}
      <circle cx="14.6" cy="24.6" r="1.3" fill="var(--coral-bar)" opacity=".4" />
      <circle cx="25.4" cy="24.6" r="1.3" fill="var(--coral-bar)" opacity=".4" />
      <path d="M17.7 25.6 q2.3 1.9 4.6 0" {...T} strokeWidth={1.3} fill="none" />
      <circle cx="32" cy="32" r="6.6" fill="var(--surface)" {...T} strokeWidth={1.2} />
      <ObjetoDe tipo={j.objeto} />
    </svg>
  );
}
