"use client";

import { ArrowLeft, Check, GripVertical, MoreHorizontal, Pause, Pencil, Play, Plus, SkipForward, Sun, MoonStar, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";

import { dadosRotinas, marcarPasso, salvarRotina } from "@/acoes/rotinas";
import { useAbaVisivel, useMenosMovimento } from "@/components/planner/ganchos";
import { usePlanner } from "@/components/planner/interface";
import { Paisagem } from "@/components/planner/paisagem";

type Toast = (t: string, op?: { erro?: boolean; acao?: { rotulo: string; fazer: () => void } }) => void;
export type Rotina = {
  id: string;
  tipo: "manha" | "noite";
  nome: string;
  inicio: string;
  fim: string;
  dias: string;
  passos: { id: string; titulo: string; minutos: number | null }[];
  feitos: string[];
  pulados: string[];
  total: number;
  fechadaEm: string | null;
  constancia: (number | null)[];
  feitosEm14: number;
  diasEm14: number;
  recomeca: boolean;
};

const TOM = { manha: "mel", noite: "lavanda" } as const;
const NOMES_DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const fimTexto = (f: string) => (f === "23:59" ? "meia-noite" : f.endsWith(":00") ? `${Number(f.slice(0, 2))}h` : f);
export const diasTexto = (d: string) => (d.length === 7 ? "todos os dias" : d === "12345" ? "dias de semana" : d === "06" ? "fim de semana" : d.split("").map((x) => NOMES_DIAS[Number(x)].slice(0, 3)).join(", "));

function IconeRotina({ tipo, size = 18 }: { tipo: "manha" | "noite"; size?: number }) {
  return tipo === "manha" ? <Sun size={size} strokeWidth={1.8} /> : <MoonStar size={size} strokeWidth={1.8} />;
}

/** Constância calma: 14 pontos (cheio, meio, vazio); dias fora da rotina não aparecem. */
export function Constancia({ r }: { r: Pick<Rotina, "constancia" | "feitosEm14" | "diasEm14" | "recomeca" | "tipo"> }) {
  return (
    <div className="pl-rcons" aria-label={`${r.feitosEm14} de ${r.diasEm14} dias com a rotina feita`}>
      <span className="pl-rdots" aria-hidden>
        {r.constancia.map((v, i) => (v === null ? null : <i key={i} className={`d${v}`} style={{ ["--tom" as string]: `var(--${TOM[r.tipo]}-forte)` }} />))}
      </span>
      <span className="pl-rcons-t">{r.recomeca ? "Recomeça hoje." : `${r.feitosEm14} de ${r.diasEm14} dias`}</span>
    </div>
  );
}

// ------------------------------------------------------------ Hoje

/** Cartão da rotina da janela atual (s12, embaixo dos indicadores). */
export function CartaoRotina({ r }: { r: Rotina }) {
  const { toast, abrir } = usePlanner();
  const router = useRouter();
  const [feitos, setFeitos] = useState(r.feitos);
  const [pulados, setPulados] = useState(r.pulados);
  const [menu, setMenu] = useState<string | null>(null);
  const [desfazer, setDesfazer] = useState<string | null>(null);
  const [, comecar] = useTransition();
  useEffect(() => setFeitos(r.feitos), [r.feitos]);
  useEffect(() => setPulados(r.pulados), [r.pulados]);
  useEffect(() => {
    if (!desfazer) return;
    const t = window.setTimeout(() => setDesfazer(null), 5000);
    return () => clearTimeout(t);
  }, [desfazer]);

  const validos = r.passos.filter((p) => !pulados.includes(p.id));
  const nFeitos = validos.filter((p) => feitos.includes(p.id)).length;
  const fechada = validos.length > 0 && nFeitos === validos.length;
  const minT = validos.reduce((a, p) => a + (p.minutos ?? 0), 0);
  const minF = validos.filter((p) => feitos.includes(p.id)).reduce((a, p) => a + (p.minutos ?? 0), 0);

  function acao(passoId: string, a: "feito" | "desfeito" | "pular" | "voltar") {
    if (a === "feito") setFeitos((f) => [...f, passoId]), setPulados((p) => p.filter((x) => x !== passoId));
    if (a === "desfeito") setFeitos((f) => f.filter((x) => x !== passoId));
    if (a === "pular") setPulados((p) => [...p, passoId]), setFeitos((f) => f.filter((x) => x !== passoId));
    if (a === "voltar") setPulados((p) => p.filter((x) => x !== passoId));
    setMenu(null);
    comecar(async () => {
      const res = await marcarPasso(r.id, passoId, a);
      if (!res.ok) toast(res.mensagem, { erro: true });
      else if (res.fechada && a === "feito") setDesfazer(passoId);
      else if (a === "pular") toast(res.mensagem);
      router.refresh();
    });
  }

  const tom = TOM[r.tipo];
  if (fechada)
    return (
      <section className={`pl-card pl-s12 pl-rotina pl-rt-${tom} feita`} aria-label={`Rotina da ${r.nome.toLowerCase()} feita`}>
        <div className="pl-rot-linha">
          <span className="pl-rt-i" aria-hidden>
            <IconeRotina tipo={r.tipo} />
          </span>
          <div>
            <b>{r.nome} feita</b> <span className="pl-muted">· {r.fechadaEm ?? "agora"}</span>
          </div>
          <Constancia r={r} />
          {desfazer && (
            <button type="button" className="btn btn-linha btn-sm" style={{ marginLeft: "auto" }} onClick={() => acao(desfazer, "desfeito")}>
              Desfazer
            </button>
          )}
        </div>
      </section>
    );
  return (
    <section className={`pl-card pl-s12 pl-rotina pl-rt-${tom} pl-entra`} style={{ ["--i" as string]: 5 }} aria-labelledby={`rot-${r.id}`}>
      <div className="pl-card-h">
        <span className="pl-rt-i" aria-hidden>
          <IconeRotina tipo={r.tipo} />
        </span>
        <div>
          <h2 id={`rot-${r.id}`}>Rotina da {r.nome.toLowerCase()}</h2>
          <div className="pl-muted pl-troca" key={nFeitos} style={{ fontSize: 13 }}>
            {nFeitos} de {validos.length}
            {minT ? ` · ${minF} min de ${minT}` : ""} · até {fimTexto(r.fim)}
          </div>
        </div>
        <div className="pl-r">
          <Constancia r={r} />
          <button type="button" className="pl-icob2" aria-label={`Editar rotina da ${r.nome.toLowerCase()}`} onClick={() => abrir("rotinaEditar", { tipo: r.tipo })}>
            <Pencil size={15} strokeWidth={1.8} />
          </button>
          <button type="button" className="btn btn-acao" onClick={() => abrir("rotina", { tipo: r.tipo })}>
            <Play size={15} strokeWidth={2} />
            Começar
          </button>
        </div>
      </div>
      <div className="pl-rps">
        {r.passos.map((p, i) => {
          const f = feitos.includes(p.id);
          const pu = pulados.includes(p.id);
          return (
            <div key={p.id} className="pl-rp-w" style={{ ["--i" as string]: i }}>
              <button type="button" className={`pl-rp ${f ? "on" : ""} ${pu ? "pulado" : ""}`} aria-pressed={f} onClick={() => acao(p.id, pu ? "voltar" : f ? "desfeito" : "feito")}>
                <span className={`pl-ck ${f ? "on" : ""}`} aria-hidden>
                  {f && (
                    <svg viewBox="0 0 24 24" fill="none" stroke="#fff">
                      <path className="pl-ck-traco" d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className="pl-rp-t">
                  {p.titulo}
                  {pu && <small>hoje não</small>}
                </span>
                {p.minutos ? <span className="pl-rp-m pl-mono">{p.minutos} min</span> : null}
              </button>
              <button type="button" className="pl-rp-menu" aria-label={`Mais opções: ${p.titulo}`} aria-expanded={menu === p.id} onClick={() => setMenu(menu === p.id ? null : p.id)}>
                <MoreHorizontal size={15} strokeWidth={1.8} />
              </button>
              {menu === p.id && (
                <div className="pl-rp-pop" role="menu">
                  <button type="button" role="menuitem" onClick={() => acao(p.id, pu ? "voltar" : "pular")}>
                    {pu ? "Voltar a contar hoje" : "Pular hoje"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ------------------------------------------------------------ modo rotina

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Um passo por vez, com a paisagem no topo (movimento 31). Celular: tela toda. A tela não apaga com o timer ligado. */
export function ModoRotina({ fechar, toast, tipo }: { fechar: () => void; toast: Toast; tipo: "manha" | "noite" }) {
  const router = useRouter();
  const uid = useId().replace(/:/g, "");
  const parado = useMenosMovimento();
  const visivel = useAbaVisivel();
  const [r, setR] = useState<Rotina | null>(null);
  const [feitos, setFeitos] = useState<string[]>([]);
  const [pulados, setPulados] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [rodando, setRodando] = useState(false);
  const [passou, setPassou] = useState(0);
  const trava = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    dadosRotinas()
      .then((d) => {
        const x = d.rotinas.find((y) => y.tipo === tipo) ?? null;
        setR(x);
        if (x) {
          setFeitos(x.feitos);
          setPulados(x.pulados);
          const prox = x.passos.findIndex((p) => !x.feitos.includes(p.id) && !x.pulados.includes(p.id));
          setI(prox < 0 ? 0 : prox);
        }
      })
      .catch(() => toast("Não consegui abrir a rotina.", { erro: true }));
  }, [tipo, toast]);

  const passo = r?.passos[i];
  const total = (passo?.minutos ?? 0) * 60;

  // timer
  useEffect(() => {
    if (!rodando || !visivel) return;
    const t = window.setInterval(() => setPassou((p) => p + 1), 1000);
    return () => clearInterval(t);
  }, [rodando, visivel]);
  useEffect(() => {
    if (rodando && total && passou >= total) {
      setRodando(false);
      toast(`${passo?.titulo}: tempo completo.`);
    }
  }, [passou, total, rodando, passo, toast]);
  // Wake Lock enquanto o timer anda (quando o navegador tem)
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    if (!rodando || !nav.wakeLock) return;
    let ativo = true;
    nav.wakeLock
      .request("screen")
      .then((l) => {
        if (ativo) trava.current = l;
        else void l.release();
      })
      .catch(() => null);
    return () => {
      ativo = false;
      void trava.current?.release().catch(() => null);
      trava.current = null;
    };
  }, [rodando]);

  function irPara(n: number) {
    if (!r) return;
    setDir(n > i ? 1 : -1);
    setRodando(false);
    setPassou(0);
    setI(Math.max(0, Math.min(r.passos.length - 1, n)));
  }
  function proximoDepois(lista: string[], pul: string[], de: number) {
    if (!r) return -1;
    for (let k = de + 1; k < r.passos.length; k++) if (!lista.includes(r.passos[k].id) && !pul.includes(r.passos[k].id)) return k;
    return r.passos.findIndex((p) => !lista.includes(p.id) && !pul.includes(p.id));
  }
  async function marcar(a: "feito" | "pular") {
    if (!r || !passo) return;
    const nf = a === "feito" ? [...new Set([...feitos, passo.id])] : feitos.filter((x) => x !== passo.id);
    const np = a === "pular" ? [...new Set([...pulados, passo.id])] : pulados.filter((x) => x !== passo.id);
    setFeitos(nf);
    setPulados(np);
    const res = await marcarPasso(r.id, passo.id, a);
    if (!res.ok) return toast(res.mensagem, { erro: true });
    router.refresh();
    const prox = proximoDepois(nf, np, i);
    if (res.fechada || prox < 0) {
      toast(`${r.nome} feita. Bom ${r.tipo === "manha" ? "dia" : "descanso"}.`);
      fechar();
      return;
    }
    irPara(prox);
  }

  const L = 302;
  const fase = tipo === "manha" ? "amanhecer" : "noite";
  const validos = r ? r.passos.filter((p) => !pulados.includes(p.id)) : [];
  const nFeitos = validos.filter((p) => feitos.includes(p.id)).length;
  return (
    <div className={`pl-pal pl-pal-rot pl-rt-${TOM[tipo]}`} role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`}>
      <div className="pl-rot-land">
        <Paisagem fase={fase} hora={tipo === "manha" ? 7.2 : 21.6} uid={`${uid}-p`} parado={parado} rotina={{ tipo, feitos: nFeitos, total: validos.length }} />
        <button type="button" className="pl-icob2" onClick={fechar} aria-label="Fechar">
          <X size={16} strokeWidth={1.8} />
        </button>
        <div className="pl-rot-tag">
          <IconeRotina tipo={tipo} size={14} />
          Rotina da {tipo === "manha" ? "manhã" : "noite"}
        </div>
      </div>
      {!r || !passo ? (
        <p className="pl-vazio" style={{ padding: 24 }}>
          {r && !r.passos.length ? "Esta rotina ainda não tem passos. Use Editar." : "Abrindo a rotina…"}
        </p>
      ) : (
        <div className="pl-rot-b">
          <div className="pl-rot-dots" aria-hidden>
            {r.passos.map((p, k) => (
              <i key={p.id} className={`${feitos.includes(p.id) ? "on" : ""} ${pulados.includes(p.id) ? "pu" : ""} ${k === i ? "at" : ""}`} />
            ))}
          </div>
          <div key={passo.id} className={dir > 0 ? "pl-rot-vem-dir" : "pl-rot-vem-esq"}>
            <div className="pl-label" style={{ marginTop: 14 }}>
              Passo {i + 1} de {r.passos.length}
              {feitos.includes(passo.id) ? " · feito" : pulados.includes(passo.id) ? " · hoje não" : ""}
            </div>
            <div id={`${uid}-t`} className="pl-serif pl-rot-t">
              {passo.titulo}
            </div>
            {passo.minutos ? (
              <div className="pl-rot-timer">
                <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden>
                  <circle cx="60" cy="60" r="48" stroke="var(--line)" strokeWidth="8" fill="none" />
                  <circle className="pl-anel-foco" cx="60" cy="60" r="48" stroke={`var(--${TOM[tipo]}-forte)`} strokeWidth="8" fill="none" strokeLinecap="round" transform="rotate(-90 60 60)" pathLength={L} strokeDasharray={L} strokeDashoffset={L * (1 - Math.min(1, passou / total))} />
                </svg>
                <div>
                  <div className="pl-mono" style={{ fontSize: 30, fontWeight: 600 }} aria-live="off">
                    {mmss(Math.max(0, total - passou))}
                  </div>
                  <div className="pl-muted" style={{ fontSize: 13 }}>
                    de {passo.minutos} min
                  </div>
                  <button type="button" className="btn btn-linha btn-sm" style={{ marginTop: 10 }} onClick={() => setRodando((x) => !x)}>
                    {rodando ? <Pause size={14} strokeWidth={2} /> : <Play size={14} strokeWidth={2} />}
                    {rodando ? "Pausar" : passou ? "Continuar" : `Começar ${passo.minutos} min`}
                  </button>
                </div>
              </div>
            ) : (
              <p className="pl-muted" style={{ marginTop: 8 }}>
                Sem tempo marcado. Faça no seu ritmo.
              </p>
            )}
            <div className="pl-muted" style={{ fontSize: 13, marginTop: 16 }}>
              {r.passos[i + 1] ? `Depois: ${r.passos[i + 1].titulo}${r.passos[i + 1].minutos ? ` · ${r.passos[i + 1].minutos} min` : ""}` : "É o último passo."}
            </div>
          </div>
        </div>
      )}
      <div className="pl-pm-f" style={{ justifyContent: "space-between" }}>
        <button type="button" className="btn btn-linha" onClick={() => irPara(i - 1)} disabled={!r || i === 0}>
          <ArrowLeft size={16} strokeWidth={2} />
          Voltar
        </button>
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" className="btn btn-linha" onClick={() => marcar("pular")} disabled={!passo}>
            <SkipForward size={16} strokeWidth={1.8} />
            Pular hoje
          </button>
          <button type="button" className="btn btn-acao pl-rt-btn" onClick={() => marcar("feito")} disabled={!passo} autoFocus>
            <Check size={16} strokeWidth={2} />
            Feito
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ editar

type PassoEd = { k: number; id: string | null; titulo: string; minutos: string };

export function EditarRotina({ fechar, toast, tipo: tipoInicial }: { fechar: () => void; toast: Toast; tipo: "manha" | "noite" }) {
  const router = useRouter();
  const uid = useId().replace(/:/g, "");
  const [todas, setTodas] = useState<Rotina[] | null>(null);
  const [tipo, setTipo] = useState(tipoInicial);
  const [nome, setNome] = useState("");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [dias, setDias] = useState("0123456");
  const [passos, setPassos] = useState<PassoEd[]>([]);
  const [arrastando, setArrastando] = useState<number | null>(null);
  const [pendente, comecar] = useTransition();
  const chave = useRef(1);

  useEffect(() => {
    dadosRotinas()
      .then((d) => setTodas(d.rotinas))
      .catch(() => toast("Não consegui abrir a rotina.", { erro: true }));
  }, [toast]);
  const atual = useMemo(() => todas?.find((x) => x.tipo === tipo) ?? null, [todas, tipo]);
  useEffect(() => {
    if (!atual) return;
    setNome(atual.nome);
    setInicio(atual.inicio);
    setFim(atual.fim === "23:59" ? "00:00" : atual.fim);
    setDias(atual.dias);
    setPassos(atual.passos.length ? atual.passos.map((p) => ({ k: chave.current++, id: p.id, titulo: p.titulo, minutos: p.minutos ? String(p.minutos) : "" })) : [{ k: chave.current++, id: null, titulo: "", minutos: "" }]);
  }, [atual]);

  const mover = (de: number, para: number) =>
    setPassos((l) => {
      if (para < 0 || para >= l.length) return l;
      const n = [...l];
      const [x] = n.splice(de, 1);
      n.splice(para, 0, x);
      return n;
    });
  function salvar() {
    comecar(async () => {
      const r = await salvarRotina(tipo, {
        nome,
        inicio,
        fim: fim === "00:00" ? "23:59" : fim,
        dias,
        passos: passos.filter((p) => p.titulo.trim()).map((p) => ({ id: p.id, titulo: p.titulo, minutos: p.minutos ? Number(p.minutos) : null })),
      });
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok) {
        fechar();
        router.refresh();
      }
    });
  }
  const alternarDia = (d: number) => setDias((s) => (s.includes(String(d)) ? s.replace(String(d), "") : [...s, String(d)].sort().join("")));

  return (
    <div className="pl-pal pl-pal-meta" role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`}>
      <div className="pl-pm-h">
        <div>
          <div id={`${uid}-t`} className="pl-serif" style={{ fontSize: 30, lineHeight: 1.1 }}>
            Editar rotina
          </div>
          <div className="pl-muted" style={{ fontSize: 13.5, marginTop: 4 }}>
            Poucos passos funcionam melhor. O tempo de cada um é opcional.
          </div>
        </div>
        <button type="button" className="pl-icob2" onClick={fechar} aria-label="Fechar">
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>
      {!atual ? (
        <p className="pl-vazio" style={{ padding: 24 }}>
          Abrindo a rotina…
        </p>
      ) : (
        <div className="pl-pm-b">
          <div className="pl-pm-row">
            <label className="pl-fld">
              <span className="pl-label">Nome</span>
              <input className="pl-inp" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} />
            </label>
            <div className="pl-fld">
              <span className="pl-label">Quando</span>
              <div className="pl-seg" role="radiogroup" aria-label="Qual rotina">
                {(["manha", "noite"] as const).map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}>
                    <IconeRotina tipo={t} size={15} />
                    {t === "manha" ? "Manhã" : "Noite"}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="pl-pm-row" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <label className="pl-fld">
              <span className="pl-label">Começa às</span>
              <input type="time" className="pl-inp pl-mono" value={inicio} onChange={(e) => setInicio(e.target.value)} />
            </label>
            <label className="pl-fld">
              <span className="pl-label">Termina até</span>
              <input type="time" className="pl-inp pl-mono" value={fim} onChange={(e) => setFim(e.target.value)} />
            </label>
          </div>
          <div className="pl-fld">
            <span className="pl-label">Dias</span>
            <div className="pl-dias">
              {["D", "S", "T", "Q", "Q", "S", "S"].map((d, k) => (
                <button key={k} type="button" aria-pressed={dias.includes(String(k))} aria-label={NOMES_DIAS[k]} onClick={() => alternarDia(k)}>
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div className="pl-fld">
            <span className="pl-label">Passos</span>
            <ol className="pl-pm-etapas" style={{ marginTop: 0 }} aria-label="Passos (arraste ou use Alt + setas para mudar a ordem)">
              {passos.map((p, k) => (
                <li
                  key={p.k}
                  className={`pl-etp-e ${arrastando === k ? "pega" : ""}`}
                  style={{ ["--i" as string]: k }}
                  draggable
                  onDragStart={(ev) => {
                    setArrastando(k);
                    ev.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(ev) => {
                    ev.preventDefault();
                    if (arrastando !== null && arrastando !== k) {
                      mover(arrastando, k);
                      setArrastando(k);
                    }
                  }}
                  onDragEnd={() => setArrastando(null)}
                >
                  <GripVertical size={16} strokeWidth={1.8} className="pl-faint" aria-hidden />
                  <input
                    value={p.titulo}
                    onChange={(e) => setPassos((l) => l.map((x) => (x.k === p.k ? { ...x, titulo: e.target.value } : x)))}
                    onKeyDown={(e) => {
                      if (e.altKey && e.key === "ArrowUp") (e.preventDefault(), mover(k, k - 1));
                      else if (e.altKey && e.key === "ArrowDown") (e.preventDefault(), mover(k, k + 1));
                    }}
                    placeholder={k === 0 ? "Copo de água" : "Próximo passo"}
                    aria-label={`Passo ${k + 1}`}
                    maxLength={80}
                  />
                  <span className="pl-min">
                    <input value={p.minutos} onChange={(e) => setPassos((l) => l.map((x) => (x.k === p.k ? { ...x, minutos: e.target.value.replace(/\D/g, "").slice(0, 3) } : x)))} placeholder="—" inputMode="numeric" aria-label={`Minutos do passo ${k + 1} (opcional)`} />
                    min
                  </span>
                  <button type="button" className="pl-x" aria-label={`Remover passo ${k + 1}`} onClick={() => setPassos((l) => l.filter((x) => x.k !== p.k))}>
                    <X size={14} strokeWidth={1.8} />
                  </button>
                </li>
              ))}
            </ol>
            {passos.length < 10 && (
              <button type="button" className="pl-etp-e add" onClick={() => setPassos((l) => [...l, { k: chave.current++, id: null, titulo: "", minutos: "" }])}>
                <Plus size={16} strokeWidth={2} />
                Adicionar passo
              </button>
            )}
          </div>
        </div>
      )}
      <div className="pl-pm-f">
        <button type="button" className="btn btn-linha" onClick={fechar}>
          Cancelar
        </button>
        <button type="button" className="btn btn-acao" onClick={salvar} disabled={pendente || !atual || !nome.trim()}>
          Salvar
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ Planos

export function CartaoRotinaPlanos({ r }: { r: Rotina }) {
  const { abrir } = usePlanner();
  return (
    <article className={`pl-rot-pl pl-rt-${TOM[r.tipo]}`}>
      <div className="pl-meta-h">
        <span className="pl-rt-i" aria-hidden>
          <IconeRotina tipo={r.tipo} />
        </span>
        <div style={{ flex: 1 }}>
          <h3 className="pl-serif">{r.nome}</h3>
          <div className="pl-m pl-muted" style={{ fontSize: 12.5 }}>
            {r.inicio}–{r.fim === "23:59" ? "00:00" : r.fim} · {diasTexto(r.dias)}
          </div>
        </div>
        <button type="button" className="btn btn-linha btn-sm" onClick={() => abrir("rotinaEditar", { tipo: r.tipo })}>
          <Pencil size={14} strokeWidth={1.8} />
          {r.passos.length ? "Editar" : "Montar"}
        </button>
      </div>
      {r.passos.length ? (
        <ol className="pl-rot-l">
          {r.passos.map((p, i) => (
            <li key={p.id}>
              <span className="pl-mono pl-muted">{i + 1}</span>
              <span>{p.titulo}</span>
              {p.minutos ? (
                <span className="pl-mono pl-muted" style={{ marginLeft: "auto", fontSize: 12 }}>
                  {p.minutos} min
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="pl-vazio" style={{ margin: "12px 0" }}>
          Ainda sem passos. Ela só aparece no Hoje depois de montada.
        </p>
      )}
      {r.passos.length > 0 && <Constancia r={r} />}
    </article>
  );
}
