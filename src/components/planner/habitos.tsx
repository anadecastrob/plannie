"use client";

/**
 * Hábitos v6, "igual ao original". Grade de blocos logo abaixo do lago e o cartão Água.
 *
 * - O bloco inteiro é o botão: "por vezes" soma 1 (cheio volta a 0), "feito ou não"
 *   alterna, "por tempo" marca a meta ou zera. ··· abre Desmarcar, Tirar 1 (ou 10 min),
 *   Pular hoje e Editar; no celular, toque longo abre o mesmo menu.
 * - ▶ liga o timer de foco ao hábito (o cartão Foco conta e grava no fim).
 * - Água espelha o primeiro hábito "por vezes" de água (ícone de gota ou nome com "água").
 * - A tela muda na hora e volta se o servidor recusar; o lago recebe as flores na hora.
 *
 * Visual anterior: o componente `Habitos` de cartoes-hoje.tsx continua lá (ver CENTRAL.md).
 */

import { ArrowDown, ArrowUp, Check, Flame, Minus, Pause, Play, Plus, Sprout } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";

import { criarHabito, marcarHabito } from "@/acoes/planner";
import { type HabitoTela, ICONES_LUCIDE, lerFoco, PlantarHabito } from "@/components/planner/cartoes-hoje";
import { useMenosMovimento } from "@/components/planner/ganchos";
import { usePlanner } from "@/components/planner/interface";
import { type Flor, TONS } from "@/lib/planner-tipos";

type Modo = "alternar" | "mais" | "menos" | "valor" | "pular";
type EstadoFoco = { inicio: string; duracao: number; acumulado: number; rodandoDesde: number | null; titulo: string | null; habitoId: string | null };

const tomDe = (t: string) => (TONS.includes(t as (typeof TONS)[number]) ? t : "broto");
const ehAgua = (h: HabitoTela) => h.tipo === "conta" && (h.icone === "droplet" || /[aá]gua/i.test(h.nome));
const pct = (h: HabitoTela) => (h.tipo === "check" ? (h.feito ? 1 : 0) : Math.max(0, Math.min(1, h.valorHoje / Math.max(1, h.meta))));
const hMin = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`);
/** Flores do lago: as mesmas regras de floresDe (lib/planner.ts), mas na hora do toque. */
const floresDe = (hs: HabitoTela[]): Flor[] => hs.slice(0, 7).map((h) => ({ feito: h.feito, cor: `var(--${h.tom}-bar)`, nome: h.nome }));

function detalheCurto(h: HabitoTela, agua: boolean, restaMin: number | null, pausado: boolean) {
  if (h.pulado && !h.feito) return "Pulado hoje";
  if (h.tipo === "conta") return `${h.valorHoje} / ${h.meta}${agua ? " copos" : ""}`;
  if (h.tipo === "tempo") {
    if (h.feito) return hMin(h.meta);
    if (restaMin !== null) return `${pausado ? "pausado · " : ""}faltam ${restaMin} min`;
    return `${hMin(h.valorHoje)} / ${hMin(h.meta)}`;
  }
  return h.feito ? "Feito" : "Ainda não";
}

// ---------------------------------------------------------------- desenhos

const TINTA = "var(--hv-tinta)";
function Lotus({ cor }: { cor: string }) {
  return (
    <>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((t) => (
        <ellipse key={t} cx="0" cy="-8" rx="4.2" ry="8" fill={cor} stroke={TINTA} strokeWidth=".7" transform={`rotate(${t})`} />
      ))}
      {[22, 82, 142, 202, 262, 322].map((t) => (
        <ellipse key={t} cx="0" cy="-5" rx="3" ry="5.4" fill="#FFFAF0" opacity=".6" transform={`rotate(${t})`} />
      ))}
      <circle r="3.6" fill="#F2C14E" stroke={TINTA} strokeWidth=".6" />
    </>
  );
}
const FOLHA = <path d="M0 0 L19 -5 A20 20 0 1 1 19 5Z" fill="var(--hv-folha)" stroke={TINTA} strokeWidth=".9" transform="scale(1 .55) rotate(-90)" />;

/** Canto do bloco: broto numa folha (falta) ou lótus aberta (feito). */
function Planta({ feito, cor }: { feito: boolean; cor: string }) {
  if (feito)
    return (
      <svg className="pl-hv-pl pl-hv-flor" viewBox="-28 -40 56 52" aria-hidden>
        <g transform="translate(0 2)">{FOLHA}</g>
        <g transform="translate(0 -6) scale(1.1)">
          <g className="pl-hv-abre">
            <Lotus cor={cor} />
          </g>
        </g>
      </svg>
    );
  return (
    <svg className="pl-hv-pl pl-hv-broto" viewBox="-28 -40 56 52" aria-hidden>
      <g transform="translate(0 2) scale(.8)">{FOLHA}</g>
      <path d="M0 -14 C4 -10 4 -4 0 -2 C-4 -4 -4 -10 0 -14Z" fill={cor} opacity=".7" stroke={TINTA} strokeWidth=".8" />
    </svg>
  );
}

function Anel({ p, mostrar }: { p: number; mostrar: boolean }) {
  const L = 2 * Math.PI * 21;
  return (
    <svg className="pl-hv-anel" viewBox="0 0 48 48" aria-hidden>
      <circle cx="24" cy="24" r="21" className="trilho" />
      {mostrar && p > 0 && <circle cx="24" cy="24" r="21" className="arco" strokeDasharray={`${(L * p).toFixed(1)} ${L.toFixed(1)}`} />}
    </svg>
  );
}

const ONDA = "M-150 8 C-125 0 -100 0 -75 8 S-25 16 0 8 S50 0 75 8 S125 16 150 8 S200 0 225 8 S275 16 300 8 S350 0 375 8 S425 16 450 8 V200 H-150Z";
const ONDA_COPO = "M-150 0 C-125 -7 -100 -7 -75 0 S-25 7 0 0 S50 -7 75 0 S125 7 150 0 S200 -7 225 0 S275 7 300 0 S350 -7 375 0 S425 7 450 0";

// ------------------------------------------------------------------ cartões

export function HabitosV6({ habitos }: { habitos: HabitoTela[] }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const parado = useMenosMovimento();
  const [, comecar] = useTransition();
  const [lista, setLista] = useState(habitos);
  const [nova, setNova] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [plantar, setPlantar] = useState<HabitoTela | "novo" | null>(null);
  const [foco, setFoco] = useState<EstadoFoco | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const pendentes = useRef(0);
  const longo = useRef<{ t: number; aberto: boolean }>({ t: 0, aberto: false });
  const caixa = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pendentes.current) setLista(habitos);
  }, [habitos]);

  // ?estatico=1: imagem parada (igual a "reduzir movimento")
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("estatico") === "1") document.documentElement.classList.add("pl-estatico");
  }, []);

  // o lago acompanha na hora
  const novaNome = nova ? (lista.find((h) => h.id === nova)?.nome ?? null) : null;
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("planner:flores", { detail: { flores: floresDe(lista), nova: novaNome } }));
  }, [lista, novaNome]);

  // timer de foco ligado a um hábito "por tempo"
  useEffect(() => {
    setFoco(lerFoco());
    const ouvir = (ev: Event) => setFoco((ev as CustomEvent<EstadoFoco | null>).detail);
    window.addEventListener("planner:foco-mudou", ouvir);
    return () => window.removeEventListener("planner:foco-mudou", ouvir);
  }, []);
  useEffect(() => {
    if (!foco?.rodandoDesde || !foco.habitoId) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [foco?.rodandoDesde, foco?.habitoId]);

  // menu ···: fecha com Esc ou clique fora
  useEffect(() => {
    if (!menu) return;
    const fora = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.(".pl-hv-pop, .pl-hv-m")) setMenu(null);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        const id = menu;
        setMenu(null);
        caixa.current?.querySelector<HTMLElement>(`[data-hv="${id}"]`)?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    caixa.current?.querySelector<HTMLElement>(".pl-hv-pop button")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [menu]);

  useEffect(() => {
    if (plantar) formRef.current?.scrollIntoView({ behavior: parado ? "auto" : "smooth", block: "nearest" });
  }, [plantar, parado]);

  const comValor = (h: HabitoTela, valor: number, pulado = false): HabitoTela => {
    const feito = valor >= h.meta;
    return { ...h, valorHoje: valor, feito, pulado: pulado && !feito, sequencia: feito && !h.feito ? h.sequencia + 1 : !feito && h.feito ? Math.max(0, h.sequencia - 1) : h.sequencia, semana: [...h.semana.slice(0, 6), feito] };
  };

  function enviar(h: HabitoTela, valor: number, modo: Modo, desfazer = true) {
    const antes = { valor: h.valorHoje, pulado: !!h.pulado };
    const pular = modo === "pular";
    setMenu(null);
    setLista((l) => l.map((x) => (x.id === h.id ? comValor(x, pular ? 0 : valor, pular) : x)));
    if (!pular && valor >= h.meta && !h.feito) {
      setNova(h.id);
      window.setTimeout(() => setNova((n) => (n === h.id ? null : n)), 1600);
    }
    pendentes.current++;
    comecar(async () => {
      const r = await marcarHabito(h.id, modo, valor).catch(() => ({ ok: false, mensagem: "Sem conexão. Não marquei." }));
      pendentes.current--;
      if (!r.ok) setLista((l) => l.map((x) => (x.id === h.id ? comValor(x, antes.valor, antes.pulado) : x)));
      const volta = () => (antes.pulado ? enviar(comValor(h, 0), 0, "pular", false) : enviar(comValor(h, pular ? 0 : valor, pular), antes.valor, "valor", false));
      toast(r.mensagem, { erro: !r.ok, acao: r.ok && desfazer ? { rotulo: "Desfazer", fazer: volta } : undefined });
      if (!pendentes.current) router.refresh();
    });
  }

  const tocar = (h: HabitoTela) => {
    if (h.tipo === "conta") return h.feito ? enviar(h, 0, "valor") : enviar(h, h.valorHoje + 1, "mais");
    return enviar(h, h.feito ? 0 : h.meta, "alternar");
  };

  const timer = (h: HabitoTela) => {
    if (foco?.habitoId === h.id) return window.dispatchEvent(new CustomEvent("planner:foco-alternar"));
    if (foco) {
      toast(`Já tem um foco ligado${foco.titulo ? ` (${foco.titulo})` : ""}. Termine ou pause no cartão Foco.`);
      document.getElementById("pl-foco")?.scrollIntoView({ behavior: parado ? "auto" : "smooth", block: "center" });
      return;
    }
    window.dispatchEvent(new CustomEvent("planner:foco", { detail: { titulo: h.nome, minutos: Math.max(1, h.meta - h.valorHoje), habitoId: h.id, rolar: false } }));
  };

  // toque longo (celular): abre o menu e não marca
  const segurar = (h: HabitoTela) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") return;
      longo.current.aberto = false;
      clearTimeout(longo.current.t);
      longo.current.t = window.setTimeout(() => {
        longo.current.aberto = true;
        setMenu(h.id);
      }, 520);
    },
    onPointerUp: () => clearTimeout(longo.current.t),
    onPointerLeave: () => clearTimeout(longo.current.t),
    onPointerCancel: () => clearTimeout(longo.current.t),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      clearTimeout(longo.current.t);
      setMenu(h.id);
    },
    onClick: () => {
      if (longo.current.aberto) {
        longo.current.aberto = false;
        return;
      }
      tocar(h);
    },
  });

  const contaveis = lista.filter((h) => !(h.pulado && !h.feito));
  const feitos = lista.filter((h) => h.feito).length;
  const N = contaveis.length;
  const pulados = lista.length - N;
  const agua = lista.find(ehAgua) ?? null;
  const n = lista.length;
  const resto = (c: number) => c - (n % c) || c;

  return (
    <>
      <section className="pl-card pl-s8 pl-l8 pl-u6 pl-o1 pl-hv-card pl-entra" style={{ ["--i" as string]: 1 }} aria-labelledby="pl-hab">
        <div className="pl-card-h pl-hv-h">
          <div>
            <h2 id="pl-hab" className="pl-hv-titulo">
              Hábitos
            </h2>
            <div className="pl-hv-c" aria-live="polite">
              <b>{feitos}</b> de {N} {N > 0 && feitos >= N ? "feitos, tudo florido" : "feitos"}
              {pulados > 0 && ` · ${pulados} ${pulados === 1 ? "pulado" : "pulados"}`}
            </div>
          </div>
          {n > 0 && (
            <div className="pl-hv-tr" role="img" aria-label={`${feitos} de ${N} hábitos feitos hoje`}>
              <i className="pl-hv-tr-l" />
              {lista.map((h) =>
                h.feito ? (
                  <span key={h.id} className={`pl-hv-tr-f ${nova === h.id ? "nasce" : ""}`} title={`${h.nome}: feito`}>
                    <svg viewBox="-12 -12 24 24" aria-hidden>
                      <Lotus cor={`var(--${tomDe(h.tom)}-bar)`} />
                    </svg>
                  </span>
                ) : (
                  <span key={h.id} className={`pl-hv-tr-p ${h.pulado ? "pulado" : ""}`} title={`${h.nome}: ${h.pulado ? "pulado hoje" : "ainda não"}`} />
                ),
              )}
            </div>
          )}
          <button type="button" className="pl-round pl-hv-add" aria-label="Plantar um hábito novo" aria-expanded={plantar === "novo"} onClick={() => setPlantar((p) => (p === "novo" ? null : "novo"))}>
            <Plus size={20} strokeWidth={2} />
          </button>
        </div>

        <div className="pl-hvs" ref={caixa}>
          {lista.map((h, k) => {
            const tom = tomDe(h.tom);
            const Icone = ICONES_LUCIDE[h.icone ?? ""] ?? Sprout;
            const ligado = foco?.habitoId === h.id && h.tipo === "tempo" && !h.feito;
            const rodando = ligado && !!foco?.rodandoDesde;
            const decorridoMin = ligado && foco ? (foco.acumulado + (foco.rodandoDesde ? agora - foco.rodandoDesde : 0)) / 60_000 : 0;
            const restaMin = ligado && foco ? Math.max(0, Math.ceil(foco.duracao - decorridoMin)) : null;
            const p = ligado ? Math.min(1, (h.valorHoje + decorridoMin) / Math.max(1, h.meta)) : pct(h);
            const enche = h.tipo !== "check" && p > 0 && !h.feito;
            const ehA = agua?.id === h.id;
            const det = detalheCurto(h, ehA, restaMin, ligado && !rodando);
            const acao = h.pulado && !h.feito ? "Pulado hoje. Toque para marcar" : h.tipo === "conta" ? (h.feito ? "Completo. Toque para recomeçar" : "Toque para somar 1") : h.feito ? "Feito. Toque para desmarcar" : "Toque para marcar como feito";
            const rotulo = `${h.nome}: ${det}${h.tipo === "check" && h.detalhe ? ` (${h.detalhe})` : ""}. ${h.sequencia} ${h.sequencia === 1 ? "dia seguido" : "dias seguidos"}. ${acao}`;
            const temPlay = h.tipo === "tempo" && !h.feito;
            return (
              <div key={h.id} className={`pl-hv pl-hb-${tom} ${h.feito ? "on" : ""} ${enche ? "cheio" : ""} ${h.pulado && !h.feito ? "pulado" : ""} ${nova === h.id ? "nasce" : ""} ${rodando ? "roda" : ""} ${temPlay ? "tem-play" : ""} ${menu === h.id ? "com-menu" : ""}`} style={{ ["--k" as string]: k }}>
                {enche && (
                  <svg className="pl-hv-agua" viewBox="0 0 300 200" preserveAspectRatio="none" aria-hidden style={{ height: `calc(${(p * 100).toFixed(1)}% + 8px)` }}>
                    <path d={ONDA} />
                  </svg>
                )}
                {h.feito && <span className="pl-hv-luz" aria-hidden />}
                <button type="button" data-hv={h.id} className="pl-hv-alvo" aria-pressed={h.feito} aria-label={rotulo} {...segurar(h)} />
                <div className="pl-hv-t">
                  <span className="pl-hv-i" aria-hidden>
                    <Anel p={p} mostrar={h.tipo !== "check" && !h.feito} />
                    <span className="pl-hv-ic">{h.feito ? <Check size={19} strokeWidth={2.8} /> : <Icone size={20} strokeWidth={1.8} />}</span>
                  </span>
                  <span className={`pl-hv-s ${h.sequencia ? "" : "zero"}`} title={`${h.sequencia} ${h.sequencia === 1 ? "dia seguido" : "dias seguidos"}`} aria-hidden>
                    <Flame size={14} strokeWidth={2} />
                    {h.sequencia}
                  </span>
                  <span className="pl-hv-r">
                    <button type="button" className="pl-hv-m" aria-label={`${h.nome}: mais opções`} aria-haspopup="menu" aria-expanded={menu === h.id} onClick={() => setMenu((m) => (m === h.id ? null : h.id))}>
                      <i />
                      <i />
                      <i />
                    </button>
                    {temPlay && (
                      <button type="button" className="pl-hv-play" aria-label={`${h.nome}: ${rodando ? "pausar" : ligado ? "continuar" : "começar"} o timer`} onClick={() => timer(h)}>
                        {rodando ? <Pause size={14} strokeWidth={2.4} fill="currentColor" /> : <Play size={14} strokeWidth={2.4} fill="currentColor" />}
                      </button>
                    )}
                  </span>
                </div>
                <div className="pl-hv-b" aria-hidden>
                  <div className="pl-hv-n">{h.nome}</div>
                  <div className="pl-hv-d">{det}</div>
                </div>
                <span className="pl-hv-p" aria-hidden>
                  <Planta feito={h.feito} cor={`var(--${tom}-bar)`} />
                </span>
                {nova === h.id && (
                  <span className="pl-hv-mais" aria-hidden>
                    <Flame size={13} strokeWidth={2.2} />
                    +1
                  </span>
                )}
                {menu === h.id && (
                  <div className="pl-hv-pop" role="menu" aria-label={`${h.nome}: opções`} onKeyDown={(e) => setaMenu(e)}>
                    {(h.valorHoje > 0 || h.feito || h.pulado) && (
                      <button type="button" role="menuitem" onClick={() => enviar(h, 0, "valor")}>
                        {h.pulado && !h.feito ? "Desfazer o pulo" : "Desmarcar hoje"}
                      </button>
                    )}
                    {h.tipo !== "check" && h.valorHoje > 0 && (
                      <button type="button" role="menuitem" onClick={() => (h.tipo === "tempo" ? enviar(h, Math.max(0, h.valorHoje - 10), "valor") : enviar(h, Math.max(0, h.valorHoje - 1), "menos"))}>
                        {h.tipo === "tempo" ? "Tirar 10 min" : "Tirar 1"}
                      </button>
                    )}
                    {!h.pulado && (
                      <button type="button" role="menuitem" onClick={() => enviar(h, 0, "pular")}>
                        Pular hoje
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenu(null);
                        setPlantar(h);
                      }}
                    >
                      Editar hábito
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          <button type="button" className="pl-hv pl-hv-novo" style={{ ["--s2" as string]: resto(2), ["--s4" as string]: resto(4), ["--s5" as string]: resto(5) }} aria-expanded={plantar === "novo"} onClick={() => setPlantar((p) => (p === "novo" ? null : "novo"))}>
            <Sprout size={22} strokeWidth={1.8} />
            <span>{n ? "Plantar outro" : "Plantar o primeiro hábito"}</span>
          </button>
        </div>
        {plantar && (
          <div ref={formRef}>
            <PlantarHabito key={plantar === "novo" ? "novo" : plantar.id} inicial={plantar === "novo" ? undefined : plantar} fechar={() => setPlantar(null)} />
          </div>
        )}
      </section>

      <Agua h={agua} parado={parado} servir={(d) => agua && (d > 0 ? enviar(agua, agua.valorHoje + 1, "mais") : enviar(agua, Math.max(0, agua.valorHoje - 1), "menos"))} />
    </>
  );
}

/** Setas no menu ···: sobe e desce entre as opções. */
function setaMenu(e: React.KeyboardEvent<HTMLDivElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const itens = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
  const i = itens.indexOf(document.activeElement as HTMLButtonElement);
  itens[(i + (e.key === "ArrowDown" ? 1 : -1) + itens.length) % itens.length]?.focus();
}

// ---------------------------------------------------------------- água

function Agua({ h, parado, servir }: { h: HabitoTela | null; parado: boolean; servir: (d: 1 | -1) => void }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const [servindo, setServindo] = useState(false);
  const uid = useId().replace(/:/g, "");
  const t = useRef(0);
  useEffect(() => () => clearTimeout(t.current), []);

  const classe = "pl-card pl-s4 pl-l4 pl-u3 pl-o1 pl-hv-agua-c pl-entra";
  if (!h)
    return (
      <section className={classe} style={{ ["--i" as string]: 2 }} aria-labelledby="pl-agua">
        <div className="pl-card-h pl-hv-h">
          <div>
            <h2 id="pl-agua" className="pl-hv-titulo">
              Água
            </h2>
            <div className="pl-hv-c">nenhum hábito de água ainda</div>
          </div>
        </div>
        <p className="pl-vazio">O copo conta os copos de um hábito “por vezes” com a gota ou com “água” no nome.</p>
        <button
          type="button"
          className="btn btn-acao mt-3 self-start"
          disabled={pendente}
          onClick={() =>
            comecar(async () => {
              const r = await criarHabito({ nome: "Beber água", tipo: "conta", meta: 8, icone: "droplet", tom: "ceu", detalhe: null }).catch(() => ({ ok: false, mensagem: "Sem conexão. Não plantei." }));
              toast(r.mensagem, { erro: !r.ok });
              if (r.ok) router.refresh();
            })
          }
        >
          <Plus size={16} strokeWidth={2} /> Plantar “Beber água”
        </button>
      </section>
    );

  const m = Math.max(1, h.meta);
  const v = h.valorHoje;
  const p = Math.max(0, Math.min(1, v / m));
  const cheio = v >= m;
  const y = (272 - 216 * p).toFixed(1);
  const marcas = m <= 16 ? Array.from({ length: m - 1 }, (_, i) => ({ y: 272 - (216 * (i + 1)) / m, longa: i % 2 === 1 })) : [0.25, 0.5, 0.75].map((f) => ({ y: 272 - 216 * f, longa: true }));

  const muda = (d: 1 | -1) => {
    if (d > 0 && cheio) return;
    if (d < 0 && v <= 0) return;
    if (d > 0 && !parado) {
      setServindo(false);
      requestAnimationFrame(() => setServindo(true));
      clearTimeout(t.current);
      t.current = window.setTimeout(() => setServindo(false), 1000);
    }
    servir(d);
  };

  return (
    <section className="pl-card pl-s4 pl-l4 pl-u3 pl-o1 pl-hv-agua-c pl-entra" style={{ ["--i" as string]: 2 }} aria-labelledby="pl-agua">
      <div className="pl-card-h pl-hv-h">
        <div>
          <h2 id="pl-agua" className="pl-hv-titulo">
            Água
          </h2>
          <div className="pl-hv-c" aria-live="polite">
            <b>{v}</b> de {m} copos{cheio ? ", tudo certo" : ""}
          </div>
        </div>
      </div>
      <div className="pl-copo-w">
        <svg className={`pl-copo ${servindo ? "servindo" : ""}`} viewBox="0 0 300 300" role="img" aria-label={`Copo com ${v} de ${m} copos de água hoje`}>
          <defs>
            <clipPath id={`${uid}-in`}>
              <path d="M72 48 L228 48 L214 268 Q213 278 202 278 L98 278 Q87 278 86 268Z" />
            </clipPath>
            <linearGradient id={`${uid}-ag`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--hv-agua-1)" />
              <stop offset="1" stopColor="var(--hv-agua-2)" />
            </linearGradient>
          </defs>
          <ellipse cx="150" cy="284" rx="78" ry="8" fill="var(--hv-sombra-copo)" />
          <g clipPath={`url(#${uid}-in)`}>
            <g className="pl-copo-nivel" style={{ ["--y" as string]: `${y}px` }}>
              <g className="pl-copo-onda">
                <path d={`${ONDA_COPO} V300 H-150Z`} fill={`url(#${uid}-ag)`} />
                <path d={ONDA_COPO} fill="none" stroke="var(--hv-agua-linha)" strokeWidth="2" />
              </g>
              {p > 0.12 && (
                <g>
                  {(
                    [
                      [112, -4, -8],
                      [146, -10, 6],
                      [178, -2, -4],
                    ] as const
                  ).map(([x, yy, r], i) => (
                    <g key={i} transform={`translate(${x} ${yy}) rotate(${r})`}>
                      <g className="pl-copo-boia" style={{ ["--d" as string]: `${i * 0.7}s` }}>
                        <rect x="-15" y="-13" width="30" height="27" rx="7" fill="var(--hv-gelo)" stroke="var(--hv-agua-linha)" strokeWidth="1.6" />
                        <path d="M-8 -6 q4 -3 9 -2" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".8" />
                      </g>
                    </g>
                  ))}
                </g>
              )}
              {p > 0 && (
                <g className="pl-copo-bolhas">
                  {(
                    [
                      [120, 180, 0],
                      [150, 230, 0.8],
                      [176, 150, 1.6],
                      [134, 120, 2.3],
                      [164, 200, 3.1],
                    ] as const
                  ).map(([x, yy, d]) => (
                    <circle key={x} cx={x} cy={yy} r={2.2 + (x % 3)} style={{ ["--d" as string]: `${d}s` }} />
                  ))}
                </g>
              )}
            </g>
          </g>
          <g className="pl-copo-regua">
            {marcas.map((mk, i) => (
              <path key={i} d={`M${mk.longa ? 200 : 206} ${mk.y.toFixed(1)} H214`} />
            ))}
          </g>
          <path d="M72 48 L228 48 L214 268 Q213 278 202 278 L98 278 Q87 278 86 268Z" fill="var(--hv-vidro)" stroke="var(--hv-vidro-linha)" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M88 64 L100 250" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".55" />
          <ellipse cx="150" cy="48" rx="78" ry="6" fill="none" stroke="var(--hv-vidro-linha)" strokeWidth="2" />
          {cheio && (
            <g transform="translate(214 46)">
              <g className="pl-copo-limao">
                <circle r="24" fill="#F4CF47" stroke="var(--hv-vidro-linha)" strokeWidth="1.6" />
                <circle r="19" fill="#FBE68A" />
                {Array.from({ length: 8 }, (_, i) => (
                  <path key={i} d={`M0 0 L${(Math.cos((i * Math.PI) / 4) * 17).toFixed(1)} ${(Math.sin((i * Math.PI) / 4) * 17).toFixed(1)}`} stroke="#F4CF47" strokeWidth="1.6" />
                ))}
                <circle r="3" fill="#F4CF47" />
              </g>
            </g>
          )}
          <g className="pl-copo-jarra" aria-hidden>
            <path d="M0 0 L58 0 L66 52 Q66 60 58 60 L8 60 Q0 60 0 52Z" fill="var(--hv-vidro)" stroke="var(--hv-vidro-linha)" strokeWidth="2.2" />
            <path d="M2 24 L64 24 L66 52 Q66 60 58 60 L8 60 Q0 60 0 52Z" fill={`url(#${uid}-ag)`} opacity=".9" />
            <path d="M58 8 C78 8 82 40 64 44" fill="none" stroke="var(--hv-vidro-linha)" strokeWidth="2.4" />
            <path d="M0 0 L-12 -6" stroke="var(--hv-vidro-linha)" strokeWidth="2.4" strokeLinecap="round" />
          </g>
          <path className="pl-copo-jato" d={`M150 30 V${y}`} stroke="var(--hv-agua-2)" strokeWidth="7" strokeLinecap="round" fill="none" />
        </svg>
        <span
          className="pl-copo-aj"
          role="slider"
          tabIndex={0}
          aria-label="Copos de água hoje: setas para cima e para baixo"
          aria-valuemin={0}
          aria-valuemax={m}
          aria-valuenow={v}
          aria-valuetext={`${v} de ${m} copos`}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowRight") {
              e.preventDefault();
              muda(1);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
              e.preventDefault();
              muda(-1);
            }
          }}
        >
          <ArrowUp size={14} strokeWidth={2} aria-hidden />
          <ArrowDown size={14} strokeWidth={2} aria-hidden />
        </span>
      </div>
      <div className="pl-copo-b">
        <button type="button" className="pl-round pl-copo-menos" aria-label="Tirar um copo" disabled={v <= 0} onClick={() => muda(-1)}>
          <Minus size={20} strokeWidth={2} />
        </button>
        <button type="button" className="btn btn-acao pl-copo-servir" disabled={cheio} onClick={() => muda(1)}>
          <Plus size={17} strokeWidth={2} /> Servir um copo
        </button>
      </div>
    </section>
  );
}
