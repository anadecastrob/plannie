"use client";

import { ArrowLeft, ArrowRight, Check, Inbox, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";

import { abrirRevisao, esvaziarCaderno, salvarRevisao } from "@/acoes/metas";
import { concluir, moverPrazo } from "@/acoes/planner";
import type { OpcoesPainel, Painel } from "@/components/planner/interface";
import { nomeArea } from "@/lib/central-tipos";
import { PASSOS_REVISAO, somarDiasIso } from "@/lib/planner-tipos";

type Dados = Awaited<ReturnType<typeof abrirRevisao>>;
type Toast = (t: string, op?: { erro?: boolean }) => void;

const dm = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });
const curto = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });

/** Revisão da semana em 5 passos (movimentos 26 e 27). Guarda o passo para parar e voltar depois. */
const chaveCaderno = (semana: string) => `planner:caderno:${semana}`;
function lerLocal(k: string) {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
}
function gravarLocal(k: string, v: string) {
  try {
    if (v.trim()) window.localStorage.setItem(k, v);
    else window.localStorage.removeItem(k);
  } catch {
    /* navegador sem armazenamento: o texto fica só na tela */
  }
}

export function Revisao({ fechar, toast }: { fechar: () => void; toast: Toast; abrir: (p: Exclude<Painel, null>, op?: OpcoesPainel) => void }) {
  const router = useRouter();
  const uid = useId().replace(/:/g, "");
  const [d, setD] = useState<Dados | null>(null);
  const [passo, setPasso] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [deuCerto, setDeuCerto] = useState("");
  const [caderno, setCaderno] = useState("");
  const [porque, setPorque] = useState("");
  const [tres, setTres] = useState<{ id: string | null; titulo: string }[]>([]);
  const [novaTres, setNovaTres] = useState("");
  const [resolvidas, setResolvidas] = useState<Record<string, string>>({});
  const [pendente, comecar] = useTransition();

  useEffect(() => {
    abrirRevisao()
      .then((r) => {
        setD(r);
        const p = r.progresso;
        setPasso(p.concluida ? 0 : p.passo);
        setDeuCerto(p.respostas.deuCerto ?? "");
        // rascunho do caderno: da dona vem do servidor; de outra conta, só deste navegador
        setCaderno(r.dona ? (p.respostas.caderno ?? "") : (lerLocal(chaveCaderno(r.semana.de)) ?? ""));
        setPorque(p.respostas.porque ?? "");
        setTres(p.respostas.tres ?? []);
      })
      .catch(() => toast("Não consegui abrir a revisão.", { erro: true }));
  }, [toast]);

  const respostas = () => {
    if (d?.dona) return { deuCerto, caderno, porque, tres };
    if (d) gravarLocal(chaveCaderno(d.semana.de), caderno);
    return { porque, tres };
  };
  function ir(n: number) {
    setDir(n > passo ? 1 : -1);
    const alvo = Math.max(0, Math.min(4, n));
    setPasso(alvo);
    void salvarRevisao(alvo, respostas());
  }
  function pararAqui() {
    comecar(async () => {
      const r = await salvarRevisao(passo, respostas());
      toast(r.mensagem, { erro: !r.ok });
      fechar();
      router.refresh();
    });
  }
  function terminar() {
    comecar(async () => {
      const r = await salvarRevisao(4, respostas(), true);
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok) {
        fechar();
        router.refresh();
      }
    });
  }
  function mandarCaderno() {
    comecar(async () => {
      const r = await esvaziarCaderno(caderno);
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok) {
        setCaderno("");
        if (d) gravarLocal(chaveCaderno(d.semana.de), "");
      }
    });
  }
  function resolver(id: string, como: "amanha" | "feita" | "semana") {
    comecar(async () => {
      const hoje = d!.hoje;
      const r = como === "feita" ? await concluir(id, true) : await moverPrazo(id, como === "amanha" ? somarDiasIso(hoje, 1) : somarDiasIso(hoje, 7));
      if (r.ok) setResolvidas((x) => ({ ...x, [id]: como === "feita" ? "feita" : como === "amanha" ? "amanhã" : "semana que vem" }));
      else toast(r.mensagem, { erro: true });
    });
  }

  const L = 226;
  return (
    <div className="pl-pal pl-pal-rev" role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`}>
      <div className="pl-pm-h">
        <div>
          <span className="pl-label">{d ? `Revisão da semana · ${dm(d.semana.de)} a ${dm(d.semana.ate)}` : "Revisão da semana"}</span>
          <div id={`${uid}-t`} className="pl-serif" style={{ fontSize: 32, lineHeight: 1.1, marginTop: 6 }}>
            Olhar a semana, sem pressa.
          </div>
          <div className="pl-muted" style={{ fontSize: 13.5, marginTop: 4 }}>
            5 passos curtos. Dá para parar e voltar depois.
          </div>
        </div>
        <button type="button" className="pl-icob2" onClick={fechar} aria-label="Fechar">
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>
      <ol className="pl-passos" aria-label="Passos da revisão">
        {PASSOS_REVISAO.map((t, i) => (
          <li key={t} className={i <= passo ? "on" : ""} aria-current={i === passo ? "step" : undefined}>
            <button type="button" onClick={() => d && ir(i)} aria-label={`Passo ${i + 1}: ${t}`}>
              <i>
                <b />
              </i>
              <span>
                {i + 1}. {t}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {!d ? (
        <p className="pl-vazio" style={{ padding: 24 }}>
          Juntando a sua semana…
        </p>
      ) : (
        <div key={passo} className={`pl-rev-b ${dir > 0 ? "vem-dir" : "vem-esq"}`}>
          {passo === 0 && (
            <>
              <div>
                <div className="pl-label">{d.dona ? "Hábitos da semana" : "A semana"}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 10 }}>
                  {/* rodada 2: hábitos são só da dona; outra conta vê só foco e tarefas */}
                  {d.dona && (
                  <svg width="96" height="96" viewBox="0 0 96 96" role="img" aria-label={`${d.pct}% das marcações dos hábitos`}>
                    <circle cx="48" cy="48" r="36" stroke="var(--line)" strokeWidth="9" fill="none" />
                    <circle className="pl-draw" style={{ ["--len" as string]: L, ["--fim" as string]: Math.round(L * (1 - d.pct / 100)) }} cx="48" cy="48" r="36" stroke="var(--broto-bar)" strokeWidth="9" fill="none" strokeLinecap="round" transform="rotate(-90 48 48)" pathLength={L} />
                    <text x="48" y="54" textAnchor="middle" fontFamily="var(--font-display)" fontSize="26" fill="var(--ink)">
                      {d.pct}%
                    </text>
                  </svg>
                  )}
                  <div className="pl-rev-n">
                    {d.dona && (
                      <div>
                        <b>{d.marcacoes}</b>
                        <span>de {d.possiveis} marcações</span>
                      </div>
                    )}
                    <div>
                      <b>{d.focos}</b>
                      <span>{d.focos === 1 ? "sessão de foco" : "sessões de foco"}</span>
                    </div>
                    <div>
                      <b>{d.tarefas}</b>
                      <span>{d.tarefas === 1 ? "tarefa feita" : "tarefas feitas"}</span>
                    </div>
                  </div>
                </div>
                {d.dona && (
                <>
                <div className="pl-label" style={{ marginTop: 20 }}>
                  Constância · últimas 12 semanas
                </div>
                <div className="pl-const" role="img" aria-label="Mapa de constância: cada quadrado é um dia; mais escuro, mais hábitos feitos">
                  {d.constancia.map((v, i) => (
                    <i key={i} className={`c${v}`} style={{ ["--i" as string]: Math.floor(i / 7) }} />
                  ))}
                </div>
                <div className="pl-muted" style={{ fontSize: 12, marginTop: 8, display: "flex", alignItems: "center", gap: 6 }}>
                  menos <i className="pl-leg c0" />
                  <i className="pl-leg c1" />
                  <i className="pl-leg c2" />
                  <i className="pl-leg c3" />
                  <i className="pl-leg c4" /> mais
                </div>
                </>
                )}
              </div>
              <div className="pl-rev-r">
                {d.dona && d.habitos.length === 0 && <p className="pl-vazio">Sem hábitos ainda. Plante um no Hoje.</p>}
                {d.habitos.map((h) => (
                  <div key={h.id} className="pl-rev-h">
                    <span className="pl-dot" style={{ background: `var(--${h.tom}-bar)`, width: 10, height: 10 }} aria-hidden />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", fontSize: 13.5, fontWeight: 600 }}>
                        {h.nome}
                        <span className="pl-mono pl-muted" style={{ marginLeft: "auto", fontSize: 12 }}>
                          {h.feitos}/7
                        </span>
                      </div>
                      <div style={{ height: 6, borderRadius: 9, background: "var(--surface-2)", marginTop: 6, overflow: "hidden" }}>
                        <i className="pl-growx" style={{ display: "block", height: "100%", width: `${(h.feitos / 7) * 100}%`, background: `var(--${h.tom}-bar)`, borderRadius: 9 }} />
                      </div>
                    </div>
                  </div>
                ))}
                {d.dona ? (
                  <>
                    <label className="pl-fld">
                      <span className="pl-label">O que deu certo?</span>
                      <textarea className="pl-inp pl-area" value={deuCerto} onChange={(e) => setDeuCerto(e.target.value)} placeholder="Uma linha basta. Vale coisa pequena." maxLength={1000} rows={3} />
                    </label>
                    <div className="pl-muted" style={{ fontSize: 12 }}>
                      A resposta vai para o Diário, que só você vê.
                    </div>
                  </>
                ) : (
                  <div className="pl-muted" style={{ fontSize: 12.5 }}>
                    &ldquo;O que deu certo?&rdquo; fica no Diário da dona do painel e não aparece aqui.
                  </div>
                )}
              </div>
            </>
          )}
          {passo === 1 && (
            <div className="pl-rev-uma">
              <div className="pl-label">Esvaziar o caderno</div>
              <p className="pl-muted" style={{ fontSize: 13.5, margin: "6px 0 12px" }}>
                Tudo que está solto na cabeça ou no papel. Uma coisa por linha. Cada linha vira um item na Entrada para você (ou a equipe) separar depois.
              </p>
              <textarea className="pl-inp pl-area" value={caderno} onChange={(e) => setCaderno(e.target.value)} placeholder={"Ligar para o dentista\nIdeia de post sobre rotina\nComprar presente da Lia"} rows={7} maxLength={6000} autoFocus />
              <button type="button" className="btn btn-linha" style={{ marginTop: 12 }} disabled={pendente || !caderno.trim()} onClick={mandarCaderno}>
                <Inbox size={16} strokeWidth={1.8} />
                Mandar para a Entrada ({caderno.split(/\n+/).filter((l) => l.trim()).length})
              </button>
            </div>
          )}
          {passo === 2 && (
            <>
              <div>
                <div className="pl-label">O que ficou</div>
                <p className="pl-muted" style={{ fontSize: 13.5, margin: "6px 0 10px" }}>
                  Tarefas suas que venciam até domingo e não foram feitas.
                </p>
                {d.ficou.length === 0 && <p className="pl-vazio">Nada ficou para trás. Bonito.</p>}
                {d.ficou.map((t) => (
                  <div key={t.id} className="pl-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="pl-t">{t.titulo}</div>
                      <div className="pl-m">{t.prazo ? `prazo ${curto(t.prazo)}` : ""}</div>
                    </div>
                    <div className="pl-r">
                      {resolvidas[t.id] ? (
                        <span className="pl-chip">{resolvidas[t.id]}</span>
                      ) : (
                        <>
                          <button type="button" className="btn btn-linha btn-sm" disabled={pendente} onClick={() => resolver(t.id, "amanha")}>
                            Amanhã
                          </button>
                          <button type="button" className="btn btn-linha btn-sm" disabled={pendente} onClick={() => resolver(t.id, "semana")}>
                            +7 dias
                          </button>
                          <button type="button" className="btn btn-linha btn-sm" disabled={pendente} onClick={() => resolver(t.id, "feita")} aria-label={`Feita: ${t.titulo}`}>
                            <Check size={14} strokeWidth={2} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <label className="pl-fld" style={{ marginTop: 0 }}>
                <span className="pl-label">E por quê?</span>
                <textarea className="pl-inp pl-area" value={porque} onChange={(e) => setPorque(e.target.value)} placeholder="Sem culpa: o que atrapalhou?" rows={5} maxLength={1000} />
              </label>
            </>
          )}
          {passo === 3 && (
            <>
              <div>
                <div className="pl-label">Metas</div>
                {d.metas.length === 0 && (
                  <p className="pl-vazio" style={{ marginTop: 8 }}>
                    Nenhuma meta ainda.
                  </p>
                )}
                {d.metas.map((m) => (
                  <div key={m.id} className="pl-row">
                    <span className="pl-dot" style={{ background: `var(--${m.tom}-bar)` }} aria-hidden />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="pl-t">{m.nome}</div>
                      <div style={{ height: 6, borderRadius: 9, background: "var(--surface-2)", marginTop: 8, overflow: "hidden" }}>
                        <i className="pl-growx" style={{ display: "block", height: "100%", width: `${m.pct}%`, background: `var(--${m.tom}-bar)`, borderRadius: 9 }} />
                      </div>
                    </div>
                    <span className="pl-mono" style={{ fontWeight: 600, fontSize: 13 }}>
                      {m.pct}%
                    </span>
                  </div>
                ))}
              </div>
              <div>
                <div className="pl-label">Contas dos próximos 7 dias</div>
                {d.contas.length === 0 && (
                  <p className="pl-vazio" style={{ marginTop: 8 }}>
                    Nenhuma conta para pagar.
                  </p>
                )}
                {d.contas.map((c) => (
                  <div key={c.id} className="pl-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="pl-t">{c.titulo}</div>
                      <div className="pl-m">
                        {curto(c.dia)} · {nomeArea(c.area)}
                      </div>
                    </div>
                    <Link href={c.href} className="pl-link" onClick={fechar}>
                      Abrir
                    </Link>
                  </div>
                ))}
              </div>
            </>
          )}
          {passo === 4 && (
            <div className="pl-rev-uma">
              <div className="pl-label">As 3 da semana</div>
              <p className="pl-muted" style={{ fontSize: 13.5, margin: "6px 0 12px" }}>
                O que faria a semana valer a pena. Escolha da lista ou escreva.
              </p>
              <ol className="pl-tres">
                {[0, 1, 2].map((i) => (
                  <li key={i}>
                    <span className="pl-mono">{i + 1}</span>
                    {tres[i] ? (
                      <>
                        <span style={{ flex: 1 }}>{tres[i].titulo}</span>
                        <button type="button" className="pl-x" aria-label={`Tirar ${tres[i].titulo}`} onClick={() => setTres((l) => l.filter((_, k) => k !== i))}>
                          <X size={14} strokeWidth={1.8} />
                        </button>
                      </>
                    ) : (
                      <span className="pl-muted">—</span>
                    )}
                  </li>
                ))}
              </ol>
              {tres.length < 3 && (
                <>
                  <form
                    className="pl-add-linha"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (novaTres.trim()) setTres((l) => [...l, { id: null, titulo: novaTres.trim().slice(0, 120) }]);
                      setNovaTres("");
                    }}
                  >
                    <input className="pl-inp" value={novaTres} onChange={(e) => setNovaTres(e.target.value)} placeholder="Escrever uma" maxLength={120} aria-label="Escrever uma das 3 da semana" />
                    <button type="submit" className="btn btn-linha btn-sm" disabled={!novaTres.trim()}>
                      Pôr
                    </button>
                  </form>
                  <div className="pl-cands">
                    {d.candidatas
                      .filter((c) => !tres.some((t) => t.id === c.id))
                      .slice(0, 12)
                      .map((c) => (
                        <button key={c.id} type="button" className="pl-chip pl-chip-acao" onClick={() => setTres((l) => (l.length < 3 ? [...l, { id: c.id, titulo: c.titulo }] : l))}>
                          {c.titulo}
                        </button>
                      ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
      <div className="pl-pm-f" style={{ justifyContent: "space-between" }}>
        <span className="pl-muted" style={{ fontSize: 13, alignSelf: "center" }}>
          Passo {passo + 1} de 5
        </span>
        <div style={{ display: "flex", gap: 10 }}>
          {passo > 0 ? (
            <button type="button" className="btn btn-linha" onClick={() => ir(passo - 1)} disabled={!d}>
              <ArrowLeft size={16} strokeWidth={2} /> Voltar
            </button>
          ) : null}
          <button type="button" className="btn btn-linha" onClick={pararAqui} disabled={pendente || !d}>
            Parar aqui
          </button>
          {passo < 4 ? (
            <button type="button" className="btn btn-acao" onClick={() => ir(passo + 1)} disabled={!d}>
              Próximo <ArrowRight size={16} strokeWidth={2} />
            </button>
          ) : (
            <button type="button" className="btn btn-acao" onClick={terminar} disabled={pendente || !d}>
              Terminar <Check size={16} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
