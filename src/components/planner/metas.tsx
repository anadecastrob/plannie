"use client";

import { ArrowRight, BookOpen, Briefcase, Calendar, CalendarDays, Camera, Check, Flag, Footprints, GripVertical, Heart, Pencil, PiggyBank, Plane, Plus, Sprout, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";

import { atualizarNumero, dadosMeta, guardarMeta, marcarEtapa, marcarSessao, salvarMeta } from "@/acoes/metas";
import { usePlanner } from "@/components/planner/interface";
import { corArea, IDS_AREA, nomeArea } from "@/lib/central-tipos";
import { andamentoEtapas, DIAS_CURTOS, ORDEM_DIAS, sugerirDias, textoDias } from "@/lib/etapas-semana";
import { ICONES_META, type IconeMeta, TONS, type Tom } from "@/lib/planner-tipos";

export const ICONE_META: Record<string, typeof Flag> = {
  footprints: Footprints,
  book: BookOpen,
  "piggy-bank": PiggyBank,
  calendar: CalendarDays,
  plane: Plane,
  sprout: Sprout,
  heart: Heart,
  camera: Camera,
  flag: Flag,
  briefcase: Briefcase,
};
const NOME_ICONE: Record<IconeMeta, string> = { footprints: "passos", book: "livro", "piggy-bank": "cofrinho", calendar: "calendário", plane: "avião", sprout: "planta", heart: "coração", camera: "câmera", flag: "bandeira", briefcase: "trabalho" };
const AREAS = IDS_AREA;

type Toast = (t: string, op?: { erro?: boolean }) => void;
/** Etapa no formulário: dias vazio = uma vez; "sugerido" = dias tirados do texto, para a dona conferir. */
type EtapaForm = { k: number; texto: string; dias: number[]; sugerido?: boolean; mexeu?: boolean };
const NOME_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Nova meta / editar meta (movimento 24). Esc, X, Cancelar e clique fora fecham sem salvar. */
export function NovaMeta({ fechar, toast, id }: { fechar: () => void; toast: Toast; id?: string }) {
  const router = useRouter();
  const uid = useId().replace(/:/g, "");
  const [pendente, comecar] = useTransition();
  const [carregando, setCarregando] = useState(!!id);
  const [nome, setNome] = useState("");
  const [porque, setPorque] = useState("");
  const [icone, setIcone] = useState<IconeMeta>("flag");
  const [verIcones, setVerIcones] = useState(false);
  const [area, setArea] = useState<(typeof AREAS)[number]>("Pessoal");
  const [prazo, setPrazo] = useState("");
  const [medida, setMedida] = useState<"etapas" | "numero">("etapas");
  const [etapas, setEtapas] = useState<EtapaForm[]>([{ k: 0, texto: "", dias: [] }]);
  const [atual, setAtual] = useState("");
  const [alvo, setAlvo] = useState("");
  const [unidade, setUnidade] = useState("");
  const [tom, setTom] = useState<Tom>("ceu");
  const [levar, setLevar] = useState(true);
  const [arrastando, setArrastando] = useState<number | null>(null);
  const chave = useRef(1);
  const primeiro = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!id) return;
    dadosMeta(id).then((m) => {
      if (m) {
        setNome(m.nome);
        setPorque(m.porque ?? "");
        setIcone((ICONES_META as readonly string[]).includes(m.icone) ? (m.icone as IconeMeta) : "flag");
        setArea((AREAS as readonly string[]).includes(m.area) ? (m.area as (typeof AREAS)[number]) : "Pessoal");
        setPrazo(m.prazo ?? "");
        setMedida(m.medida === "numero" ? "numero" : "etapas");
        setEtapas(
          m.etapas.length
            ? m.etapas.map((e) => {
                // etapa antiga que fala em semana ("3 vezes por semana"): já vem marcada como da semana para conferir
                const sug = !e.dias.length && !e.feita ? sugerirDias(e.texto) : null;
                return { k: chave.current++, texto: e.texto, dias: e.dias.length ? e.dias : (sug ?? []), sugerido: !!sug };
              })
            : [{ k: chave.current++, texto: "", dias: [] }],
        );
        setAtual(m.atual ? String(m.atual) : "");
        setAlvo(m.alvo ? String(m.alvo) : "");
        setUnidade(m.unidade ?? "");
        setTom((TONS as readonly string[]).includes(m.tom) ? (m.tom as Tom) : "ceu");
        setLevar(m.levarAoHoje);
      }
      setCarregando(false);
    });
  }, [id]);

  const mover = (de: number, para: number) =>
    setEtapas((l) => {
      if (para < 0 || para >= l.length) return l;
      const n = [...l];
      const [x] = n.splice(de, 1);
      n.splice(para, 0, x);
      return n;
    });

  const mudar = (k: number, f: (e: EtapaForm) => Partial<EtapaForm>) => setEtapas((l) => l.map((x) => (x.k === k ? { ...x, ...f(x) } : x)));
  const novaEtapa = (): EtapaForm => ({ k: chave.current++, texto: "", dias: [] });

  function salvar() {
    const num = (s: string) => Number(s.replace(/\./g, "").replace(",", ".")) || 0;
    comecar(async () => {
      const r = await salvarMeta(
        {
          nome,
          porque: porque || null,
          icone,
          area,
          prazo: prazo || null,
          medida,
          etapas: etapas.filter((e) => e.texto.trim()).map((e) => ({ texto: e.texto.trim(), dias: e.dias })),
          atual: num(atual),
          alvo: medida === "numero" ? num(alvo) || null : null,
          unidade: unidade || null,
          tom,
          levarAoHoje: levar,
        },
        id,
      );
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok) {
        fechar();
        router.refresh();
      }
    });
  }

  const Ic = ICONE_META[icone] ?? Flag;
  return (
    <div className="pl-pal pl-pal-meta" role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`}>
      <div className="pl-pm-h">
        <div>
          <div id={`${uid}-t`} className="pl-serif" style={{ fontSize: 30, lineHeight: 1.1 }}>
            {id ? "Editar meta" : "Nova meta"}
          </div>
          <div className="pl-muted" style={{ fontSize: 13.5, marginTop: 4 }}>
            Escreva o porquê. É ele que você relê quando der preguiça.
          </div>
        </div>
        <button type="button" className="pl-icob2" onClick={fechar} aria-label="Fechar">
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>
      {carregando ? (
        <p className="pl-vazio" style={{ padding: 24 }}>
          Abrindo a meta…
        </p>
      ) : (
        <div className="pl-pm-b">
          <div className="pl-fld">
            <span className="pl-label">Meta</span>
            <div className="pl-pm-meta">
              <button type="button" className="pl-pm-ic" style={{ background: `var(--${tom}-forte)` }} aria-label={`Ícone: ${NOME_ICONE[icone]}. Trocar (abre ${ICONES_META.length} opções)`} aria-expanded={verIcones} onClick={() => setVerIcones((v) => !v)}>
                <Ic size={19} strokeWidth={1.8} />
              </button>
              <input ref={primeiro} className="pl-inp" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Correr 10 km" maxLength={80} autoFocus aria-label="Nome da meta" />
            </div>
            {verIcones && (
              <div className="pl-icones" role="radiogroup" aria-label="Ícone da meta">
                {ICONES_META.map((n) => {
                  const I = ICONE_META[n];
                  return (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={icone === n}
                      aria-label={NOME_ICONE[n]}
                      onClick={() => {
                        setIcone(n);
                        setVerIcones(false);
                      }}
                    >
                      <I size={18} strokeWidth={1.8} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <label className="pl-fld">
            <span className="pl-label">Por que importa</span>
            <input className="pl-inp" value={porque} onChange={(e) => setPorque(e.target.value)} placeholder="Ter fôlego sobrando no fim do dia" maxLength={200} />
          </label>
          <div className="pl-pm-row">
            <div className="pl-fld">
              <span className="pl-label">Área</span>
              <div className="pl-seg" role="radiogroup" aria-label="Área">
                {AREAS.map((a) => (
                  <button key={a} type="button" role="radio" aria-checked={area === a} onClick={() => setArea(a)}>
                    <i className="pl-dot" style={{ background: corArea(a) }} />
                    {nomeArea(a)}
                  </button>
                ))}
              </div>
            </div>
            <label className="pl-fld">
              <span className="pl-label">Até quando</span>
              <span className="pl-inp" style={{ gap: 8 }}>
                <Calendar size={16} strokeWidth={1.8} className="pl-muted" aria-hidden />
                <input type="month" value={prazo} onChange={(e) => setPrazo(e.target.value)} aria-label="Mês e ano" style={{ background: "transparent", outline: "none", flex: 1, minWidth: 0, color: "var(--ink)" }} />
              </span>
            </label>
          </div>
          <div className="pl-fld">
            <span className="pl-label">Cor</span>
            <div className="pl-tons" role="radiogroup" aria-label="Cor da meta">
              {TONS.map((t) => (
                <button key={t} type="button" role="radio" aria-checked={tom === t} aria-label={t} style={{ background: `var(--${t}-bar)` }} onClick={() => setTom(t)} />
              ))}
            </div>
          </div>
          <div className="pl-fld">
            <span className="pl-label">Como você vai medir</span>
            <div className="pl-seg" role="radiogroup" aria-label="Como medir">
              <button type="button" role="radio" aria-checked={medida === "etapas"} onClick={() => setMedida("etapas")}>
                Em etapas
              </button>
              <button type="button" role="radio" aria-checked={medida === "numero"} onClick={() => setMedida("numero")}>
                Por um número
              </button>
            </div>
          </div>
          {medida === "etapas" ? (
            <>
              <ol className="pl-pm-etapas" aria-label="Etapas (arraste ou use Alt + setas para mudar a ordem)">
                {etapas.map((e, i) => (
                  <li
                    key={e.k}
                    className={`pl-etp-e ${arrastando === i ? "pega" : ""}`}
                    style={{ ["--i" as string]: i }}
                    draggable
                    onDragStart={(ev) => {
                      setArrastando(i);
                      ev.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(ev) => {
                      ev.preventDefault();
                      if (arrastando !== null && arrastando !== i) {
                        mover(arrastando, i);
                        setArrastando(i);
                      }
                    }}
                    onDragEnd={() => setArrastando(null)}
                  >
                    <GripVertical size={16} strokeWidth={1.8} className="pl-faint" aria-hidden />
                    <span className="pl-mono pl-muted" style={{ fontSize: 12 }}>
                      {i + 1}
                    </span>
                    <input
                      value={e.texto}
                      onChange={(ev) => mudar(e.k, () => ({ texto: ev.target.value }))}
                      onBlur={() => {
                        // escreveu "por semana" numa etapa nova: sugere os dias (dá para trocar)
                        if (!e.mexeu && !e.dias.length) {
                          const sug = sugerirDias(e.texto);
                          if (sug) mudar(e.k, () => ({ dias: sug, sugerido: true }));
                        }
                      }}
                      onKeyDown={(ev) => {
                        if (ev.altKey && ev.key === "ArrowUp") {
                          ev.preventDefault();
                          mover(i, i - 1);
                        } else if (ev.altKey && ev.key === "ArrowDown") {
                          ev.preventDefault();
                          mover(i, i + 1);
                        } else if (ev.key === "Enter") {
                          ev.preventDefault();
                          if (etapas.length < 20) setEtapas((l) => [...l.slice(0, i + 1), novaEtapa(), ...l.slice(i + 1)]);
                        }
                      }}
                      placeholder={i === 0 ? "Caminhar 30 min, 3 vezes por semana" : "Próxima etapa"}
                      aria-label={`Etapa ${i + 1}`}
                      maxLength={120}
                    />
                    {etapas.length > 1 && (
                      <button type="button" className="pl-x" aria-label={`Tirar a etapa ${i + 1}`} onClick={() => setEtapas((l) => l.filter((x) => x.k !== e.k))}>
                        <X size={14} strokeWidth={1.8} />
                      </button>
                    )}
                    <div className="pl-etp-sem">
                      <div className="pl-etp-tipo" role="radiogroup" aria-label={`Etapa ${i + 1}: quando fazer`}>
                        <button type="button" role="radio" aria-checked={!e.dias.length} onClick={() => mudar(e.k, () => ({ dias: [], sugerido: false, mexeu: true }))}>
                          Uma vez
                        </button>
                        <button type="button" role="radio" aria-checked={!!e.dias.length} onClick={() => mudar(e.k, (x) => ({ dias: x.dias.length ? x.dias : (sugerirDias(`${x.texto} semana`) ?? [1, 3, 5]), sugerido: false, mexeu: true }))}>
                          Por semana
                        </button>
                      </div>
                      {e.dias.length > 0 && (
                        <div className="pl-dias" role="group" aria-label={`Etapa ${i + 1}: dias da semana`}>
                          {ORDEM_DIAS.map((d) => {
                            const on = e.dias.includes(d);
                            return (
                              <button
                                key={d}
                                type="button"
                                aria-pressed={on}
                                aria-label={NOME_DIA[d]}
                                onClick={() => mudar(e.k, (x) => ({ dias: on ? (x.dias.length > 1 ? x.dias.filter((y) => y !== d) : x.dias) : ORDEM_DIAS.filter((y) => y === d || x.dias.includes(y)), sugerido: false, mexeu: true }))}
                              >
                                {DIAS_CURTOS[d]}
                              </button>
                            );
                          })}
                          <span className="pl-dias-n">{e.sugerido ? "sugerido pelo texto, confira" : `${e.dias.length}x por semana`}</span>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              {etapas.length < 20 && (
                <button type="button" className="pl-etp-e add" onClick={() => setEtapas((l) => [...l, novaEtapa()])}>
                  <Plus size={16} strokeWidth={2} />
                  Adicionar etapa
                </button>
              )}
              <div className="pl-row" style={{ marginTop: 14, paddingTop: 14 }}>
                <div style={{ flex: 1 }}>
                  <div className="pl-t">Mandar as etapas para o Hoje</div>
                  <div className="pl-m">Viram tarefas com a cor da área. Etapa de uma vez: quando você marcar, a próxima entra no dia seguinte. Etapa por semana: entra nos dias escolhidos até fechar a semana.</div>
                </div>
                <button type="button" className="pl-swi" role="switch" aria-checked={levar} aria-label="Mandar as etapas para o Hoje" onClick={() => setLevar((v) => !v)} />
              </div>
            </>
          ) : (
            <div className="pl-pm-row" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
              <label className="pl-fld">
                <span className="pl-label">Agora</span>
                <input className="pl-inp pl-mono" inputMode="decimal" value={atual} onChange={(e) => setAtual(e.target.value)} placeholder="0" />
              </label>
              <label className="pl-fld">
                <span className="pl-label">Alvo</span>
                <input className="pl-inp pl-mono" inputMode="decimal" value={alvo} onChange={(e) => setAlvo(e.target.value)} placeholder="24" />
              </label>
              <label className="pl-fld">
                <span className="pl-label">Unidade</span>
                <input className="pl-inp" value={unidade} onChange={(e) => setUnidade(e.target.value)} placeholder="livros, R$, km" maxLength={20} />
              </label>
            </div>
          )}
        </div>
      )}
      <div className="pl-pm-f">
        <button type="button" className="btn btn-linha" onClick={fechar}>
          Cancelar
        </button>
        <button type="button" className="btn btn-acao" onClick={salvar} disabled={pendente || carregando || !nome.trim()}>
          {id ? "Salvar" : "Criar meta"} <ArrowRight size={16} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------- cartões

type Meta = {
  id: string;
  nome: string;
  porque: string | null;
  icone: string;
  area: string;
  prazo: string | null;
  medida: string;
  atual: number;
  alvo: number | null;
  unidade: string | null;
  tom: string;
  pct: number;
  etapas: { id: string; texto: string; feita: boolean; noHoje: boolean; amanha?: boolean; dias: number[]; sessoes: number; esperadas: number; naSemana: number; feitaHoje: boolean }[];
};

const fmt = (n: number, unidade: string | null) => (unidade === "R$" ? `R$ ${n.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}` : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}${unidade ? ` ${unidade}` : ""}`);
export const mesPrazo = (p: string | null) => (p ? new Date(`${p}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }) : null);

/** Ritmo para chegar no alvo até o prazo (por mês). */
function ritmo(m: Meta) {
  if (!m.alvo || !m.prazo || m.atual >= m.alvo) return null;
  const hoje = new Date();
  const fim = new Date(`${m.prazo}-28T12:00:00Z`);
  const meses = Math.max(1, (fim.getUTCFullYear() - hoje.getUTCFullYear()) * 12 + fim.getUTCMonth() - hoje.getUTCMonth());
  return `${fmt(Math.ceil(((m.alvo - m.atual) / meses) * 10) / 10, m.unidade)} por mês`;
}

export function CartaoMeta({ m, i }: { m: Meta; i: number }) {
  const { toast, abrir } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const [num, setNum] = useState(String(m.atual));
  useEffect(() => setNum(String(m.atual)), [m.atual]);
  const rodar = (f: () => Promise<{ ok: boolean; mensagem: string }>) =>
    comecar(async () => {
      const r = await f();
      toast(r.mensagem, { erro: !r.ok });
      router.refresh();
    });
  const Ic = ICONE_META[m.icone] ?? Flag;
  const L = 151;
  const r = ritmo(m);
  return (
    <article className="pl-meta" style={{ ["--i" as string]: i }}>
      <div className="pl-meta-h">
        <span className="pl-hb-i" style={{ background: `var(--${m.tom}-bg)`, color: `var(--${m.tom}-ink)` }} aria-hidden>
          <Ic size={17} strokeWidth={1.8} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="pl-m">
            <span className="pl-dot" style={{ background: corArea(m.area), width: 7, height: 7 }} aria-hidden /> {nomeArea(m.area)}
            {m.prazo ? ` · até ${mesPrazo(m.prazo)}` : ""}
          </div>
          <h3 className="pl-serif">{m.nome}</h3>
        </div>
        <svg width="58" height="58" viewBox="0 0 58 58" role="img" aria-label={`${m.pct}% da meta`}>
          <circle cx="29" cy="29" r="24" stroke="var(--line)" strokeWidth="6" fill="none" />
          <circle className="pl-draw" style={{ ["--len" as string]: L, ["--fim" as string]: Math.round(L * (1 - m.pct / 100)), ["--i" as string]: i }} cx="29" cy="29" r="24" stroke={`var(--${m.tom}-bar)`} strokeWidth="6" fill="none" strokeLinecap="round" transform="rotate(-90 29 29)" pathLength={L} />
          <text x="29" y="33" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="12" fontWeight="600" fill="var(--ink)">
            {m.pct}%
          </text>
        </svg>
      </div>
      {m.porque && <p className="pl-porque">“{m.porque}”</p>}
      {m.medida === "etapas" ? (
        <>
          <div className="pl-etapas">
            {m.etapas.map((e) =>
              e.dias.length ? (
                // etapa da semana: o quadrado é "fiz hoje"; embaixo, os dias e a conta da semana
                <div key={e.id} className={`pl-etp sem ${e.feitaHoje ? "feita" : ""} ${e.noHoje ? "agora" : ""}`}>
                  <button type="button" className="pl-ck" role="checkbox" aria-checked={e.feitaHoje} aria-label={`${e.texto}: ${e.feitaHoje ? "feita hoje" : "a fazer hoje"}`} disabled={pendente} onClick={() => rodar(() => marcarSessao(e.id, !e.feitaHoje))}>
                    {e.feitaHoje && <Check strokeWidth={3} color="#fff" />}
                  </button>
                  <span className="pl-t">
                    {e.texto}
                    <small className={e.naSemana >= e.dias.length ? "ok" : ""}>
                      {textoDias(e.dias)} · {Math.min(e.naSemana, e.dias.length)} de {e.dias.length} nesta semana{e.naSemana > e.dias.length ? ` (+${e.naSemana - e.dias.length})` : ""}
                    </small>
                  </span>
                  {e.noHoje && <span className="pl-chip">no Hoje</span>}
                </div>
              ) : (
                <div key={e.id} className={`pl-etp ${e.feita ? "feita" : ""} ${e.noHoje ? "agora" : ""}`}>
                  <button type="button" className="pl-ck" role="checkbox" aria-checked={e.feita} aria-label={`${e.texto}: ${e.feita ? "feita" : "a fazer"}`} disabled={pendente} onClick={() => rodar(() => marcarEtapa(e.id, !e.feita))}>
                    {e.feita && <Check strokeWidth={3} color="#fff" />}
                  </button>
                  <span className="pl-t">{e.texto}</span>
                  {e.noHoje && <span className="pl-chip">{e.amanha ? "amanhã no Hoje" : "no Hoje"}</span>}
                </div>
              ),
            )}
          </div>
          <div className="pl-muted" style={{ fontSize: 12.5, marginTop: 10 }}>
            {andamentoEtapas(m.etapas)}
            {m.etapas.some((e) => e.dias.length) ? (m.prazo ? ` até ${mesPrazo(m.prazo)}` : " no ano") : ""}
          </div>
        </>
      ) : (
        <>
          <div className="pl-mono" style={{ fontSize: 22, fontWeight: 600, marginTop: 4 }}>
            {fmt(m.atual, m.unidade)} <span className="pl-muted" style={{ fontSize: 14 }}>de {fmt(m.alvo ?? 0, m.unidade)}</span>
          </div>
          <div className="pl-tb" style={{ height: 8, borderRadius: 9, background: "var(--surface)", marginTop: 10, overflow: "hidden" }}>
            <i className="pl-growx" style={{ display: "block", height: "100%", width: `${m.pct}%`, background: `var(--${m.tom}-bar)`, borderRadius: 9, ["--i" as string]: i }} />
          </div>
          <form
            className="pl-add-linha"
            onSubmit={(e) => {
              e.preventDefault();
              // aceita "1.234,5", "1234.5" e "1234"; texto ou negativo não muda nada
              const limpo = num.trim().replace(/\s/g, "");
              const n = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpo) ? Number(limpo.replace(/\./g, "").replace(",", ".")) : Number(limpo.replace(",", "."));
              if (!limpo || !Number.isFinite(n) || n < 0) {
                toast("Escreva só o número, por exemplo 2500 ou 2.500,50.", { erro: true });
                return;
              }
              rodar(() => atualizarNumero(m.id, n));
            }}
          >
            <input className="pl-inp pl-mono" value={num} onChange={(e) => setNum(e.target.value)} inputMode="decimal" aria-label={`Número atual de ${m.nome}`} />
            <button type="submit" className="btn btn-linha btn-sm" disabled={pendente}>
              Atualizar
            </button>
          </form>
          {r && <div className="pl-muted" style={{ fontSize: 12.5, marginTop: 8 }}>Ritmo para chegar: {r}.</div>}
        </>
      )}
      <div className="pl-meta-acoes">
        <button type="button" className="btn btn-fantasma btn-sm" onClick={() => abrir("meta", { id: m.id })}>
          <Pencil size={14} strokeWidth={1.8} /> Editar
        </button>
        <button type="button" className="btn btn-fantasma btn-sm" disabled={pendente} onClick={() => rodar(() => guardarMeta(m.id))}>
          Guardar
        </button>
      </div>
    </article>
  );
}

/** v6: no cartão Metas, cada linha tem anel com o ícone no meio, o andamento e a %. */
export function ListaMetas({ metas }: { metas: Meta[] }) {
  const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const andamento = (m: Meta) => {
    if (m.medida === "etapas") return andamentoEtapas(m.etapas);
    if (m.unidade === "R$") return `${fmt(m.atual, "R$")} de ${fmt(m.alvo ?? 0, "R$")}`;
    return `${num(m.atual)} de ${num(m.alvo ?? 0)}${m.unidade ? ` ${m.unidade}` : ""}`;
  };
  return (
    <>
      {metas.map((m, i) => {
        const Ic = ICONE_META[m.icone] ?? Flag;
        return (
          <div key={m.id} className="pl-row pl-mt-r">
            <span className="pl-mt-a" style={{ color: `var(--${m.tom}-ink)` }} role="img" aria-label={`${m.pct}%`}>
              <svg viewBox="0 0 44 44" aria-hidden>
                <circle cx="22" cy="22" r="19" className="pl-mt-tr" />
                <circle cx="22" cy="22" r="19" className="pl-mt-ar pl-draw" pathLength={100} style={{ stroke: `var(--${m.tom}-bar)`, ["--len" as string]: 100, ["--fim" as string]: 100 - m.pct, ["--i" as string]: i }} strokeDasharray={`${m.pct} 100`} transform="rotate(-90 22 22)" />
              </svg>
              <Ic size={18} strokeWidth={1.8} aria-hidden />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="pl-t">{m.nome}</div>
              <div className="pl-m">{andamento(m)}</div>
            </div>
            <span className="pl-mono" style={{ fontWeight: 600, fontSize: 13 }}>
              {m.pct}%
            </span>
          </div>
        );
      })}
    </>
  );
}

export function BotaoNovaMeta({ icone = false }: { icone?: boolean }) {
  const { abrir } = usePlanner();
  if (icone)
    return (
      <button type="button" className="pl-icm" aria-label="Nova meta" title="Nova meta" onClick={() => abrir("meta")}>
        <Plus size={18} strokeWidth={1.8} />
      </button>
    );
  return (
    <button type="button" className="btn btn-acao" onClick={() => abrir("meta")}>
      <Plus size={16} strokeWidth={2} />
      Nova meta
    </button>
  );
}

export function BotaoRevisao({ texto }: { texto: string }) {
  const { abrir } = usePlanner();
  return (
    <button type="button" className="btn btn-acao" style={{ marginTop: 14 }} onClick={() => abrir("revisao")}>
      {texto} <ArrowRight size={16} strokeWidth={2} />
    </button>
  );
}
