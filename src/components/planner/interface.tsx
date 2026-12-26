"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Comandos, type PaginaComando } from "@/components/planner/comandos";
import { FecharDia } from "@/components/planner/fechar-dia";
import { GuardaFoco } from "@/components/planner/foco";
import { NovaMeta } from "@/components/planner/metas";
import { JanelaRespirar } from "@/components/planner/respirar";
import { Revisao } from "@/components/planner/revisao";
import { EditarRotina, ModoRotina } from "@/components/planner/rotinas";
import { emCampo } from "@/components/planner/ganchos";
import { Rapido } from "@/components/planner/rapido";

/**
 * Camada de interface da Central: atalhos (N, ⌘K, ⇧⌘D, ⇧⌘L, Esc),
 * painéis (comandos, adicionar rápido, fechar o dia), toast e tema.
 */

export type Painel = "comandos" | "rapido" | "fechar" | "respirar" | "meta" | "revisao" | "rotina" | "rotinaEditar" | null;
/** minutos: Respirar; id: meta a editar; tipo: rotina (manha | noite). */
export type OpcoesPainel = { minutos?: number; id?: string; tipo?: "manha" | "noite" };
export type ModoTema = "sistema" | "claro" | "escuro";
type Toast = { id: number; texto: string; erro?: boolean; acao?: { rotulo: string; fazer: () => void } };

type Ctx = {
  abrir: (p: Exclude<Painel, null>, op?: OpcoesPainel) => void;
  fechar: () => void;
  toast: (texto: string, op?: { erro?: boolean; acao?: Toast["acao"] }) => void;
  tema: ModoTema;
  definirTema: (m: ModoTema) => void;
  alternarTema: () => void;
};
const Contexto = createContext<Ctx | null>(null);

export function usePlanner() {
  const c = useContext(Contexto);
  if (!c) throw new Error("usePlanner fora do PlannerProvider");
  return c;
}

function temaEfetivo(m: ModoTema): "claro" | "escuro" {
  if (m !== "sistema") return m;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
}

export function PlannerProvider({ children, paginas, dona = false }: { children: ReactNode; paginas: PaginaComando[]; dona?: boolean }) {
  const [painel, setPainel] = useState<Painel>(null);
  const [opcoes, setOpcoes] = useState<OpcoesPainel>({});
  const [saindo, setSaindo] = useState(false);
  const [toastAtual, setToast] = useState<Toast | null>(null);
  const [toastSai, setToastSai] = useState(false);
  const [tema, setTema] = useState<ModoTema>("sistema");
  const timers = useRef<number[]>([]);
  const router = useRouter();

  // tema salvo (o <head> já aplicou antes de pintar)
  useEffect(() => {
    const t = document.documentElement.dataset.tema;
    setTema(t === "claro" || t === "escuro" ? t : "sistema");
  }, []);

  const definirTema = useCallback((m: ModoTema) => {
    setTema(m);
    const d = document.documentElement;
    try {
      if (m === "sistema") {
        delete d.dataset.tema;
        localStorage.removeItem("garimpo:tema");
      } else {
        d.dataset.tema = m;
        localStorage.setItem("garimpo:tema", m);
      }
    } catch {
      /* sem armazenamento: vale só nesta aba */
    }
  }, []);
  const alternarTema = useCallback(() => definirTema(temaEfetivo(tema) === "escuro" ? "claro" : "escuro"), [tema, definirTema]);

  const fechar = useCallback(() => {
    setSaindo(true);
    window.setTimeout(() => {
      setPainel(null);
      setSaindo(false);
    }, 120);
  }, []);
  const abrir = useCallback((p: Exclude<Painel, null>, op: OpcoesPainel = {}) => {
    setSaindo(false);
    setOpcoes(op);
    setPainel(p);
  }, []);

  const toast = useCallback<Ctx["toast"]>((texto, op) => {
    for (const t of timers.current) clearTimeout(t);
    setToastSai(false);
    setToast({ id: Date.now(), texto, erro: op?.erro, acao: op?.acao });
    timers.current = [
      window.setTimeout(() => setToastSai(true), 4000),
      window.setTimeout(() => setToast(null), 4200),
    ];
  }, []);

  // atalhos
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && !e.shiftKey && k === "k") {
        e.preventDefault();
        if (painel === "comandos") fechar();
        else abrir("comandos");
        return;
      }
      if (e.key === "Escape" && painel) {
        e.preventDefault();
        fechar();
        return;
      }
      if (emCampo(e)) return;
      if (mod && e.shiftKey && k === "d") {
        e.preventDefault();
        abrir("fechar");
      } else if (mod && e.shiftKey && k === "l") {
        e.preventDefault();
        alternarTema();
      } else if (!mod && !e.altKey && !e.shiftKey && k === "n" && !painel) {
        e.preventDefault();
        abrir("rapido");
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [painel, abrir, fechar, alternarTema]);

  // entrada escalonada: só na primeira vez da sessão
  useEffect(() => {
    try {
      if (sessionStorage.getItem("planner:entrou")) return;
      sessionStorage.setItem("planner:entrou", "1");
    } catch {
      return;
    }
    const t = window.setTimeout(() => (document.documentElement.dataset.jaEntrou = "1"), 1800);
    return () => clearTimeout(t);
  }, []);

  // aba escondida: nuvens e pulso param
  useEffect(() => {
    const mudou = () => {
      if (document.hidden) document.documentElement.dataset.abaOculta = "1";
      else delete document.documentElement.dataset.abaOculta;
    };
    document.addEventListener("visibilitychange", mudou);
    return () => document.removeEventListener("visibilitychange", mudou);
  }, []);

  const valor = useMemo<Ctx>(() => ({ abrir, fechar, toast, tema, definirTema, alternarTema }), [abrir, fechar, toast, tema, definirTema, alternarTema]);

  return (
    <Contexto.Provider value={valor}>
      {children}
      <GuardaFoco />
      {painel && (
        <div
          className={`pl-veu ${saindo ? "sai" : ""} ${painel === "meta" || painel === "revisao" || painel === "rotinaEditar" || painel === "rotina" ? "alto" : ""} ${painel === "rotina" ? "cheio" : ""}`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) fechar();
          }}
        >
          {painel === "comandos" && <Comandos paginas={paginas} fechar={fechar} abrir={abrir} alternarTema={alternarTema} ir={(h) => (fechar(), router.push(h))} />}
          {painel === "rapido" && <Rapido fechar={fechar} toast={toast} dona={dona} />}
          {painel === "fechar" && <FecharDia fechar={fechar} toast={toast} />}
          {painel === "respirar" && <JanelaRespirar fechar={fechar} minutosIniciais={opcoes.minutos} />}
          {painel === "meta" && <NovaMeta fechar={fechar} toast={toast} id={opcoes.id} />}
          {painel === "revisao" && <Revisao fechar={fechar} toast={toast} abrir={abrir} />}
          {painel === "rotina" && opcoes.tipo && <ModoRotina fechar={fechar} toast={toast} tipo={opcoes.tipo} />}
          {painel === "rotinaEditar" && <EditarRotina fechar={fechar} toast={toast} tipo={opcoes.tipo ?? "manha"} />}
        </div>
      )}
      {toastAtual && (
        <div key={toastAtual.id} className={`pl-toast ${toastSai ? "sai" : ""}`} role={toastAtual.erro ? "alert" : "status"} aria-live="polite">
          <span>{toastAtual.texto}</span>
          {toastAtual.acao && (
            <button
              type="button"
              onClick={() => {
                toastAtual.acao!.fazer();
                setToast(null);
              }}
            >
              {toastAtual.acao.rotulo}
            </button>
          )}
        </div>
      )}
    </Contexto.Provider>
  );
}
