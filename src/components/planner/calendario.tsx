"use client";

import { GripVertical } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { moverPrazo } from "@/acoes/planner";
import { usePlanner } from "@/components/planner/interface";
import { nomeArea } from "@/lib/central-tipos";
import { somarDiasIso } from "@/lib/planner-tipos";
import type { EventoCal } from "@/lib/planner";

type Dia = { iso: string; n: number; fora: boolean };

const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MAX_MES = 3;

function classe(e: EventoCal) {
  const tom = e.feito ? `pl-ev-${e.tipo} pl-ev-feito` : e.atrasado ? "pl-ev-atraso" : `pl-ev-${e.tipo}`;
  return `pl-ev ${tom}`;
}

function legivel(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

/**
 * Grade do mês ou da semana. Tarefas abertas mudam de dia arrastando (arrastar nativo do navegador)
 * ou pelo teclado: Espaço pega, setas mudam o dia, Enter solta, Esc desiste.
 * Tarefas sem prazo (dia "") ficam na lista "Sem data" e entram no calendário do mesmo jeito.
 */
export function Calendario({ dias, eventos, hoje, semana }: { dias: Dia[]; eventos: EventoCal[]; hoje: string; semana: boolean }) {
  const router = useRouter();
  const { toast } = usePlanner();
  const [lista, setLista] = useState(eventos);
  const [pegoId, setPegoId] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<string | null>(null);
  /** Pegou pelo teclado: guarda o dia original para o Esc. */
  const [teclado, setTeclado] = useState<{ id: string; de: string } | null>(null);
  const primeiroDia = dias[0]?.iso ?? hoje;
  const ultimoDia = dias[dias.length - 1]?.iso ?? hoje;
  const [aberto, setAberto] = useState<string>(hoje >= primeiroDia && hoje <= ultimoDia ? hoje : (dias.find((d) => !d.fora)?.iso ?? primeiroDia));
  const refs = useRef(new Map<string, HTMLAnchorElement>());

  useEffect(() => setLista(eventos), [eventos]);

  const porDia = useMemo(() => {
    const m = new Map<string, EventoCal[]>();
    for (const e of lista) {
      const a = m.get(e.dia) ?? [];
      a.push(e);
      m.set(e.dia, a);
    }
    // O item pego pelo teclado vem primeiro, para não sumir no "+N" do mês.
    const pego = teclado?.id;
    for (const a of m.values()) a.sort((x, y) => Number(y.id === pego) - Number(x.id === pego) || Number(x.feito) - Number(y.feito) || Number(y.atrasado) - Number(x.atrasado));
    return m;
  }, [lista, teclado]);

  async function mover(id: string, de: string, para: string) {
    if (de === para) return;
    const ev = lista.find((e) => e.id === id);
    if (!ev) return;
    setLista((l) => l.map((e) => (e.id === id ? { ...e, dia: para, atrasado: para < hoje } : e)));
    const r = await moverPrazo(id, para);
    if (!r.ok) {
      setLista((l) => l.map((e) => (e.id === id ? { ...e, dia: de, atrasado: ev.atrasado } : e)));
      toast(r.mensagem, { erro: true });
      return;
    }
    // Sem data não tem Desfazer: o prazo não volta a ficar vazio por aqui.
    if (!de) {
      toast(`${ev.titulo}: prazo em ${legivel(para)}`);
      router.refresh();
      return;
    }
    toast(`${ev.titulo}: prazo em ${legivel(para)}`, {
      acao: {
        rotulo: "Desfazer",
        fazer: async () => {
          setLista((l) => l.map((e) => (e.id === id ? { ...e, dia: de, atrasado: ev.atrasado } : e)));
          const v = await moverPrazo(id, de);
          if (!v.ok) toast(v.mensagem, { erro: true });
          router.refresh();
        },
      },
    });
    router.refresh();
  }

  function teclaEvento(e: KeyboardEvent<HTMLAnchorElement>, ev: EventoCal) {
    if (!ev.arrastavel) return;
    if (!teclado) {
      if (e.key === " ") {
        e.preventDefault();
        setTeclado({ id: ev.id, de: ev.dia });
        // Sem data: entra no dia aberto e segue pelas setas.
        if (!ev.dia) setLista((l) => l.map((x) => (x.id === ev.id ? { ...x, dia: aberto } : x)));
        toast("Pegou. Setas mudam o dia, Enter solta, Esc desiste.");
      }
      return;
    }
    if (teclado.id !== ev.id) return;
    const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: semana ? 0 : -7, ArrowDown: semana ? 0 : 7 }[e.key];
    if (passo !== undefined) {
      e.preventDefault();
      if (!passo) return;
      const para = somarDiasIso(ev.dia, passo);
      setLista((l) => l.map((x) => (x.id === ev.id ? { ...x, dia: para } : x)));
      setAberto(para);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const { de } = teclado;
      setTeclado(null);
      // Volta ao dia original antes de mover de verdade (mover() faz a troca otimista e o Desfazer).
      setLista((l) => l.map((x) => (x.id === ev.id ? { ...x, dia: de } : x)));
      void mover(ev.id, de, ev.dia);
    } else if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      const { de } = teclado;
      setTeclado(null);
      setLista((l) => l.map((x) => (x.id === ev.id ? { ...x, dia: de } : x)));
    }
  }

  // Depois de mover pelo teclado o elemento é recriado em outro dia: devolve o foco.
  useEffect(() => {
    if (teclado) refs.current.get(teclado.id)?.focus();
  }, [lista, teclado]);

  function evento(e: EventoCal, grande = false) {
    const pego = pegoId === e.id;
    const escolhido = teclado?.id === e.id;
    return (
      <Link
        key={e.id}
        ref={(el) => {
          if (el) refs.current.set(e.id, el);
          else refs.current.delete(e.id);
        }}
        href={e.href}
        className={`${classe(e)} ${pego ? "pega" : ""} ${escolhido ? "escolhido" : ""} ${grande ? "pl-ev-g" : ""}`}
        draggable={e.arrastavel}
        title={`${e.titulo}${e.area ? ` · ${nomeArea(e.area)}` : ""}${e.arrastavel ? " · arraste para mudar o prazo (ou Espaço e setas)" : ""}`}
        aria-roledescription={e.arrastavel ? "tarefa que pode mudar de dia" : undefined}
        aria-grabbed={e.arrastavel ? escolhido : undefined}
        onDragStart={(d) => {
          d.dataTransfer.setData("text/plain", e.id);
          d.dataTransfer.effectAllowed = "move";
          // Deixa o navegador tirar a "foto" do item antes de esmaecer o original.
          requestAnimationFrame(() => setPegoId(e.id));
        }}
        onDragEnd={() => {
          setPegoId(null);
          setAlvo(null);
        }}
        onKeyDown={(k) => teclaEvento(k, e)}
        onClick={(c) => {
          if (teclado) c.preventDefault();
        }}
      >
        {grande && <GripVertical size={15} strokeWidth={1.8} aria-hidden className="mr-1.5 inline-block align-[-3px] opacity-60" />}
        {e.titulo}
      </Link>
    );
  }

  const doAberto = porDia.get(aberto) ?? [];
  const semDataLista = porDia.get("") ?? [];

  return (
    <>
      <div className="pl-card pl-entra" style={{ ["--i" as string]: 2 }}>
      <div className={`pl-cal ${semana ? "pl-cal-semana" : ""}`} role="grid" aria-label={semana ? "Semana" : "Mês"}>
        {!semana &&
          DIAS_SEMANA.map((d) => (
            <div key={d} className="pl-dw" role="columnheader">
              {d}
            </div>
          ))}
        {dias.map((d, i) => {
          const evs = porDia.get(d.iso) ?? [];
          const visiveis = semana ? evs : evs.slice(0, MAX_MES);
          return (
            <div
              key={d.iso}
              role="gridcell"
              aria-label={`${legivel(d.iso)}: ${evs.length ? `${evs.length} item(ns)` : "livre"}`}
              aria-selected={aberto === d.iso}
              className={`pl-d ${d.fora ? "fora" : ""} ${d.iso === hoje ? "hoje" : ""} ${alvo === d.iso ? "alvo" : ""} ${semana ? "semana" : ""}`}
              onClick={(c) => {
                if ((c.target as HTMLElement).closest("a")) return;
                setAberto(d.iso);
              }}
              onDragOver={(o) => {
                if (!pegoId) return;
                o.preventDefault();
                o.dataTransfer.dropEffect = "move";
                if (alvo !== d.iso) setAlvo(d.iso);
              }}
              onDragLeave={(l) => {
                if (!l.currentTarget.contains(l.relatedTarget as Node)) setAlvo((a) => (a === d.iso ? null : a));
              }}
              onDrop={(o) => {
                o.preventDefault();
                const id = o.dataTransfer.getData("text/plain");
                const ev = lista.find((x) => x.id === id);
                setAlvo(null);
                setPegoId(null);
                if (ev?.arrastavel) {
                  setAberto(d.iso);
                  void mover(id, ev.dia, d.iso);
                }
              }}
            >
              <button type="button" className="pl-dn text-left" onClick={() => setAberto(d.iso)} aria-label={`Ver ${legivel(d.iso)}`}>
                {semana ? `${DIAS_SEMANA[i]} ${d.n}` : d.n}
              </button>
              {visiveis.map((e) => evento(e))}
              {!semana && evs.length > MAX_MES && (
                <button type="button" className="pl-ev-mais text-left" onClick={() => setAberto(d.iso)}>
                  +{evs.length - MAX_MES}
                </button>
              )}
            </div>
          );
        })}
      </div>
      </div>

      <div className="pl-grid mt-5">
        {!semana && (
          <section className="pl-card pl-s7 pl-entra" style={{ ["--i" as string]: 3 }} aria-live="polite" aria-labelledby="pl-dia-aberto">
            <div className="pl-card-h">
              <h2 id="pl-dia-aberto" className="first-letter:uppercase">
                {legivel(aberto)}
              </h2>
              <div className="pl-r">
                <span className="pl-chip">{doAberto.length ? `${doAberto.length} item(ns)` : "livre"}</span>
              </div>
            </div>
            {doAberto.length === 0 && <p className="pl-vazio">Nada marcado neste dia.</p>}
            <div className="flex flex-col gap-1.5">
              {doAberto.map((e) => (
                <Link key={e.id} href={e.href} className={`${classe(e)} pl-ev-g`}>
                  {e.titulo}
                  {e.area && <span className="ml-2 opacity-70">· {nomeArea(e.area)}</span>}
                </Link>
              ))}
            </div>
          </section>
        )}
        <section className={`pl-card ${semana ? "pl-s12" : "pl-s5"} pl-entra`} style={{ ["--i" as string]: 4 }} aria-labelledby="pl-sem-data">
          <div className="pl-card-h">
            <h2 id="pl-sem-data">Sem data</h2>
          </div>
          <p className="pl-muted mb-3 text-[13.5px]">Arraste para um dia. Pelo teclado: Espaço pega, setas escolhem o dia, Enter solta.</p>
          {semDataLista.length === 0 && <p className="pl-vazio">Toda tarefa aberta já tem dia.</p>}
          <div className="flex flex-col gap-1.5">{semDataLista.map((e) => evento(e, true))}</div>
        </section>
      </div>
    </>
  );
}
