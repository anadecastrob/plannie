"use client";

import { BookOpen, CalendarDays, FileText, Flag, HeartPulse, House, Image as IconeImagem, Inbox, LayoutGrid, LogOut, Menu as IconeMenu, MessageSquare, Monitor, Moon, Mountain, PanelLeftClose, PanelLeftOpen, Plus, Search, SlidersHorizontal, Sun, Target, Users, Wallet, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { usePlanner } from "@/components/planner/interface";

/**
 * Moldura da Central: menu lateral em grupos (264 px em tela larga, 280 na
 * ultra) e, no celular, topo + barra de baixo com Hoje, Agenda, +, Precisa e
 * Mais (folha com todas as páginas, nos mesmos grupos).
 */

const ICONES = {
  hoje: House,
  calendario: CalendarDays,
  planos: Mountain,
  notas: FileText,
  financas: Wallet,
  biblioteca: BookOpen,
  saude: HeartPulse,
  pixels: LayoutGrid,
  quadro: IconeImagem,
  precisa: Flag,
  entrada: Inbox,
  equipe: Users,
  conteudo: MessageSquare,
  marketing: Target,
  ajustes: SlidersHorizontal,
  ferramenta: Wrench,
} as const;

export type ItemMenu = {
  href: string;
  nome: string;
  icone?: keyof typeof ICONES;
  /** Áreas: bolinha colorida no lugar do ícone. */
  cor?: string;
  conta?: number;
  quente?: boolean;
  /** Outros endereços que também acendem este item. */
  tambem?: string[];
  /** Páginas dentro de `tambem` que são de outro item. */
  menos?: string[];
};
export type GrupoMenu = { nome?: string; separado?: boolean; itens: ItemMenu[] };
type Props = { usuario: string; grupos: GrupoMenu[]; sair: () => Promise<void> };

const dentro = (caminho: string, href: string) => caminho === href || caminho.startsWith(`${href}/`);
const ativo = (caminho: string, i: Pick<ItemMenu, "href" | "tambem" | "menos">) => !i.menos?.some((t) => dentro(caminho, t)) && (i.href === "/" ? caminho === "/" : dentro(caminho, i.href) || !!i.tambem?.some((t) => dentro(caminho, t)));

export function Logo() {
  return (
    <span className="pl-logo" aria-label="central">
      central
      <i aria-hidden />
    </span>
  );
}

function SeletorTema() {
  const { tema, definirTema } = usePlanner();
  const op = [
    { id: "sistema", nome: "Igual ao computador", Icone: Monitor },
    { id: "claro", nome: "Claro", Icone: Sun },
    { id: "escuro", nome: "Escuro", Icone: Moon },
  ] as const;
  return (
    <div className="pl-seg" role="radiogroup" aria-label="Tema (⇧⌘L troca)">
      {op.map(({ id, nome, Icone }) => (
        <button key={id} type="button" role="radio" aria-checked={tema === id} aria-label={nome} title={nome} onClick={() => definirTema(id)} style={{ minWidth: 30, padding: "0 7px" }}>
          <Icone size={16} strokeWidth={1.8} />
        </button>
      ))}
    </div>
  );
}

/**
 * Menu recolhido: só os ícones, para a página ganhar largura. Fica guardado no navegador; o script do <head> aplica antes de
 * desenhar, então não pisca. Atalho: ⌘\ (Ctrl+\ no Windows).
 */
function useRecolhido() {
  const [recolhido, setRecolhido] = useState(false);
  useEffect(() => setRecolhido(document.documentElement.dataset.menu === "recolhido"), []);
  const alternar = useCallback(() => {
    setRecolhido((r) => {
      const novo = !r;
      document.documentElement.dataset.menu = novo ? "recolhido" : "aberto";
      try {
        localStorage.setItem("garimpo:menu", novo ? "recolhido" : "aberto");
      } catch {}
      return novo;
    });
  }, []);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault();
        alternar();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [alternar]);
  return [recolhido, alternar] as const;
}

function IconeItem({ i }: { i: ItemMenu }) {
  if (i.cor) return <span className="pl-dot" style={{ background: i.cor, margin: "0 5.5px" }} aria-hidden />;
  const I = ICONES[i.icone ?? "ferramenta"];
  return <I size={20} strokeWidth={1.8} className="pl-ico" aria-hidden />;
}

function Navegacao({ grupos, caminho, recolhido = false }: { grupos: GrupoMenu[]; caminho: string; recolhido?: boolean }) {
  return (
    <nav className="pl-nav" aria-label="Principal">
      {grupos.map((g, n) => (
        <div key={g.nome ?? n}>
          {g.separado && <div className="pl-nav-r" aria-hidden />}
          {g.nome && <div className="pl-nav-t pl-label">{g.nome}</div>}
          {g.itens.map((i) => (
            <Link key={i.href} href={i.href} aria-current={ativo(caminho, i) ? "page" : undefined} title={recolhido ? (i.conta ? `${i.nome} (${i.conta})` : i.nome) : undefined}>
              <IconeItem i={i} />
              <span className="pl-nav-nome">{i.nome}</span>
              {i.conta ? <span className={`pl-n ${i.quente ? "hot" : ""}`}>{i.conta}</span> : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

function Rodape({ usuario, sair }: Pick<Props, "usuario" | "sair">) {
  return (
    <div className="pl-side-foot">
      <SeletorTema />
      <form action={sair} className="ml-auto flex items-center gap-2">
        <span className="pl-ava" title={usuario} aria-label={usuario}>
          {usuario.trim()[0]?.toUpperCase() ?? "A"}
        </span>
        <button type="submit" className="pl-go" aria-label="Sair" title="Sair">
          <LogOut size={15} strokeWidth={1.8} />
        </button>
      </form>
    </div>
  );
}

/** Celular: folha com todas as páginas. Esc, toque fora ou trocar de página fecha. */
function FolhaMais({ p, caminho, fechar }: { p: Props; caminho: string; fechar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", tecla);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = "";
    };
  }, [fechar]);
  return (
    <div className="pl-veu pl-veu-b lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && fechar()}>
      <div className="pl-pal pl-pal-mais" role="dialog" aria-modal="true" aria-label="Todas as páginas">
        <button type="button" className="pl-pux" aria-label="Fechar" onClick={fechar} />
        {p.grupos.map((g, n) => (
          <div key={g.nome ?? n}>
            {g.nome && <div className="pl-label">{g.nome}</div>}
            <div className={`pl-ms ${g.separado ? "sep" : ""}`}>
              {g.itens.map((i) => (
                <Link key={i.href} href={i.href} aria-current={ativo(caminho, i) ? "page" : undefined} onClick={fechar}>
                  <IconeItem i={i} />
                  <span className="min-w-0 flex-1">{i.nome}</span>
                  {i.conta ? <span className="pl-ms-n">{i.conta}</span> : null}
                </Link>
              ))}
            </div>
          </div>
        ))}
        <Rodape usuario={p.usuario} sair={p.sair} />
      </div>
    </div>
  );
}

export function Moldura(p: Props) {
  const caminho = usePathname();
  const { abrir, alternarTema, tema } = usePlanner();
  const [mais, setMais] = useState(false);
  const [recolhido, alternarMenu] = useRecolhido();
  useEffect(() => setMais(false), [caminho]);
  const tab = (href: string, nome: string, icone: React.ReactNode) => (
    <Link href={href} aria-current={ativo(caminho, { href }) ? "page" : undefined}>
      {icone}
      {nome}
    </Link>
  );
  const nosTabs = ["/", "/calendario", "/precisa"].some((h) => ativo(caminho, { href: h }));

  return (
    <>
      <a href="#conteudo" className="pl-pular">
        Pular para o conteúdo
      </a>
      <aside className="pl-side" aria-label="Menu">
        <div className="pl-side-topo">
          <Link href="/" aria-label="Hoje" className="pl-logo-l">
            <Logo />
          </Link>
          <button type="button" className="pl-recolher" aria-label={recolhido ? "Abrir o menu" : "Recolher o menu"} aria-expanded={!recolhido} title={`${recolhido ? "Abrir" : "Recolher"} o menu (⌘\\)`} onClick={alternarMenu}>
            {recolhido ? <PanelLeftOpen size={18} strokeWidth={1.8} /> : <PanelLeftClose size={18} strokeWidth={1.8} />}
          </button>
        </div>
        <div className="pl-acts">
          <button type="button" className="btn btn-acao" style={{ flex: 1 }} onClick={() => abrir("rapido")} aria-label="Adicionar (N)" title={recolhido ? "Adicionar (N)" : undefined}>
            <Plus size={18} strokeWidth={2} />
            <span className="pl-acts-t">Adicionar</span> <span className="pl-kbd">N</span>
          </button>
          <button type="button" className="btn btn-linha" aria-label="Buscar e comandos (⌘K)" title={recolhido ? "Buscar (⌘K)" : undefined} onClick={() => abrir("comandos")}>
            <Search size={17} strokeWidth={1.8} />
            <span className="pl-kbd">⌘K</span>
          </button>
        </div>
        <Navegacao grupos={p.grupos} caminho={caminho} recolhido={recolhido} />
        <Rodape usuario={p.usuario} sair={p.sair} />
      </aside>

      {/* celular e tablet */}
      <div className="pl-mtop">
        <Link href="/" aria-label="Hoje">
          <Logo />
        </Link>
        <div className="pl-r">
          <button type="button" className="pl-icob" aria-label="Buscar e comandos" onClick={() => abrir("comandos")}>
            <Search size={18} strokeWidth={1.8} />
          </button>
          <button type="button" className="pl-icob" aria-label="Trocar o tema" onClick={alternarTema}>
            {tema === "escuro" ? <Sun size={18} strokeWidth={1.8} /> : <Moon size={18} strokeWidth={1.8} />}
          </button>
        </div>
      </div>
      <nav className="pl-tabbar" aria-label="Atalhos">
        {tab("/", "Hoje", <House size={22} strokeWidth={1.8} />)}
        {tab("/calendario", "Agenda", <CalendarDays size={22} strokeWidth={1.8} />)}
        <button type="button" className="pl-fab" aria-label={caminho === "/quadro" ? "Pôr no quadro" : "Adicionar"} onClick={() => (caminho === "/quadro" ? window.dispatchEvent(new Event("planner:quadro-mais")) : abrir("rapido"))}>
          <Plus size={24} strokeWidth={2} />
        </button>
        {tab("/precisa", "Precisa", <Flag size={22} strokeWidth={1.8} />)}
        <button type="button" className="pl-tb-m" aria-expanded={mais} aria-haspopup="dialog" data-ativo={!nosTabs || undefined} onClick={() => setMais(true)}>
          <IconeMenu size={22} strokeWidth={1.8} />
          Mais
        </button>
      </nav>
      {mais && <FolhaMais p={p} caminho={caminho} fechar={() => setMais(false)} />}
    </>
  );
}
