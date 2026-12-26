"use client";

import { ArrowRight, FileText, Flag, Moon, Plus, Search, StickyNote, Sunrise, SunMoon, Wind } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { type Achado, buscar } from "@/acoes/planner";
import type { OpcoesPainel, Painel } from "@/components/planner/interface";

export type PaginaComando = { href: string; nome: string; grupo: string };

type Item = { chave: string; rotulo: string; sub?: string; kbd?: string; icone: React.ReactNode; fazer: () => void };

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** ⌘K: ir para uma tela, fazer uma ação ou achar demanda, nota ou post. */
export function Comandos({ paginas, fechar, abrir, alternarTema, ir }: { paginas: PaginaComando[]; fechar: () => void; abrir: (p: Exclude<Painel, null>, op?: OpcoesPainel) => void; alternarTema: () => void; ir: (href: string) => void }) {
  const [q, setQ] = useState("");
  const [achados, setAchados] = useState<Achado[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [sel, setSel] = useState(0);
  const lista = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const termo = q.trim();
    if (termo.length < 2) {
      setAchados([]);
      return;
    }
    setBuscando(true);
    const t = window.setTimeout(async () => {
      const r = await buscar(termo).catch(() => []);
      setAchados(r);
      setBuscando(false);
    }, 180);
    return () => clearTimeout(t);
  }, [q]);

  const grupos = useMemo(() => {
    const f = sem(q.trim());
    const acoes: Item[] = [
      { chave: "a-rapido", rotulo: "Adicionar rápido", kbd: "N", icone: <Plus className="pl-ico" strokeWidth={1.8} />, fazer: () => abrir("rapido") },
      { chave: "a-fechar", rotulo: "Fechar o dia", kbd: "⇧⌘D", icone: <Moon className="pl-ico" strokeWidth={1.8} />, fazer: () => abrir("fechar") },
      { chave: "a-respirar", rotulo: "Respirar 1 minuto", icone: <Wind className="pl-ico" strokeWidth={1.8} />, fazer: () => abrir("respirar", { minutos: 1 }) },
      { chave: "a-meta", rotulo: "Nova meta", icone: <Flag className="pl-ico" strokeWidth={1.8} />, fazer: () => abrir("meta") },
      { chave: "a-rot-manha", rotulo: "Editar rotina da manhã", icone: <Sunrise className="pl-ico" strokeWidth={1.8} />, fazer: () => abrir("rotinaEditar", { tipo: "manha" }) },
      { chave: "a-rot-noite", rotulo: "Editar rotina da noite", icone: <Moon className="pl-ico" strokeWidth={1.8} />, fazer: () => abrir("rotinaEditar", { tipo: "noite" }) },
      { chave: "a-tema", rotulo: "Trocar o tema", kbd: "⇧⌘L", icone: <SunMoon className="pl-ico" strokeWidth={1.8} />, fazer: () => (alternarTema(), fechar()) },
    ].filter((a) => !f || sem(a.rotulo).includes(f));
    const telas: Item[] = paginas
      .filter((p) => !f || sem(`${p.nome} ${p.grupo}`).includes(f))
      .slice(0, f ? 8 : 6)
      .map((p) => ({ chave: `p-${p.href}`, rotulo: p.nome, sub: p.grupo, icone: <ArrowRight className="pl-ico" strokeWidth={1.8} />, fazer: () => ir(p.href) }));
    const achou: Item[] = achados.map((a) => ({
      chave: `b-${a.tipo}-${a.id}`,
      rotulo: a.titulo,
      sub: a.sub,
      icone: a.tipo === "nota" ? <StickyNote className="pl-ico" strokeWidth={1.8} /> : <FileText className="pl-ico" strokeWidth={1.8} />,
      fazer: () => ir(a.href),
    }));
    return [
      { nome: "Encontrado", itens: achou },
      { nome: "Ir para", itens: telas },
      { nome: "Fazer", itens: acoes },
    ].filter((g) => g.itens.length);
  }, [q, achados, paginas, abrir, alternarTema, fechar, ir]);
  const todos = grupos.flatMap((g) => g.itens);

  useEffect(() => setSel(0), [q, achados.length]);
  useEffect(() => {
    lista.current?.querySelector<HTMLElement>(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  function tecla(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(todos.length - 1, s + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(0, s - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      todos[sel]?.fazer();
    }
  }

  let i = -1;
  return (
    <div className="pl-pal" role="dialog" aria-modal="true" aria-label="Buscar e comandos">
      <div className="pl-pal-in">
        <Search className="pl-ico" strokeWidth={1.8} aria-hidden />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={tecla}
          placeholder="Buscar demandas, notas e posts, ou ir para uma tela"
          aria-label="Buscar e comandos"
          role="combobox"
          aria-expanded="true"
          aria-controls="pl-comandos-lista"
          aria-activedescendant={todos[sel] ? `pl-cmd-${sel}` : undefined}
        />
        <span className="pl-kbd" style={{ background: "var(--surface-2)", color: "var(--muted)" }}>
          Esc
        </span>
      </div>
      <div className="pl-pal-g" id="pl-comandos-lista" role="listbox" ref={lista}>
        {buscando && achados.length === 0 && <p className="pl-label">Procurando…</p>}
        {!buscando && q.trim().length >= 2 && todos.length === 0 && <p className="pl-vazio px-2.5 py-3">Nada com “{q.trim()}”.</p>}
        {grupos.map((g) => (
          <div key={g.nome} role="group" aria-label={g.nome}>
            <span className="pl-label">{g.nome}</span>
            {g.itens.map((it) => {
              i++;
              const n = i;
              return (
                <button key={it.chave} id={`pl-cmd-${n}`} data-i={n} type="button" role="option" aria-selected={sel === n} className="pl-pal-i" onMouseEnter={() => setSel(n)} onClick={it.fazer}>
                  {it.icone}
                  <span className="min-w-0 truncate">{it.rotulo}</span>
                  {it.kbd ? <span className="pl-kbd">{it.kbd}</span> : it.sub ? <span className="pl-m">{it.sub}</span> : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
