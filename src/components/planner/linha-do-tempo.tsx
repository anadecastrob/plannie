"use client";

import { ArrowRight, GripVertical, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { apagarBloco, criarBloco, moverBloco } from "@/acoes/planner";
import { agoraDoDia } from "@/components/planner/heroi";
import { useAgora } from "@/components/planner/ganchos";
import { usePlanner } from "@/components/planner/interface";
import { nomeArea } from "@/lib/central-tipos";
import { AREAS_BLOCO, corForteArea, hhmm } from "@/lib/planner-tipos";

export type Bloco = { id: string; inicio: number; fim: number; titulo: string; area: string | null; demandaId: string | null };
type Agora = { iso: string; minutos: number; segundos: number; hora: number };

const INI = 6 * 60; // a régua vai das 6h…
const FIM = 23 * 60; // …às 23h
/** Posição em % da trilha: ela usa a largura do cartão, sem rolagem. */
const pc = (min: number) => ((min - INI) / (FIM - INI)) * 100;
const HORAS = [6, 8, 10, 12, 14, 16, 18, 20, 22];
const encaixe = (min: number) => Math.round(min / 15) * 15;

/**
 * Seu dia: blocos arrastáveis (encaixam em 15 min e salvam ao soltar).
 * Teclado: Tab até o bloco, ←/→ move 15 min, Enter salva, Esc desfaz, Delete tira do dia.
 */
export function LinhaDoTempo({ blocos, agoraInicial, amanha }: { blocos: Bloco[]; agoraInicial: Agora; amanha: number }) {
  const agora = useAgora(agoraInicial, 30_000);
  const { toast } = usePlanner();
  const router = useRouter();
  const [lista, setLista] = useState(blocos);
  useEffect(() => setLista(blocos), [blocos]);
  const [pega, setPega] = useState<{ id: string; x0: number; ini0: number; moveu: boolean } | null>(null);
  const [teclado, setTeclado] = useState<{ id: string; ini0: number } | null>(null);
  const [novo, setNovo] = useState(false);
  const [, comecar] = useTransition();
  const trilha = useRef<HTMLDivElement>(null);

  const salvar = (b: Bloco, inicio: number) => {
    comecar(async () => {
      const r = await moverBloco(b.id, inicio, inicio + (b.fim - b.inicio));
      toast(r.ok ? `${b.titulo}: ${hhmm(inicio)}–${hhmm(inicio + b.fim - b.inicio)}` : r.mensagem, { erro: !r.ok });
      if (!r.ok) setLista(blocos);
      router.refresh();
    });
  };
  const mover = (id: string, inicio: number) =>
    setLista((l) => l.map((b) => (b.id === id ? { ...b, fim: inicio + (b.fim - b.inicio), inicio } : b)));
  const limite = (b: Bloco, ini: number) => Math.min(FIM - (b.fim - b.inicio), Math.max(INI, encaixe(ini)));

  function apagar(b: Bloco) {
    comecar(async () => {
      const r = await apagarBloco(b.id);
      toast(r.mensagem, { erro: !r.ok });
      router.refresh();
    });
  }

  const ordenados = useMemo(() => [...lista].sort((a, b) => a.inicio - b.inicio), [lista]);
  const blocosRel = ordenados.map((b) => ({ ...b, cor: corForteArea(b.area) }));
  const ag = agoraDoDia(blocosRel, agora.minutos);
  const total = ordenados.reduce((s, b) => s + (b.fim - b.inicio), 0);
  const prox = ordenados.find((b) => b.inicio > agora.minutos);
  // primeira folga de 30 min ou mais depois de agora (até 23h)
  const folga = (() => {
    let t = Math.max(agora.minutos, INI);
    for (const b of ordenados) {
      if (b.fim <= t) continue;
      if (b.inicio - t >= 30) return [t, b.inicio];
      t = Math.max(t, b.fim);
    }
    return FIM - t >= 30 ? [t, FIM] : null;
  })();
  return (
    <section className="pl-card pl-s8 pl-l6 pl-u6 pl-o3 pl-hide-m pl-entra" style={{ ["--i" as string]: 6 }} aria-labelledby="pl-seu-dia">
      <div className="pl-card-h">
        <div>
          <h2 id="pl-seu-dia">Seu dia</h2>
          <div className="pl-muted" style={{ fontSize: 13 }}>
            {ordenados.length ? `${ordenados.length} ${ordenados.length === 1 ? "bloco" : "blocos"} · ${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")} planejadas${ag.bloco ? ` · ${ag.rot === "AGORA" ? "agora" : "a seguir"}: ${ag.bloco.titulo}` : ""}` : "Nenhum bloco ainda. Marque as horas do seu dia."}
          </div>
        </div>
        <div className="pl-r">
          <span className="pl-chip pl-hide-m" title="No teclado: setas movem 15 min, Enter salva">
            <GripVertical size={14} strokeWidth={1.8} aria-hidden /> arraste para mudar
          </span>
          <button type="button" className="btn btn-linha btn-sm" onClick={() => setNovo((v) => !v)} aria-expanded={novo}>
            <Plus size={15} strokeWidth={2} /> Bloco
          </button>
        </div>
      </div>

      {novo && <NovoBloco dia={agora.iso} sugestao={encaixe(Math.max(INI, agora.minutos + 15))} fechar={() => setNovo(false)} />}

      <div className="pl-tl">
          <div className="pl-tl-track" role="list" aria-label="Blocos do dia" ref={trilha}>
            {ordenados.map((b, i) => {
              const ehAgora = agora.minutos >= b.inicio && agora.minutos < b.fim;
              const visivelIni = Math.min(FIM - 15, Math.max(INI, b.inicio));
              const curto = b.fim - b.inicio < 150;
              return (
                <div
                  key={b.id}
                  role="listitem"
                  tabIndex={0}
                  aria-label={`${b.titulo}, ${hhmm(b.inicio)} a ${hhmm(b.fim)}${b.area ? `, ${nomeArea(b.area)}` : ""}. Setas movem 15 minutos, Enter salva, Delete tira do dia.`}
                  title={`${b.titulo} · ${hhmm(b.inicio)}–${hhmm(b.fim)}`}
                  data-curto={curto ? (b.inicio >= 19 * 60 ? "antes" : "depois") : undefined}
                  className={`pl-blk ${pega?.id === b.id ? "pega" : ""} ${teclado?.id === b.id ? "movendo" : ""} ${ehAgora ? "agora" : ""}`}
                  style={{ left: `${pc(visivelIni)}%`, width: `calc(${Math.max(1, pc(Math.max(visivelIni + 15, Math.min(FIM, b.fim))) - pc(visivelIni))}% - 3px)`, top: [12, 58, 104][i % 3], background: corForteArea(b.area), transition: pega?.id === b.id ? "none" : undefined }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    setPega({ id: b.id, x0: e.clientX, ini0: b.inicio, moveu: false });
                  }}
                  onPointerMove={(e) => {
                    if (!pega || pega.id !== b.id) return;
                    const dx = e.clientX - pega.x0;
                    if (!pega.moveu && Math.abs(dx) < 4) return;
                    if (!pega.moveu) setPega({ ...pega, moveu: true });
                    mover(b.id, limite(b, pega.ini0 + (dx / Math.max(1, trilha.current?.clientWidth ?? 1)) * (FIM - INI)));
                  }}
                  onPointerUp={() => {
                    if (!pega || pega.id !== b.id) return;
                    const mudou = pega.moveu && b.inicio !== pega.ini0;
                    setPega(null);
                    if (mudou) salvar(b, b.inicio);
                    else if (!pega.moveu && b.demandaId) router.push(`/demandas/${b.demandaId}`);
                  }}
                  onPointerCancel={() => {
                    if (pega) mover(b.id, pega.ini0);
                    setPega(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                      e.preventDefault();
                      if (!teclado || teclado.id !== b.id) setTeclado({ id: b.id, ini0: b.inicio });
                      mover(b.id, limite(b, b.inicio + (e.key === "ArrowLeft" ? -15 : 15)));
                    } else if (e.key === "Enter" && teclado?.id === b.id) {
                      e.preventDefault();
                      setTeclado(null);
                      if (b.inicio !== teclado.ini0) salvar(b, b.inicio);
                    } else if (e.key === "Escape" && teclado?.id === b.id) {
                      e.preventDefault();
                      e.stopPropagation();
                      mover(b.id, teclado.ini0);
                      setTeclado(null);
                    } else if (e.key === "Delete" || e.key === "Backspace") {
                      e.preventDefault();
                      apagar(b);
                    }
                  }}
                  onBlur={() => {
                    if (teclado?.id === b.id) {
                      mover(b.id, teclado.ini0);
                      setTeclado(null);
                    }
                  }}
                >
                  <span className="pl-bt">
                    {b.titulo}
                    <small>
                      {hhmm(b.inicio)}–{hhmm(b.fim)}
                    </small>
                  </span>
                </div>
              );
            })}
            {agora.minutos >= INI && agora.minutos <= FIM && (
              <div className="pl-nowline" style={{ left: `${pc(agora.minutos)}%` }} aria-hidden>
                <span>{hhmm(agora.minutos)}</span>
              </div>
            )}
          </div>
          <div className="pl-tl-h" aria-hidden>
            {HORAS.map((h) => (
              <span key={h} style={{ left: `${pc(h * 60)}%` }}>
                {String(h).padStart(2, "0")}h
              </span>
            ))}
          </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {teclado ? `Movendo: ${lista.find((b) => b.id === teclado.id)?.titulo} para ${hhmm(lista.find((b) => b.id === teclado.id)?.inicio ?? 0)}. Enter salva.` : ""}
      </p>

      <div className="pl-tl-foot">
        {prox && (
          <span className="pl-chip pl-chip-acao">
            <ArrowRight size={14} strokeWidth={1.8} />A seguir: {prox.titulo} · {hhmm(prox.inicio)}
          </span>
        )}
        {folga && (
          <span className="pl-chip">
            Livre das {hhmm(folga[0])} às {hhmm(folga[1])}
          </span>
        )}
        <span className="pl-chip">
          Amanhã: {amanha} {amanha === 1 ? "bloco" : "blocos"}
        </span>
      </div>
    </section>
  );
}

/** No celular: a mesma agenda em lista (arrastar fica no computador). */
export function AgendaCelular({ blocos, agoraInicial }: { blocos: Bloco[]; agoraInicial: Agora }) {
  const agora = useAgora(agoraInicial, 30_000);
  const { toast } = usePlanner();
  const router = useRouter();
  const [, comecar] = useTransition();
  const [novo, setNovo] = useState(false);
  return (
    <section className="pl-card pl-s12 pl-o3 pl-only-m pl-agenda pl-entra" style={{ ["--i" as string]: 6 }} aria-labelledby="pl-seu-dia-m">
      <div className="pl-card-h">
        <h2 id="pl-seu-dia-m">Seu dia</h2>
        <div className="pl-r">
          <span className="pl-chip">
            {blocos.length} {blocos.length === 1 ? "bloco" : "blocos"}
          </span>
          <button type="button" className="pl-go" aria-label="Novo bloco" onClick={() => setNovo((v) => !v)}>
            <Plus size={16} strokeWidth={2} />
          </button>
        </div>
      </div>
      {novo && <NovoBloco dia={agora.iso} sugestao={encaixe(agora.minutos + 15)} fechar={() => setNovo(false)} />}
      {blocos.length === 0 && <p className="pl-vazio">Nenhum bloco hoje.</p>}
      {blocos.map((b) => {
        const ehAgora = agora.minutos >= b.inicio && agora.minutos < b.fim;
        return (
          <div key={b.id} className="pl-ag">
            <span className="pl-mono pl-muted" style={{ fontSize: 12.5, paddingTop: 3 }}>
              {hhmm(b.inicio)}
            </span>
            <div style={{ borderLeft: `4px solid ${corForteArea(b.area)}`, paddingLeft: 10, display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0, fontWeight: ehAgora ? 700 : 550 }}>
                <div>
                  {b.titulo}{" "}
                  {ehAgora && (
                    <span className="pl-chip" style={{ background: "var(--coral-bg)", color: "var(--coral-ink)", height: 20 }}>
                      agora
                    </span>
                  )}
                </div>
                <div className="pl-muted" style={{ fontSize: 12, fontWeight: 400 }}>
                  até {hhmm(b.fim)}
                </div>
              </div>
              <button
                type="button"
                className="pl-go"
                aria-label={`Tirar ${b.titulo} do dia`}
                onClick={() =>
                  comecar(async () => {
                    const r = await apagarBloco(b.id);
                    toast(r.mensagem, { erro: !r.ok });
                    router.refresh();
                  })
                }
              >
                <Trash2 size={14} strokeWidth={1.8} />
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}

function NovoBloco({ dia, sugestao, fechar }: { dia: string; sugestao: number; fechar: () => void }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const ini0 = Math.min(22 * 60, sugestao);
  return (
    <form
      className="mb-3 grid items-end gap-2 rounded-[16px] bg-surface-2 p-3 sm:grid-cols-[1.6fr_110px_110px_130px_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const min = (v: FormDataEntryValue | null) => {
          const [h, m] = String(v ?? "").split(":").map(Number);
          return h * 60 + (m || 0);
        };
        comecar(async () => {
          const r = await criarBloco({ dia, inicio: min(f.get("inicio")), fim: min(f.get("fim")), titulo: String(f.get("titulo") ?? ""), area: String(f.get("area") || "") || null });
          toast(r.mensagem, { erro: !r.ok });
          if (r.ok) {
            fechar();
            router.refresh();
          }
        });
      }}
    >
      <label className="block">
        <span className="pl-label mb-1.5 block">O quê</span>
        <input name="titulo" className="campo" required maxLength={120} autoFocus placeholder="Foco: proposta" />
      </label>
      <label className="block">
        <span className="pl-label mb-1.5 block">Início</span>
        <input name="inicio" type="time" step={900} className="campo" defaultValue={hhmm(ini0)} required />
      </label>
      <label className="block">
        <span className="pl-label mb-1.5 block">Fim</span>
        <input name="fim" type="time" step={900} className="campo" defaultValue={hhmm(ini0 + 60)} required />
      </label>
      <label className="block">
        <span className="pl-label mb-1.5 block">Área</span>
        <select name="area" className="campo" defaultValue="">
          <option value="">Sem área</option>
          {AREAS_BLOCO.map((a) => (
            <option key={a} value={a}>
                {nomeArea(a)}
              </option>
          ))}
        </select>
      </label>
      <div className="flex gap-2">
        <button type="button" className="btn btn-fantasma" onClick={fechar}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-acao" disabled={pendente}>
          {pendente ? "…" : "Pôr no dia"}
        </button>
      </div>
    </form>
  );
}
