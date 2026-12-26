"use client";

import { BookOpen, Pencil, Plus, Settings2, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";

import { apagarLivro, comecarLivro, datasLivro, guardarFicou, irParaPagina, pararLivro, salvarAjustesBiblioteca, salvarLivro, terminarLivro } from "@/acoes/biblioteca";
import type { Retorno } from "@/acoes/planner";
import { Cores } from "@/components/planner/cofrinhos";
import { Janela } from "@/components/planner/janela";
import { usePlanner } from "@/components/planner/interface";
import type { AjustesBiblioteca, LivroTela } from "@/lib/biblioteca";
import { somarDiasIso, TONS } from "@/lib/planner-tipos";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEM_REDE: Retorno = { ok: false, mensagem: "Sem conexão. Tente de novo." };
const dia = (iso: string, ano?: boolean) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "UTC", ...(ano ? { year: "numeric" } : {}) });

/** Quebra o título em linhas curtas; o que não cabe na capa vira reticências. */
function linhas(t: string) {
  const l: string[] = [];
  for (const p of t.split(/\s+/)) {
    if (l.length && `${l[l.length - 1]} ${p}`.length <= 11) l[l.length - 1] += ` ${p}`;
    else l.push(p);
  }
  const corte = l.map((x) => (x.length > 13 ? `${x.slice(0, 12)}…` : x));
  return corte.length > 4 ? [...corte.slice(0, 3), `${corte[3].slice(0, 11)}…`] : corte;
}

/** Capa desenhada (desenho original): 5 cores × 6 desenhos. */
export function Capa({ titulo, tom, desenho, w = 112, cheia = false }: { titulo: string; tom: string; desenho: number; w?: number; cheia?: boolean }) {
  const a = `var(--${tom}-forte)`;
  const b = `var(--${tom}-bg)`;
  const m = `var(--${tom}-bar)`;
  return (
    <svg className="pl-cap" width={cheia ? "100%" : w} height={cheia ? "100%" : undefined} preserveAspectRatio={cheia ? "xMidYMid slice" : undefined} viewBox="0 0 120 172" aria-hidden>
      <rect width="120" height="172" fill={a} />
      {desenho === 1 && (
        <>
          <circle cx="78" cy="112" r="20" fill={b} />
          <path d="M0 128 Q34 104 66 128 T120 118 V172 H0Z" fill={m} />
          <path d="M0 146 Q40 128 72 146 T120 140 V172 H0Z" fill={b} opacity=".55" />
        </>
      )}
      {desenho === 2 &&
        [[30, 34], [60, 52], [90, 28]].map(([x, h]) => (
          <g key={x}>
            <path d={`M${x} 172 V${150 - h}`} stroke={b} strokeWidth="3" />
            <circle cx={x} cy={150 - h} r="11" fill={m} />
            <circle cx={x} cy={150 - h} r="4" fill={b} />
          </g>
        ))}
      {desenho === 3 && [0, 1, 2, 3, 4].map((i) => <path key={i} d={`M-6 ${104 + i * 15} Q30 ${92 + i * 15} 60 ${104 + i * 15} T126 ${104 + i * 15}`} fill="none" stroke={i % 2 ? m : b} strokeWidth="5" />)}
      {desenho === 4 && (
        <>
          <path d="M22 172 V116 L60 88 L98 116 V172Z" fill={b} />
          <rect x="50" y="134" width="20" height="38" rx="10" fill={a} />
          <circle cx="60" cy="116" r="6" fill={m} />
        </>
      )}
      {desenho === 5 && (
        <>
          <circle cx="60" cy="122" r="30" fill={b} />
          <circle cx="73" cy="113" r="26" fill={a} />
          {[[22, 98], [98, 150], [30, 154], [100, 100]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="3" fill={b} />
          ))}
        </>
      )}
      {desenho === 6 && (
        <>
          <rect x="24" y="112" width="52" height="44" rx="10" fill={b} />
          <path d="M76 122 h8 a11 11 0 0 1 0 22 h-8" fill="none" stroke={b} strokeWidth="6" />
          <path d="M40 102 q-6 -8 0 -15 M58 102 q-6 -8 0 -15" stroke={m} strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      )}
      <rect width="7" height="172" fill="black" opacity=".16" />
      {linhas(titulo).map((x, i) => (
        <text key={i} x="17" y={30 + i * 17} fontSize="16">
          {x}
        </text>
      ))}
    </svg>
  );
}

// ------------------------------------------------------------------ estante de madeira

const MESL = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const RITMO_PADRAO = 20; // páginas por dia quando ainda não há 3 dias de registro
const ESP = ["forte", "papel", "forte", "forte", "escuro"] as const; // variação das lombadas
const semente = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
const mesDe = (iso: string | null, atual: number) => (iso ? `${MESL[Number(iso.slice(5, 7)) - 1]}${Number(iso.slice(0, 4)) !== atual ? ` de ${iso.slice(0, 4)}` : ""}` : "");

type Abrir = (id: string, de?: HTMLElement | null) => void;

function Lombada({ l, j, abrir, atual }: { l: LivroTela; j: number; abrir: Abrir; atual: number }) {
  const pag = l.paginas ?? 220;
  const k = semente(l.id) + j;
  const v = ESP[k % 5];
  const bg = v === "papel" ? "#F2E9D8" : v === "escuro" ? `color-mix(in srgb, var(--${l.tom}-forte) 70%, #1d1a16)` : `var(--${l.tom}-forte)`;
  const quando = l.estado === "LIDO" ? `lido em ${mesDe(l.terminouEm, atual)}` : `página ${l.paginaAtual}${l.paginas ? ` de ${l.paginas}` : ""}`;
  return (
    <button
      type="button"
      className={`pl-lb fx-${k % 3}`}
      style={{ ["--h" as string]: `${150 + ((pag * 13) % 40)}px`, ["--w" as string]: `${Math.min(43, 31 + Math.round(pag / 34))}px`, ["--c" as string]: bg, ["--t" as string]: v === "papel" ? "#2E2A24" : "#FFF8EA", ["--i" as string]: j }}
      aria-label={`${l.titulo}, ${quando}`}
      title={l.titulo}
      onClick={(e) => abrir(l.id, e.currentTarget)}
    >
      <span>{l.titulo}</span>
    </button>
  );
}

function DeFrente({ l, k, abrir, inclinado }: { l: LivroTela; k: number; abrir: Abrir; inclinado?: string }) {
  return (
    <button
      type="button"
      className={`pl-lf ${inclinado ? "inclina" : ""}`}
      style={{ ["--i" as string]: k }}
      aria-label={inclinado ? `${l.titulo}, ${inclinado}` : `Abrir ${l.titulo}, página ${l.paginaAtual}${l.paginas ? ` de ${l.paginas}` : ""}`}
      onClick={(e) => abrir(l.id, e.currentTarget)}
    >
      <span className="pl-lf-c">
        <Capa titulo={l.titulo} tom={l.tom} desenho={l.desenho} w={inclinado ? 92 : 104} />
        {!inclinado && <i className="pl-fita" aria-hidden />}
        {!inclinado && <i className="pl-lf-p" aria-hidden />}
      </span>
      {!inclinado && (
        <span className="pl-lf-t">
          <b>{l.titulo}</b>
          <small>
            Página {l.paginaAtual}
            {l.paginas ? ` de ${l.paginas}` : ""}
          </small>
        </span>
      )}
    </button>
  );
}

const FOLHAS: [number, string][] = [[-38, "#7FB273"], [38, "#7FB273"], [-18, "#6AA160"], [18, "#6AA160"], [-56, "#92C285"], [56, "#92C285"], [0, "#5C9455"]];
function Vaso() {
  return (
    <svg className="pl-bb-vaso" viewBox="0 0 84 104" aria-hidden>
      {FOLHAS.map(([r, c]) => (
        <path key={r} d="M42 62 C34 48 34 30 42 8 C50 30 50 48 42 62Z" fill={c} stroke="#2E4A2B" strokeWidth="1.3" transform={`rotate(${r} 42 62)`} />
      ))}
      <rect x="16" y="58" width="52" height="11" rx="3" fill="#F3EBDD" stroke="#3B2A1C" strokeWidth="1.3" />
      <path d="M20 69 H64 L59 100 H25Z" fill="#EDE2CF" stroke="#3B2A1C" strokeWidth="1.3" />
    </svg>
  );
}
function Vela() {
  const id = `bv${useId().replace(/:/g, "")}`;
  return (
    <svg className="pl-bb-vela" viewBox="0 0 36 84" aria-hidden>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor="#FFD27A" stopOpacity=".75" />
          <stop offset="1" stopColor="#FFD27A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className="pl-bv-luz" cx="18" cy="20" r="17" fill={`url(#${id})`} />
      <g className="pl-bv-chama">
        <path d="M18 6 C23 14 24 20 18 27 C12 20 13 14 18 6Z" fill="#FFC35C" stroke="#A8661F" strokeWidth=".9" />
        <path d="M18 15 C20 19 20 22 18 25 C16 22 16 19 18 15Z" fill="#FFF3D1" />
      </g>
      <path d="M18 27 V32" stroke="#3B2A1C" strokeWidth="1.4" />
      <rect x="8" y="31" width="20" height="50" rx="3" fill="#F5ECDD" stroke="#3B2A1C" strokeWidth="1.3" />
      <path d="M8 38 C12 38 12 46 15 46 C18 46 17 38 22 38 C25 38 26 43 28 42" fill="none" stroke="#D9C9AE" strokeWidth="1.3" />
    </svg>
  );
}
function Gato() {
  return (
    <svg className="pl-bb-gato" viewBox="0 0 74 96" aria-hidden>
      <path className="pl-bg-rabo" d="M54 90 C70 90 74 74 64 66" fill="none" stroke="#2C2838" strokeWidth="7" strokeLinecap="round" />
      <path d="M14 94 C9 74 14 56 26 48 C23 41 23 34 25 28 L21 10 L33 20 C37 18 43 18 47 20 L59 10 L55 28 C57 34 57 41 54 48 C64 56 68 76 62 94Z" fill="#2C2838" stroke="#16141E" strokeWidth="1.3" strokeLinejoin="round" />
      <g className="pl-bg-olhos">
        <ellipse cx="33" cy="34" rx="3.4" ry="4" fill="#F2C443" />
        <ellipse cx="47" cy="34" rx="3.4" ry="4" fill="#F2C443" />
      </g>
      <path d="M38 40 l2 2 2-2" fill="none" stroke="#5B5470" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}
/** Porta-retrato: lidos no ano e, com meta, o anel até ela. */
function Moldura({ n, meta, ano }: { n: number; meta: number | null; ano: number }) {
  const L = 2 * Math.PI * 27;
  const p = meta ? Math.min(1, n / meta) : 0;
  return (
    <div className="pl-bb-mold" role="img" aria-label={meta ? `${n} de ${meta} livros lidos em ${ano}` : `${n} ${n === 1 ? "livro lido" : "livros lidos"} em ${ano}`}>
      <div className="pl-bb-mold-in">
        <svg viewBox="0 0 64 64" aria-hidden>
          <circle cx="32" cy="32" r="27" fill="none" stroke="#E6DBC6" strokeWidth="3" />
          {meta && p > 0 && <circle cx="32" cy="32" r="27" fill="none" stroke="#C4553B" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(L * p).toFixed(1)} ${L.toFixed(1)}`} transform="rotate(-90 32 32)" />}
        </svg>
        <b>{n}</b>
        <small>{meta ? `de ${meta} em ${ano}` : `${n === 1 ? "lido" : "lidos"} em ${ano}`}</small>
      </div>
    </div>
  );
}

type Rodar = (f: () => Promise<Retorno>, depois?: (r: Retorno) => void, quieto?: boolean) => void;

/** secao: a Biblioteca fica embaixo do Ano em pixels, na mesma página. */
export function Biblioteca({ livros, ajustes, hoje, habitos, abrirAjustes, secao = false }: { livros: LivroTela[]; hojePaginas: number; ajustes: AjustesBiblioteca; hoje: string; habitos: { id: string; nome: string }[]; abrirAjustes: boolean; secao?: boolean }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const caminho = usePathname();
  const [pendente, comecar] = useTransition();
  const [aberto, setAberto] = useState<string | null>(null);
  const [form, setForm] = useState<LivroTela | "novo" | null>(null);
  const [ajustar, setAjustar] = useState(abrirAjustes);
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)));
  const origem = useRef<DOMRect | null>(null);
  // ?estatico=1 deixa vela, gato e livros parados (prints e testes)
  const [estatico, setEstatico] = useState(false);
  useEffect(() => setEstatico(new URLSearchParams(window.location.search).get("estatico") === "1"), []);

  const rodar: Rodar = (f, depois, quieto) =>
    comecar(async () => {
      const r = await f().catch(() => SEM_REDE);
      if (!quieto || !r.ok) toast(r.mensagem, { erro: !r.ok });
      if (r.ok) depois?.(r);
      router.refresh();
    });
  /** Abre o livro; guarda de onde a capa saiu para ela voar até o centro. */
  const abrir: Abrir = (id, de) => {
    const c = de?.querySelector(".pl-cap") ?? de;
    origem.current = c ? c.getBoundingClientRect() : null;
    setAberto(id);
  };

  const lendo = livros.filter((l) => l.estado === "LENDO");
  const quero = livros.filter((l) => l.estado === "QUERO");
  const parei = livros.filter((l) => l.estado === "PAREI");
  const lidos = livros.filter((l) => l.estado === "LIDO" && l.terminouEm);
  const atual = Number(hoje.slice(0, 4));
  const anos = [...new Set([atual, ...lidos.map((l) => Number(l.terminouEm!.slice(0, 4)))])].sort((a, b) => b - a);
  const doAno = lidos.filter((l) => l.terminouEm!.startsWith(`${ano}-`)).sort((a, b) => (a.terminouEm! < b.terminouEm! ? -1 : 1));
  const livro = livros.find((l) => l.id === aberto) ?? null;
  // os 4 mais recentes ficam em cima; um dos outros fica de capa para fora, encostado.
  // Rodada 2: com 3 livros de capa para fora, só o último lido fica em cima (os outros descem),
  // para o vaso e o gato caberem a 1440 px sem rolar.
  const nCima = lendo.length >= 3 ? 1 : 4;
  const cima = doAno.slice(-nCima);
  const baixo = doAno.slice(0, -nCima);
  const iInc = baixo.length >= 3 ? Math.floor(baixo.length * 0.45) : -1;
  const meta = ano === atual ? ajustes.metaAno : null;

  return (
    <>
      {!secao && (
        <header className="pl-top">
          <div>
            <h1>Biblioteca</h1>
            <div className="pl-sub">O que você está lendo, já leu e quer ler. Só você vê.</div>
          </div>
        </header>
      )}

      <div className="pl-grid">
        <section className={`pl-card pl-s12 pl-bb ${estatico ? "pl-estatico" : ""}`} id={secao ? "biblioteca" : undefined} aria-labelledby="bi-e">
          <div className="pl-card-h pl-bb-h">
            <h2 id="bi-e">Biblioteca</h2>
            <span className="pl-bb-s">
              {doAno.length} {doAno.length === 1 ? "lido" : "lidos"} {ano === atual ? "este ano" : `em ${ano}`}
            </span>
            <div className="pl-r">
              {anos.length > 1 && (
                <div className="pl-bb-anos" role="group" aria-label="Ano da estante">
                  {anos.slice(0, 6).map((a) => (
                    <button key={a} type="button" aria-pressed={a === ano} onClick={() => setAno(a)}>
                      {a}
                    </button>
                  ))}
                </div>
              )}
              <button type="button" className="pl-bb-b" aria-label="Adicionar livro" title="Adicionar livro" onClick={() => setForm("novo")}>
                <Plus size={17} strokeWidth={1.8} />
              </button>
              <button type="button" className="pl-bb-b" aria-label="Ajustes da Biblioteca: meta do ano e hábito de leitura" title="Ajustes" onClick={() => setAjustar(true)}>
                <Settings2 size={16} strokeWidth={1.8} />
              </button>
            </div>
          </div>
          <div className="pl-bb-fundo">
            <div className="pl-bb-in">
              <div className="pl-bb-pr">
                <div className="pl-bb-l">
                  <div className="pl-bb-g">
                    {lendo.map((l, k) => (
                      <DeFrente key={l.id} l={l} k={k} abrir={abrir} />
                    ))}
                    {!lendo.length && <p className="pl-bb-vz">{quero.length ? "Nenhum livro aberto. Comece um de Quero ler." : "Nenhum livro aberto. Adicione o que você está lendo no +."}</p>}
                  </div>
                  <div className="pl-bb-g pl-bb-dir">
                    {cima.map((l, j) => (
                      <Lombada key={l.id} l={l} j={j} abrir={abrir} atual={atual} />
                    ))}
                    <Vaso />
                  </div>
                </div>
                <div className="pl-bb-t" aria-hidden />
              </div>
              <div className="pl-bb-pr">
                <div className="pl-bb-l">
                  <div className="pl-bb-g">
                    {baixo.map((l, j) => (j === iInc ? <DeFrente key={l.id} l={l} k={j} abrir={abrir} inclinado={`lido em ${mesDe(l.terminouEm, atual)}`} /> : <Lombada key={l.id} l={l} j={j + nCima} abrir={abrir} atual={atual} />))}
                    {!doAno.length && <p className="pl-bb-vz">{ano === atual ? "Os livros que você terminar este ano ficam em pé aqui." : `Nenhum livro terminado em ${ano}.`}</p>}
                  </div>
                  <div className="pl-bb-g pl-bb-dir">
                    <Moldura n={doAno.length} meta={meta} ano={ano} />
                    <Vela />
                    <Gato />
                  </div>
                </div>
                <div className="pl-bb-t" aria-hidden />
              </div>
            </div>
          </div>
        </section>

        <section className="pl-card pl-s12" aria-labelledby="bi-q">
          <div className="pl-card-h">
            <h2 id="bi-q">Quero ler</h2>
            <div className="pl-r">
              <span className="pl-chip">{quero.length} na fila</span>
              <button type="button" className="pl-icm" aria-label="Adicionar livro" onClick={() => setForm("novo")}>
                <Plus size={17} strokeWidth={1.8} />
              </button>
            </div>
          </div>
          {quero.length === 0 && <p className="pl-vazio">Lista vazia.</p>}
          <div className="pl-qls">
            {quero.map((l) => (
              <div key={l.id} className="pl-row pl-qr">
                <button type="button" className="pl-ld-c" onClick={(e) => abrir(l.id, e.currentTarget)} aria-label={`Abrir ${l.titulo}`}>
                  <Capa titulo={l.titulo} tom={l.tom} desenho={l.desenho} w={34} />
                </button>
                <div style={{ minWidth: 0 }}>
                  <div className="pl-t truncate">{l.titulo}</div>
                  <div className="pl-m truncate">{[l.autor, l.paginas ? `${l.paginas} páginas` : null].filter(Boolean).join(" · ")}</div>
                </div>
                <button type="button" className="pl-r btn btn-linha btn-sm" disabled={pendente} aria-label={`Começar ${l.titulo}`} onClick={() => rodar(() => comecarLivro(l.id))}>
                  Começar
                </button>
              </div>
            ))}
          </div>
          {parei.length > 0 && (
            <details className="pl-pausa-l" style={{ marginTop: 12, paddingBottom: 0 }}>
              <summary>Parei de ler ({parei.length})</summary>
              <ul>
                {parei.map((l) => (
                  <li key={l.id}>
                    <button type="button" className="pl-link" onClick={(e) => abrir(l.id, e.currentTarget)}>
                      {l.titulo}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      </div>

      {livro && !form && (
        <LivroAberto
          key={`${livro.id}${livro.estado}`}
          l={livro}
          hoje={hoje}
          origem={origem}
          pendente={pendente}
          rodar={rodar}
          fechar={() => setAberto(null)}
          editar={() => setForm(livro)}
          abrir={(id) => {
            origem.current = null;
            setAberto(id);
          }}
        />
      )}
      {form && <FormLivro l={form === "novo" ? null : form} rodar={rodar} pendente={pendente} fechar={() => setForm(null)} apagado={() => setAberto(null)} />}
      {ajustar && (
        <Ajustes
          a={ajustes}
          habitos={habitos}
          rodar={rodar}
          pendente={pendente}
          fechar={() => {
            setAjustar(false);
            if (abrirAjustes) router.replace(caminho, { scroll: false });
          }}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------ livro aberto (v6, substitui a Ficha)

const parado = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.innerWidth <= 760 || document.querySelector(".pl-estatico") !== null || new URLSearchParams(location.search).get("estatico") === "1";

/**
 * O livro aberto: a capa voa da estante (FLIP, 520 ms) e abre como capa dura (760 ms).
 * Esquerda: selo e "O que ficou com você?". Direita: página, régua, +5/+10/+25, previsão e Terminei.
 * Celular e "reduzir movimento": abre já aberto. Esc fecha.
 */
function LivroAberto({ l, hoje, origem, pendente, rodar, fechar, editar, abrir }: { l: LivroTela; hoje: string; origem: React.RefObject<DOMRect | null>; pendente: boolean; rodar: Rodar; fechar: () => void; editar: () => void; abrir: (id: string) => void }) {
  const [montado, setMontado] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [ja, setJa] = useState(false);
  const [datas, setDatas] = useState(false);
  const [pag, setPag] = useState(l.paginaAtual);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alvo = useRef(l.paginaAtual);
  const ficou = useRef(l.ficou ?? "");
  const salvo = useRef(l.ficou ?? "");
  const caixa = useRef<HTMLDivElement>(null);
  const atual = Number(hoje.slice(0, 4));
  const lido = l.estado === "LIDO";
  const lendo = l.estado === "LENDO";

  useEffect(() => {
    if (!espera.current) setPag(l.paginaAtual);
  }, [l.paginaAtual]);

  /** Grava a página depois de uma pausa: arrastar a régua não manda um pedido por passo. */
  const gravarPagina = (n: number) => {
    if (espera.current) clearTimeout(espera.current);
    espera.current = null;
    if (n === l.paginaAtual) return;
    rodar(async () => {
      const r = await irParaPagina(l.id, n).catch(() => SEM_REDE);
      if (!r.ok) setPag(l.paginaAtual);
      return r;
    });
  };
  const mudar = (n: number) => {
    const v = Math.max(0, l.paginas ? Math.min(l.paginas, n) : n);
    setPag(v);
    alvo.current = v;
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => gravarPagina(alvo.current), 700);
  };
  const guardar = () => {
    if (espera.current) gravarPagina(alvo.current);
    const t = ficou.current.trim();
    if (t === salvo.current) return;
    const antes = salvo.current;
    salvo.current = t;
    rodar(async () => {
      const r = await guardarFicou(l.id, t).catch(() => SEM_REDE);
      if (!r.ok) salvo.current = antes;
      return r;
    });
  };
  const sair = () => {
    guardar();
    fechar();
  };
  const sairRef = useRef(sair);
  sairRef.current = sair;

  useEffect(() => {
    setMontado(true);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        sairRef.current();
        return;
      }
      // o foco fica dentro do livro
      if (e.key !== "Tab" || !caixa.current) return;
      const f = [...caixa.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, textarea, [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && i === f.length - 1) {
        e.preventDefault();
        f[0].focus();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener("keydown", tecla);
      if (espera.current) clearTimeout(espera.current);
    };
  }, []);

  useLayoutEffect(() => {
    if (!montado) return;
    const box = caixa.current;
    const capa = box?.querySelector<HTMLElement>(".pl-lvA-capa");
    const de = origem.current;
    origem.current = null;
    box?.querySelector<HTMLElement>(".pl-lvA-x")?.focus({ preventScroll: true });
    if (!box || !capa || !de || parado()) {
      setJa(true);
      setAberto(true);
      return;
    }
    const B = box.getBoundingClientRect();
    const C = capa.getBoundingClientRect();
    const s = de.width / C.width;
    box.style.transformOrigin = "0 0";
    box.style.transition = "none";
    box.style.transform = `translate(${de.left - B.left - (C.left - B.left) * s}px, ${de.top - B.top - (C.top - B.top) * s}px) scale(${s})`;
    void box.getBoundingClientRect();
    box.style.transition = "transform 520ms cubic-bezier(.3,.7,.2,1)";
    box.style.transform = "none";
    const t = setTimeout(() => setAberto(true), 480);
    return () => clearTimeout(t);
  }, [montado, origem]);

  if (!montado) return null;

  const ritmo = l.ritmo ?? RITMO_PADRAO;
  const falta = l.paginas ? l.paginas - pag : 0;
  const p = l.paginas ? Math.min(100, Math.round((pag / l.paginas) * 100)) : 0;
  const selo = lendo ? (l.paginas ? `${p}% lido` : `página ${pag}`) : lido ? `lido em ${mesDe(l.terminouEm, atual)}` : l.estado === "PAREI" ? `pausado na página ${l.paginaAtual}` : "na fila";

  let previsao: React.ReactNode = null;
  if (lendo) {
    if (!l.paginas) previsao = "Ponha o total de páginas no lápis para ver quando termina.";
    else if (falta <= 0) previsao = (<>Você chegou ao fim. <b>Pode marcar como lido.</b></>);
    else
      previsao = (
        <>
          Faltam {falta} {falta === 1 ? "página" : "páginas"}. Com {ritmo} por dia{l.ritmo ? " (o seu ritmo)" : ""}, você termina em <b>{dia(somarDiasIso(hoje, Math.ceil(falta / ritmo)), Number(somarDiasIso(hoje, Math.ceil(falta / ritmo)).slice(0, 4)) !== atual)}</b>.
        </>
      );
  } else if (lido) {
    previsao = l.comecouEm ? (<>Começou em {dia(l.comecouEm, Number(l.comecouEm.slice(0, 4)) !== atual)} e terminou em <b>{l.terminouEm ? dia(l.terminouEm, Number(l.terminouEm.slice(0, 4)) !== atual) : "—"}</b>.</>) : (<>Terminou em <b>{l.terminouEm ? dia(l.terminouEm, true) : "—"}</b>.</>);
  } else if (l.paginas) {
    const d = Math.ceil((l.paginas - l.paginaAtual) / RITMO_PADRAO);
    previsao = (<>Com {RITMO_PADRAO} páginas por dia, você lê em <b>{d} {d === 1 ? "dia" : "dias"}</b>.</>);
  }

  return createPortal(
    <div className="pl-veu pl-lv-veu" onMouseDown={(e) => e.target === e.currentTarget && sair()}>
      <div ref={caixa} className={`pl-lvA ${aberto ? "aberto" : ""} ${ja ? "ja" : ""}`} role="dialog" aria-modal="true" aria-label={l.titulo} style={{ ["--c" as string]: `var(--${l.tom}-forte)` }}>
        <button type="button" className="pl-lvA-x" onClick={sair} aria-label="Fechar">
          <X size={17} strokeWidth={2} />
        </button>

        <div className="pl-lvA-r pl-pg">
          <div className="pl-lp-t">{l.titulo}</div>
          <div className="pl-lp-a">{l.autor || "Sem autor"}</div>
          <div className="pl-lp-n">
            <b>{lido ? (l.paginas ?? "—") : pag}</b>
            <span>{lido ? "páginas" : l.paginas ? `de ${l.paginas} páginas` : "páginas"}</span>
          </div>
          {lendo && l.paginas && (
            <input className="pl-lp-sl" type="range" min={0} max={l.paginas} value={pag} aria-label="Página em que você está" aria-valuetext={`página ${pag} de ${l.paginas}`} style={{ ["--p" as string]: `${p}%` }} onChange={(e) => mudar(Number(e.target.value))} />
          )}
          {lendo && (
            <div className="pl-lp-mais">
              {[5, 10, 25].map((n) => (
                <button key={n} type="button" aria-label={`Mais ${n} páginas`} disabled={!!l.paginas && pag >= l.paginas} onClick={() => mudar(pag + n)}>
                  +{n}
                </button>
              ))}
            </div>
          )}
          <hr />
          {previsao && (
            <p className="pl-lp-prev" aria-live="polite">
              {previsao}
            </p>
          )}
          {lido && datas && (
            <div className="pl-lp-datas">
              <label>
                <span>Começou</span>
                <Data valor={l.comecouEm} max={l.terminouEm ?? hoje} rotulo="Dia em que começou" mudar={(v) => rodar(() => datasLivro(l.id, v, l.terminouEm))} />
              </label>
              <label>
                <span>Terminou</span>
                <Data valor={l.terminouEm} max={hoje} rotulo="Dia em que terminou" mudar={(v) => v && rodar(() => datasLivro(l.id, l.comecouEm && l.comecouEm > v ? v : l.comecouEm, v))} />
              </label>
            </div>
          )}
          <div className="pl-lp-f">
            {lendo && (
              <>
                <button
                  type="button"
                  className="pl-lp-btn"
                  disabled={pendente}
                  onClick={() =>
                    rodar(async () => {
                      if (espera.current) {
                        clearTimeout(espera.current);
                        espera.current = null;
                        if (alvo.current !== l.paginaAtual) await irParaPagina(l.id, alvo.current).catch(() => SEM_REDE);
                      }
                      return terminarLivro(l.id);
                    }, sair)
                  }
                >
                  Terminei
                </button>
                <button type="button" className="pl-lp-lk" disabled={pendente} onClick={() => rodar(() => pararLivro(l.id), sair)}>
                  Parei de ler
                </button>
              </>
            )}
            {lido && (
              <>
                <button type="button" className="pl-lp-btn" disabled={pendente} onClick={() => rodar(() => comecarLivro(l.id), (r) => r.id && abrir(r.id))}>
                  Ler de novo
                </button>
                <button type="button" className="pl-lp-lk" aria-expanded={datas} onClick={() => setDatas((d) => !d)}>
                  Mudar datas
                </button>
              </>
            )}
            {(l.estado === "QUERO" || l.estado === "PAREI") && (
              <>
                <button type="button" className="pl-lp-btn" disabled={pendente} onClick={() => rodar(() => comecarLivro(l.id))}>
                  {l.estado === "PAREI" ? "Voltar a ler" : "Começar a ler"}
                </button>
                <button type="button" className="pl-lp-lk" disabled={pendente} onClick={() => rodar(() => terminarLivro(l.id), sair)}>
                  Já li
                </button>
              </>
            )}
            <button type="button" className="pl-lp-ed" aria-label="Mudar os dados do livro" title="Mudar os dados" onClick={editar}>
              <Pencil size={15} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <div className="pl-lvA-capa">
          <div className="pl-lvA-fr" aria-hidden>
            <Capa titulo={l.titulo} tom={l.tom} desenho={l.desenho} cheia />
          </div>
          <div className="pl-lvA-vs">
            <div className="pl-pg pl-lvA-l">
              <div className="pl-lp-selo">
                <BookOpen size={40} strokeWidth={1.3} aria-hidden />
                <span>Da sua biblioteca</span>
                <small>{selo}</small>
              </div>
              <label className="pl-lp-q" htmlFor={`lvq-${l.id}`}>
                O que ficou com você?
              </label>
              <textarea id={`lvq-${l.id}`} className="pl-lp-linhas" rows={6} maxLength={5000} defaultValue={l.ficou ?? ""} placeholder="Uma frase, uma ideia, alguém para emprestar." onChange={(e) => (ficou.current = e.target.value)} onBlur={guardar} />
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Data({ valor, max, rotulo, mudar }: { valor: string | null; max: string; rotulo: string; mudar: (v: string | null) => void }) {
  const [v, setV] = useState(valor ?? "");
  useEffect(() => setV(valor ?? ""), [valor]);
  return <input type="date" className="campo" style={{ height: 38, width: 160 }} aria-label={rotulo} value={v} max={max} onChange={(e) => setV(e.target.value)} onBlur={() => v !== (valor ?? "") && (v ? mudar(v) : setV(valor ?? ""))} />;
}

function FormLivro({ l, rodar, pendente, fechar, apagado }: { l: LivroTela | null; rodar: Rodar; pendente: boolean; fechar: () => void; apagado: () => void }) {
  const [titulo, setTitulo] = useState(l?.titulo ?? "");
  const [autor, setAutor] = useState(l?.autor ?? "");
  const [paginas, setPaginas] = useState(l?.paginas ? String(l.paginas) : "");
  // capa sorteada para a estante não ficar toda igual; dá para trocar
  const [tom, setTom] = useState<string>(() => l?.tom ?? TONS[Math.floor(Math.random() * TONS.length)]);
  const [desenho, setDesenho] = useState(() => l?.desenho ?? 1 + Math.floor(Math.random() * 6));
  const [onde, setOnde] = useState<"QUERO" | "LENDO" | "LIDO">("QUERO");
  const [certeza, setCerteza] = useState(false);
  const salvar = () =>
    rodar(async () => {
      const r = await salvarLivro({ titulo, autor: autor || null, paginas: paginas.trim() ? Number(paginas) : null, tom, desenho }, l?.id);
      if (!r.ok || l || onde === "QUERO" || !r.id) return r;
      const d = await (onde === "LENDO" ? comecarLivro(r.id) : terminarLivro(r.id));
      return d.ok ? d : { ok: true, mensagem: `${d.mensagem} O livro ficou em Quero ler.` };
    }, fechar);
  return (
    <Janela
      titulo={l ? "Mudar livro" : "Novo livro"}
      fechar={fechar}
      largura={560}
      rodape={(sair) => (
        <>
          {l && (
            <button type="button" className={`btn ${certeza ? "btn-perigo" : "btn-fantasma"}`} style={{ marginRight: "auto" }} disabled={pendente} onClick={() => (certeza ? rodar(() => apagarLivro(l.id), () => (apagado(), fechar())) : setCerteza(true))}>
              {certeza ? "Apagar de vez" : "Apagar"}
            </button>
          )}
          <button type="button" className="btn btn-linha" onClick={sair}>
            Cancelar
          </button>
          <button type="button" className="btn btn-acao" onClick={salvar} disabled={pendente || !titulo.trim()}>
            {pendente ? "Salvando…" : "Salvar"}
          </button>
        </>
      )}
    >
      <div className="flex flex-col gap-5 sm:flex-row">
        <Capa titulo={titulo || "Título"} tom={tom} desenho={desenho} w={124} />
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <label className="block">
            <span className="pl-label mb-1.5 block">Título</span>
            <input className="campo" value={titulo} maxLength={120} autoFocus onChange={(e) => setTitulo(e.target.value)} />
          </label>
          <div className="grid grid-cols-[1fr_110px] gap-3">
            <label className="block">
              <span className="pl-label mb-1.5 block">Autor (opcional)</span>
              <input className="campo" value={autor} maxLength={80} onChange={(e) => setAutor(e.target.value)} />
            </label>
            <label className="block">
              <span className="pl-label mb-1.5 block">Páginas</span>
              <input className="campo" inputMode="numeric" value={paginas} onChange={(e) => setPaginas(e.target.value.replace(/\D/g, ""))} />
            </label>
          </div>
          {!l && (
            <div className="pl-seg pl-cf-s" role="radiogroup" aria-label="Onde fica">
              {([["QUERO", "Quero ler"], ["LENDO", "Estou lendo"], ["LIDO", "Já li"]] as const).map(([id, nome]) => (
                <button key={id} type="button" role="radio" aria-checked={onde === id} onClick={() => setOnde(id)}>
                  {nome}
                </button>
              ))}
            </div>
          )}
          <div>
            <span className="pl-label mb-1.5 block">Capa</span>
            <div className="flex flex-wrap items-center gap-3">
              <Cores tom={tom} setTom={setTom} />
              <button type="button" className="btn btn-linha btn-sm" onClick={() => setDesenho((d) => (d % 6) + 1)}>
                Outro desenho
              </button>
            </div>
          </div>
        </div>
      </div>
    </Janela>
  );
}

function Ajustes({ a, habitos, rodar, pendente, fechar }: { a: AjustesBiblioteca; habitos: { id: string; nome: string }[]; rodar: Rodar; pendente: boolean; fechar: () => void }) {
  const [habito, setHabito] = useState(a.habitoId && habitos.some((h) => h.id === a.habitoId) ? a.habitoId : "");
  const [meta, setMeta] = useState(a.metaAno ? String(a.metaAno) : "");
  return (
    <Janela
      titulo="Ajustes da Biblioteca"
      fechar={fechar}
      largura={460}
      rodape={(sair) => (
        <>
          <button type="button" className="btn btn-linha" onClick={sair}>
            Cancelar
          </button>
          <button type="button" className="btn btn-acao" disabled={pendente} onClick={() => rodar(() => salvarAjustesBiblioteca({ habitoId: habito || null, metaAno: meta ? Number(meta) : null }), fechar)}>
            Salvar
          </button>
        </>
      )}
    >
      <div className="flex flex-col gap-5">
        <label className="block">
          <span className="pl-label mb-1.5 block">Marcar um hábito quando eu registrar páginas</span>
          <select className="campo" value={habito} onChange={(e) => setHabito(e.target.value)}>
            <option value="">Não marcar nenhum</option>
            {habitos.map((h) => (
              <option key={h.id} value={h.id}>
                {h.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="pl-label mb-1.5 block">Livros que quero ler no ano (opcional)</span>
          <input className="campo" inputMode="numeric" placeholder="sem meta" value={meta} onChange={(e) => setMeta(e.target.value.replace(/\D/g, ""))} />
        </label>
      </div>
    </Janela>
  );
}
