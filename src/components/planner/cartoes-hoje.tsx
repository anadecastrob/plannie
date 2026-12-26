"use client";

import { ArrowUpRight, BookOpen, Brain, Check, ChevronRight, Coffee, Droplet, Dumbbell, Flame, Footprints, Heart, Leaf, Minus, Moon, Music, Pause, PenLine, Pin, Play, Plus, Sprout, Star, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { concluir, criarHabito, criarNota, destacar, editarHabito, marcarHabito, registrarFoco } from "@/acoes/planner";
import { usePlanner } from "@/components/planner/interface";
import { nomeArea } from "@/lib/central-tipos";
import { ICONES_HABITO, TIPOS_HABITO, TONS } from "@/lib/planner-tipos";

const COR_AREA: Record<string, string> = { Pessoal: "var(--ceu-bar)", Empresa: "var(--coral-bar)" };

function Ck({ feito, rotulo, onClick, disabled }: { feito: boolean; rotulo: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="checkbox" aria-checked={feito} aria-label={rotulo} className="pl-ck" onClick={onClick} disabled={disabled}>
      {feito && (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path className="pl-ck-traco" d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      )}
    </button>
  );
}

// ------------------------------------------------------------ 3 principais

type ItemTop = { id: string; titulo: string; feito: boolean; area: string | null };
type ItemResto = { id: string; titulo: string; area: string | null; atrasada: boolean };

/** As 3 principais: a linha inteira marca. Lugar vazio abre a lista para escolher. */
export function Top3({ top3, resto, candidatas }: { top3: ItemTop[]; resto: ItemResto[]; candidatas: ItemResto[] }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [, comecar] = useTransition();
  const [feitos, setFeitos] = useState<Set<string>>(new Set(top3.filter((t) => t.feito).map((t) => t.id)));
  const [escolhendo, setEscolhendo] = useState(false);
  const pendentes = useRef(0);
  useEffect(() => {
    if (!pendentes.current) setFeitos(new Set(top3.filter((t) => t.feito).map((t) => t.id)));
  }, [top3]);

  const marcar = (id: string, titulo: string, feito: boolean) => {
    const mudar = (f: boolean) =>
      setFeitos((s) => {
        const n = new Set(s);
        if (f) n.add(id);
        else n.delete(id);
        return n;
      });
    mudar(feito);
    pendentes.current++;
    comecar(async () => {
      const r = await concluir(id, feito).catch(() => ({ ok: false, mensagem: "Sem conexão. Tente de novo." }));
      pendentes.current--;
      if (!r.ok) mudar(!feito);
      toast(r.ok ? (feito ? `Feito: ${titulo}` : `Reaberta: ${titulo}`) : r.mensagem, { erro: !r.ok, acao: r.ok && feito ? { rotulo: "Desfazer", fazer: () => marcar(id, titulo, false) } : undefined });
      if (!pendentes.current) router.refresh();
    });
  };
  const estrela = (id: string, pos: number | null) =>
    comecar(async () => {
      const r = await destacar(id, pos).catch(() => ({ ok: false, mensagem: "Sem conexão. Tente de novo." }));
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok && pos !== null) setEscolhendo(false);
      router.refresh();
    });

  const feitasTop = top3.filter((t) => feitos.has(t.id)).length;
  const curto = resto.slice(0, 3);
  const mais = resto.slice(3);
  const linha = (t: ItemResto) => {
    const feito = feitos.has(t.id);
    return (
      <div key={t.id} className={`pl-row pl-rs ${feito ? "pl-done" : ""}`}>
        <Ck feito={feito} rotulo={`Feito: ${t.titulo}`} onClick={() => marcar(t.id, t.titulo, !feito)} />
        <a href={`/demandas/${t.id}`} className="pl-t min-w-0 flex-1 truncate hover:underline">
          {t.titulo}
        </a>
        {t.atrasada && !feito && <span className="pl-from pl-tarde">atrasada</span>}
      </div>
    );
  };

  return (
    <section className="pl-card pl-s6 pl-l4 pl-u3 pl-o1 pl-top3 pl-entra" style={{ ["--i" as string]: 2 }} aria-labelledby="pl-top3">
      <div className="pl-card-h">
        <h2 id="pl-top3">As 3 principais</h2>
        <div className="pl-r">
          <span className="pl-chip">
            {feitasTop} de {top3.length || 3}
          </span>
        </div>
      </div>
      {top3.map((t, i) => {
        const feito = feitos.has(t.id);
        return (
          <div key={t.id} className={`pl-row pl-t3 ${feito ? "pl-done" : ""}`}>
            <button type="button" className="pl-t3-alvo" aria-pressed={feito} aria-label={`${t.titulo}. ${feito ? "Feita. Toque para reabrir" : "Toque para marcar como feita"}`} onClick={() => marcar(t.id, t.titulo, !feito)} />
            <span className="pl-n" aria-hidden>
              {i + 1}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <span className="pl-t block">{t.titulo}</span>
              {t.area && (
                <div className="pl-m">
                  <span className="pl-dot" style={{ background: COR_AREA[t.area] ?? "var(--faint)", width: 7, height: 7 }} aria-hidden /> {nomeArea(t.area)}
                </div>
              )}
            </div>
            <span className="pl-t3-b">
              <a className="pl-estrela" href={`/demandas/${t.id}`} aria-label={`Abrir: ${t.titulo}`} title="Abrir a tarefa">
                <ArrowUpRight size={15} strokeWidth={1.8} />
              </a>
              <button type="button" className="pl-estrela" aria-label={`Tirar das 3 principais: ${t.titulo}`} title="Tirar das 3 principais" onClick={() => estrela(t.id, null)}>
                <X size={14} strokeWidth={1.8} />
              </button>
            </span>
            <span className={`pl-ck ${feito ? "on" : ""}`} aria-hidden>
              {feito && <Check size={16} strokeWidth={3} />}
            </span>
          </div>
        );
      })}
      {top3.length < 3 && (
        <button type="button" className="pl-row pl-t3-vazio" aria-expanded={escolhendo} onClick={() => setEscolhendo((v) => !v)}>
          <span className="pl-n" aria-hidden>
            {top3.length + 1}
          </span>
          <span className="pl-t">Escolher uma</span>
          <span className="pl-r">
            <Plus size={18} strokeWidth={1.8} />
          </span>
        </button>
      )}
      {escolhendo && top3.length < 3 && (
        <div className="pl-escolher">
          {candidatas.length === 0 && <p className="pl-vazio">Nenhuma tarefa aberta. Crie uma com a tecla N.</p>}
          {candidatas.map((t) => (
            <button key={t.id} type="button" className="pl-row pl-rs pl-row-ir" onClick={() => estrela(t.id, top3.length + 1)}>
              <Star size={15} strokeWidth={1.8} style={{ color: "var(--mel-ink)", flex: "none" }} />
              <span className="pl-t min-w-0 flex-1 truncate">{t.titulo}</span>
              {t.area && <span className="pl-from">{nomeArea(t.area)}</span>}
            </button>
          ))}
        </div>
      )}
      {!escolhendo && resto.length > 0 && (
        <>
          <div className="pl-label pl-rs-l">Depois, se der</div>
          {curto.map(linha)}
          {mais.length > 0 && (
            <details className="pl-rest" style={{ marginTop: 0, paddingTop: 0 }}>
              <summary>
                <ChevronRight size={14} strokeWidth={1.8} className="pl-seta" />
                Mais {mais.length} de hoje
              </summary>
              {mais.map(linha)}
            </details>
          )}
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------- foco

type EstadoFoco = { inicio: string; duracao: number; acumulado: number; rodandoDesde: number | null; titulo: string | null; habitoId: string | null };
const CHAVE_FOCO = "planner:foco";
const lerFoco = (): EstadoFoco | null => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_FOCO) ?? "null");
  } catch {
    return null;
  }
};
const gravarFoco = (e: EstadoFoco | null) => {
  try {
    if (e) localStorage.setItem(CHAVE_FOCO, JSON.stringify(e));
    else localStorage.removeItem(CHAVE_FOCO);
  } catch {
    /* sem armazenamento */
  }
  // v6: o bloco do hábito mostra ❚❚ enquanto o timer dele roda
  window.dispatchEvent(new CustomEvent("planner:foco-mudou", { detail: e }));
};
export { lerFoco };

/** Timer de foco (25 min). Sobrevive à troca de tela; ao terminar, a sessão vai para o banco. */
export function Foco({ sessoes, tituloAgora }: { sessoes: { id: string; inicio: string; minutos: number; titulo: string | null }[]; tituloAgora: string | null }) {
  const { toast, abrir } = usePlanner();
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoFoco | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const salvando = useRef(false);

  useEffect(() => setEstado(lerFoco()), []);
  useEffect(() => {
    if (!estado?.rodandoDesde) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [estado?.rodandoDesde]);

  const decorrido = estado ? estado.acumulado + (estado.rodandoDesde ? agora - estado.rodandoDesde : 0) : 0;
  const total = (estado?.duracao ?? 25) * 60_000;
  const resta = Math.max(0, total - decorrido);

  const terminar = useCallback(
    (e: EstadoFoco, ms: number) => {
      if (salvando.current) return;
      salvando.current = true;
      gravarFoco(null);
      setEstado(null);
      const minutos = Math.round(ms / 60_000);
      if (minutos < 1) {
        salvando.current = false;
        return;
      }
      registrarFoco({ inicio: e.inicio, minutos, titulo: e.titulo, habitoId: e.habitoId })
        .then((r) => {
          // fim de uma sessão de foco: oferece 1 minuto de respiro (nunca abre sozinho)
          toast(r.ok ? `${r.mensagem} Respirar 1 min?` : r.mensagem, { erro: !r.ok, acao: r.ok ? { rotulo: "Respirar", fazer: () => abrir("respirar", { minutos: 1 }) } : undefined });
          router.refresh();
        })
        .finally(() => (salvando.current = false));
    },
    [router, toast, abrir],
  );

  useEffect(() => {
    if (estado?.rodandoDesde && resta === 0) terminar(estado, total);
  }, [estado, resta, total, terminar]);

  const comecar = useCallback((titulo: string | null, minutos = 25, habitoId: string | null = null) => {
    const e: EstadoFoco = { inicio: new Date().toISOString(), duracao: minutos, acumulado: 0, rodandoDesde: Date.now(), titulo, habitoId };
    gravarFoco(e);
    setEstado(e);
    setAgora(Date.now());
  }, []);

  // hábito "por tempo" pede para começar o foco já ligado a ele
  useEffect(() => {
    const ouvir = (ev: Event) => {
      const d = (ev as CustomEvent<{ titulo: string; minutos: number; habitoId: string; rolar?: boolean }>).detail;
      comecar(d.titulo, d.minutos, d.habitoId);
      if (d.rolar !== false) document.getElementById("pl-foco")?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    window.addEventListener("planner:foco", ouvir);
    return () => window.removeEventListener("planner:foco", ouvir);
  }, [comecar]);
  // v6: ❚❚ / ▶ no bloco do hábito pausa ou continua o timer que já está ligado a ele
  useEffect(() => {
    const ouvir = () => pausar();
    window.addEventListener("planner:foco-alternar", ouvir);
    return () => window.removeEventListener("planner:foco-alternar", ouvir);
  });

  function pausar() {
    if (!estado) return;
    const e = estado.rodandoDesde ? { ...estado, acumulado: estado.acumulado + (Date.now() - estado.rodandoDesde), rodandoDesde: null } : { ...estado, rodandoDesde: Date.now() };
    gravarFoco(e);
    setEstado(e);
    setAgora(Date.now());
  }
  function mais5() {
    if (!estado) return;
    const e = { ...estado, duracao: estado.duracao + 5 };
    gravarFoco(e);
    setEstado(e);
  }

  const mm = Math.floor(resta / 60_000);
  const ss = Math.floor((resta % 60_000) / 1000);
  const len = 315;
  const fim = estado ? len * (resta / total) : len;
  const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const meta = Math.max(4, sessoes.length + (estado ? 1 : 0));

  return (
    <section id="pl-foco" className="pl-card pl-s4 pl-l3 pl-u3 pl-o3 pl-entra" style={{ ["--i" as string]: 9 }} aria-labelledby="pl-foco-t">
      <div className="pl-card-h">
        <h2 id="pl-foco-t">Foco</h2>
        <div className="pl-r">
          <span className="pl-chip">
            {sessoes.length} de {meta} hoje
          </span>
        </div>
      </div>
      <div className="pl-focus">
        <svg width="112" height="112" viewBox="0 0 120 120" aria-hidden>
          <circle cx="60" cy="60" r="50" stroke="var(--surface-2)" strokeWidth="10" fill="none" />
          <circle className="pl-anel-foco" cx="60" cy="60" r="50" stroke="var(--accent)" strokeWidth="10" fill="none" strokeLinecap="round" transform="rotate(-90 60 60)" pathLength={len} strokeDasharray={len} strokeDashoffset={len - fim} />
        </svg>
        <div>
          <div className="pl-tm" role="timer" aria-live="off" aria-label={estado ? `Faltam ${mm} minutos` : "Foco parado"}>
            {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
          </div>
          <div className="pl-muted" style={{ fontSize: 13, margin: "4px 0 12px" }}>
            {estado ? `de ${estado.duracao} min${estado.titulo ? ` · ${estado.titulo}` : ""}${!estado.rodandoDesde ? " · pausado" : ""}` : `25 min${tituloAgora ? ` · ${tituloAgora}` : ""}`}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {estado ? (
              <>
                <button type="button" className="pl-round" aria-label={estado.rodandoDesde ? "Pausar" : "Continuar"} onClick={pausar}>
                  {estado.rodandoDesde ? <Pause size={20} strokeWidth={1.8} /> : <Play size={20} strokeWidth={1.8} />}
                </button>
                <button type="button" className="btn btn-linha btn-sm" onClick={mais5}>
                  +5 min
                </button>
                <button type="button" className="btn btn-fantasma btn-sm" onClick={() => terminar(estado, decorrido)}>
                  Terminar
                </button>
              </>
            ) : (
              <button type="button" className="pl-round" aria-label="Começar 25 minutos de foco" onClick={() => comecar(tituloAgora)}>
                <Play size={20} strokeWidth={1.8} />
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="pl-ses">
        {sessoes.length === 0 && !estado && <span>nenhuma ainda</span>}
        {sessoes.map((s) => (
          <span key={s.id} className="ok" title={s.titulo ?? undefined}>
            <Check size={13} strokeWidth={2.4} />
            {hora(s.inicio)} · {s.minutos} min
          </span>
        ))}
        {estado && <span className="now">{hora(estado.inicio)} agora</span>}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------- hábitos

export type HabitoTela = { id: string; nome: string; tipo: string; meta: number; icone: string | null; tom: string; detalhe: string | null; valorHoje: number; feito: boolean; semana: boolean[]; sequencia: number; pulado?: boolean };
export { ICONES as ICONES_LUCIDE };

const ICONES: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  footprints: Footprints,
  book: BookOpen,
  pen: PenLine,
  droplet: Droplet,
  moon: Moon,
  dumbbell: Dumbbell,
  leaf: Leaf,
  coffee: Coffee,
  music: Music,
  brain: Brain,
  heart: Heart,
  sprout: Sprout,
};

function detalheDe(h: HabitoTela) {
  if (h.tipo === "conta") return `${h.valorHoje} de ${h.meta}`;
  if (h.tipo === "tempo") return h.feito || !h.valorHoje ? `${h.meta} min${h.feito ? " · feito" : ""}` : `${h.valorHoje} de ${h.meta} min`;
  return h.detalhe ?? (h.feito ? "feito hoje" : "ainda não");
}

const VISIVEIS = 7;

/**
 * Hábitos: o bloco inteiro é o botão. Um toque marca, outro desmarca; os "por
 * vezes" somam 1 a cada toque e têm o − ao lado; os "por tempo" ficam feitos
 * com o toque e têm o ▶ à parte. A tela muda na hora e volta se o servidor recusar.
 */
export function Habitos({ habitos }: { habitos: HabitoTela[] }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [, comecar] = useTransition();
  const [lista, setLista] = useState(habitos);
  const [bump, setBump] = useState<string | null>(null);
  const [plantar, setPlantar] = useState(false);
  const [todos, setTodos] = useState(false);
  const pendentes = useRef(0);
  useEffect(() => {
    if (!pendentes.current) setLista(habitos);
  }, [habitos]);
  const feitos = lista.filter((h) => h.feito).length;

  const comValor = (h: HabitoTela, valor: number): HabitoTela => {
    const feito = valor >= h.meta;
    return { ...h, valorHoje: valor, feito, sequencia: feito && !h.feito ? h.sequencia + 1 : !feito && h.feito ? Math.max(0, h.sequencia - 1) : h.sequencia, semana: [...h.semana.slice(0, 6), feito] };
  };

  function enviar(h: HabitoTela, valor: number, modo: "alternar" | "mais" | "menos" | "valor", desfazer = true) {
    const antes = h.valorHoje;
    setLista((l) => l.map((x) => (x.id === h.id ? comValor(x, valor) : x)));
    if (valor >= h.meta && !h.feito) {
      setBump(h.id);
      window.setTimeout(() => setBump(null), 450);
    }
    pendentes.current++;
    comecar(async () => {
      const r = await marcarHabito(h.id, modo, valor).catch(() => ({ ok: false, mensagem: "Sem conexão. Não marquei." }));
      pendentes.current--;
      if (!r.ok) setLista((l) => l.map((x) => (x.id === h.id ? comValor(x, antes) : x)));
      toast(r.mensagem, { erro: !r.ok, acao: r.ok && desfazer ? { rotulo: "Desfazer", fazer: () => enviar(comValor(h, valor), antes, "valor", false) } : undefined });
      if (!pendentes.current) router.refresh();
    });
  }
  const tocar = (h: HabitoTela) => (h.tipo === "conta" ? enviar(h, h.valorHoje + 1, "mais") : enviar(h, h.feito ? 0 : h.meta, "alternar"));
  const timer = (h: HabitoTela) => window.dispatchEvent(new CustomEvent("planner:foco", { detail: { titulo: h.nome, minutos: Math.max(1, h.meta - h.valorHoje), habitoId: h.id } }));

  const visiveis = todos ? lista : lista.slice(0, VISIVEIS);
  return (
    <section className="pl-card pl-s8 pl-l8 pl-u6 pl-o1 pl-cartao-habs pl-entra" style={{ ["--i" as string]: 1 }} aria-labelledby="pl-hab">
      <div className="pl-card-h">
        <h2 id="pl-hab">Hábitos</h2>
        <span className="pl-muted pl-hide-m" style={{ fontSize: 13 }}>
          um toque marca
        </span>
        <div className="pl-r">
          <span className="pl-chip" aria-live="polite">
            {lista.length > 0 && feitos === lista.length ? "todos floresceram" : `${feitos} de ${lista.length} floresceram`}
          </span>
          {lista.length > VISIVEIS && (
            <button type="button" className="pl-link" aria-expanded={todos} onClick={() => setTodos((v) => !v)}>
              {todos ? "Ver menos" : "Ver todos"}
            </button>
          )}
        </div>
      </div>
      <div className="pl-habs">
        {visiveis.map((h) => {
          const Icone = ICONES[h.icone ?? ""] ?? Sprout;
          const conta = h.tipo === "conta";
          return (
            <div key={h.id} className={`pl-hb pl-hb-${TONS.includes(h.tom as (typeof TONS)[number]) ? h.tom : "broto"} ${h.feito ? "on" : ""}`}>
              <button type="button" className="pl-hb-alvo" aria-pressed={h.feito} aria-label={`${h.nome}, ${detalheDe(h)}. ${conta ? "Toque para somar 1" : h.feito ? "Feito. Toque para desmarcar" : "Toque para marcar"}`} onClick={() => tocar(h)} />
              <div className="pl-hb-t">
                <span className="pl-hb-i" aria-hidden>
                  <Icone size={17} strokeWidth={1.8} />
                </span>
                <span className={`pl-streak ${h.sequencia ? "" : "zero"} ${bump === h.id ? "bump" : ""}`} title={`${h.sequencia} dias seguidos`}>
                  <Flame size={13} strokeWidth={1.8} />
                  {h.sequencia}
                </span>
              </div>
              <div className="pl-hb-n">{h.nome}</div>
              <div className="pl-hb-m">{detalheDe(h)}</div>
              {conta && h.meta <= 12 ? (
                <span className="pl-gotas" aria-hidden>
                  {Array.from({ length: h.meta }, (_, j) => (
                    <i key={j} className={j < h.valorHoje ? "on" : ""} />
                  ))}
                </span>
              ) : (
                <span className="pl-week" aria-hidden>
                  {h.semana.map((v, j) => (
                    <i key={j} className={`${v ? "on" : ""} ${j === 6 ? "hoje" : ""}`} />
                  ))}
                </span>
              )}
              {conta && h.valorHoje > 0 && (
                <button type="button" className="pl-hb-x" aria-label={`${h.nome}: tirar um`} title="Tirar um" onClick={() => enviar(h, h.valorHoje - 1, "menos")}>
                  <Minus size={14} strokeWidth={2.4} />
                </button>
              )}
              {h.tipo === "tempo" && !h.feito && (
                <button type="button" className="pl-hb-x" aria-label={`${h.nome}: abrir o timer`} title="Abrir o timer" onClick={() => timer(h)}>
                  <Play size={14} strokeWidth={2.4} />
                </button>
              )}
              <span className="pl-hb-b" aria-hidden>
                {h.feito ? <Check strokeWidth={2.4} /> : conta ? <Plus strokeWidth={2.4} /> : null}
              </span>
            </div>
          );
        })}
        {!plantar && (
          <button type="button" className="pl-hb pl-hb-novo" onClick={() => setPlantar(true)}>
            <Sprout size={20} strokeWidth={1.8} />
            {lista.length ? "Plantar outro" : "Plantar o primeiro hábito"}
          </button>
        )}
      </div>
      {plantar && <PlantarHabito fechar={() => setPlantar(false)} />}
    </section>
  );
}

/** Plantar um hábito novo ou, com `inicial` (v6, "Editar hábito" do menu ···), mudar um que já existe. */
export function PlantarHabito({ fechar, inicial }: { fechar: () => void; inicial?: HabitoTela }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const [tipo, setTipo] = useState(inicial?.tipo ?? "check");
  const [tom, setTom] = useState(inicial?.tom ?? "broto");
  const [icone, setIcone] = useState<string>(inicial?.icone ?? "sprout");
  return (
    <form
      className="mt-3 flex flex-col gap-3 rounded-[16px] bg-surface-2 p-3"
      aria-label={inicial ? `Editar o hábito ${inicial.nome}` : "Plantar um hábito"}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        comecar(async () => {
          const dados = { nome: String(f.get("nome") ?? ""), tipo, meta: Number(f.get("meta") || 1), tom, icone, detalhe: String(f.get("detalhe") ?? "") || null };
          const r = await (inicial ? editarHabito(inicial.id, dados) : criarHabito(dados)).catch(() => ({ ok: false, mensagem: "Sem conexão. Não guardei." }));
          toast(r.mensagem, { erro: !r.ok });
          if (r.ok) {
            fechar();
            router.refresh();
          }
        });
      }}
    >
      <label className="block">
        <span className="pl-label mb-1.5 block">Hábito</span>
        <input name="nome" className="campo" required maxLength={60} autoFocus placeholder="Caminhar" defaultValue={inicial?.nome} />
      </label>
      <div className="pl-seg self-start" role="radiogroup" aria-label="Como conta">
        {TIPOS_HABITO.map((t) => (
          <button key={t.id} type="button" role="radio" aria-checked={tipo === t.id} onClick={() => setTipo(t.id)}>
            {t.nome}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {tipo !== "check" && (
          <label className="block">
            <span className="pl-label mb-1.5 block">{tipo === "tempo" ? "Minutos" : "Vezes"}</span>
            <input key={tipo} name="meta" type="number" min={1} max={600} className="campo" defaultValue={inicial && inicial.tipo === tipo ? inicial.meta : tipo === "tempo" ? 20 : 8} />
          </label>
        )}
        <label className="block">
          <span className="pl-label mb-1.5 block">Detalhe</span>
          <input name="detalhe" className="campo" maxLength={60} placeholder="antes de dormir" defaultValue={inicial?.detalhe ?? ""} />
        </label>
      </div>
      <div>
        <span className="pl-label mb-1.5 block">Cor</span>
        <div className="flex gap-2" role="radiogroup" aria-label="Cor">
          {TONS.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={tom === t} aria-label={t} className="h-8 w-8 rounded-full" style={{ background: `var(--${t}-bar)`, outline: tom === t ? "2.5px solid var(--ink)" : "none", outlineOffset: 2 }} onClick={() => setTom(t)} />
          ))}
        </div>
      </div>
      <div>
        <span className="pl-label mb-1.5 block">Ícone</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Ícone">
          {ICONES_HABITO.map((n) => {
            const I = ICONES[n];
            return (
              <button key={n} type="button" role="radio" aria-checked={icone === n} aria-label={n} className="grid h-9 w-9 place-items-center rounded-[11px]" style={{ background: icone === n ? "var(--accent)" : "var(--surface)", color: icone === n ? "var(--on-accent)" : "var(--muted)" }} onClick={() => setIcone(n)}>
                <I size={17} strokeWidth={1.8} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-fantasma" onClick={fechar}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-acao" disabled={pendente}>
          {inicial ? (pendente ? "Guardando…" : "Guardar") : pendente ? "Plantando…" : "Plantar"}
        </button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------- notas fixadas

/** Notas fixadas no Hoje e o campo rápido, que grava em Notas. Só a dona vê. */
export function NotasFixadas({ notas }: { notas: { id: string; texto: string; area: string | null }[] }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [pendente, comecar] = useTransition();
  return (
    <section className="pl-card pl-s4 pl-l3 pl-u4 pl-o3 pl-col pl-entra" style={{ ["--i" as string]: 10 }} aria-labelledby="pl-notas">
      <div className="pl-card-h">
        <h2 id="pl-notas">Notas fixadas</h2>
        <div className="pl-r">
          <Link href="/notas" className="pl-link">
            Abrir notas
          </Link>
        </div>
      </div>
      {notas.length === 0 && <p className="pl-vazio">Fixe uma nota para ela ficar aqui.</p>}
      {notas.map((n) => (
        <Link key={n.id} href={`/notas?n=${n.id}`} className="pl-nf">
          <span className="pl-nf-p" aria-hidden>
            <Pin size={16} strokeWidth={1.8} />
          </span>
          <span>{n.texto}</span>
        </Link>
      ))}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!texto.trim() || pendente) return;
          comecar(async () => {
            const r = await criarNota(texto.trim()).catch(() => ({ ok: false, mensagem: "Sem conexão. O texto continua aqui." }));
            toast(r.mensagem, { erro: !r.ok });
            if (r.ok) {
              setTexto("");
              router.refresh();
            }
          });
        }}
      >
        <input className="campo" aria-label="Anotar algo rápido" placeholder="Anotar algo rápido" maxLength={4000} value={texto} onChange={(e) => setTexto(e.target.value)} />
        <button type="submit" className="btn btn-linha" disabled={pendente || !texto.trim()} aria-label="Guardar a nota">
          <Plus size={18} strokeWidth={1.8} />
        </button>
      </form>
    </section>
  );
}
