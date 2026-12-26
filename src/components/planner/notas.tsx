"use client";

import { Archive, ArchiveRestore, ArrowLeft, List, ListChecks, Pin, PinOff, Plus, Search, SquareCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { apagarNota, arquivarNota, fixarNota, notaViraTarefa, salvarNota, type RetornoNota } from "@/acoes/notas";
import { Janela } from "@/components/planner/janela";
import { usePlanner } from "@/components/planner/interface";
import { paraHtml, paraTexto } from "@/components/planner/nota-texto";
import { AREAS, corArea, nomeArea } from "@/lib/central-tipos";
import type { NotaTela } from "@/lib/notas";

/**
 * Notas: lista e editor. Salva sozinho 800 ms depois da última tecla; o que
 * ainda não chegou ao servidor fica guardado neste navegador até chegar.
 */

type Item = NotaTela & { chave: string; nova?: boolean; versao: number };
type Mudanca = { titulo: string; texto: string; area: string | null };
type Rascunho = Mudanca & { base: string; nova?: boolean };

const PREFIXO = "planner:nota:";
const SEM_REDE: RetornoNota = { ok: false, mensagem: "Sem conexão. Tente de novo." };
const semMarca = (t: string) =>
  t
    .replace(/\*\*/g, "")
    .replace(/^\s*(?:- )?\[[ x]\]\s*/gim, "")
    .replace(/^\s*- /gm, "")
    .replace(/([:;,.])?\n+/g, (_, p) => (p ? `${p} ` : " · "))
    .trim();
const baixa = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const SP = "America/Sao_Paulo";
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: SP });
const diaDe = (iso: string | Date) => new Date(iso).toLocaleDateString("en-CA", { timeZone: SP });
function quando(iso: string, hoje: string) {
  const dia = diaDe(iso);
  if (dia === hoje) return `hoje, ${hora(iso)}`;
  const dif = Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${dia}T12:00:00Z`)) / 86_400_000);
  if (dif === 1) return "ontem";
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: SP, day: "numeric", month: "short", ...(dia.slice(0, 4) !== hoje.slice(0, 4) ? { year: "numeric" } : {}) }).replace(/\./g, "");
}
/** Nota começada e deixada em branco: não fica na lista. */
const vazia = (i: Item) => !!i.nova && !i.titulo && !i.texto;
const guardar = (id: string, r: Rascunho | null) => {
  try {
    if (r) localStorage.setItem(PREFIXO + id, JSON.stringify(r));
    else localStorage.removeItem(PREFIXO + id);
  } catch {
    /* navegador sem espaço ou privado: segue só com a tela */
  }
};

export function Notas({ notas, abrir, nova, hoje }: { notas: NotaTela[]; abrir: string | null; nova: boolean; hoje: string }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [itens, setItens] = useState<Item[]>(() => notas.map((n) => ({ ...n, chave: n.id, versao: 0 })));
  const [sel, setSel] = useState<string | null>(abrir && notas.some((n) => n.id === abrir) ? abrir : null);
  const [aberta, setAberta] = useState(!!abrir);
  const [filtro, setFiltro] = useState("todas");
  const [busca, setBusca] = useState("");
  const [estado, setEstado] = useState<Record<string, "salvando" | "erro">>({});
  const [apagando, setApagando] = useState(false);
  const itensRef = useRef(itens);
  itensRef.current = itens;
  const pend = useRef(new Map<string, Mudanca>());
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const relogio = useRef<number | undefined>(undefined);
  const titulo = useRef<HTMLTextAreaElement>(null);
  const focar = useRef<string | null>(null);
  const comecou = useRef(false);
  /** Salvas nesta visita: uma lista mais velha do servidor não as tira da tela. */
  const salvas = useRef(new Set<string>());

  const trocar = useCallback((chave: string, f: (i: Item) => Item) => setItens((l) => l.map((i) => (i.chave === chave ? f(i) : i))), []);

  /** Manda tudo que falta, uma nota por vez, na ordem. */
  const enviar = useCallback(() => {
    window.clearTimeout(relogio.current);
    fila.current = fila.current.then(async () => {
      for (const [chave, d] of [...pend.current]) {
        const it = itensRef.current.find((i) => i.chave === chave);
        if (!it) {
          pend.current.delete(chave);
          continue;
        }
        const r = await salvarNota(it.id, d, !!it.nova).catch(() => SEM_REDE);
        if (!r.ok) {
          setEstado((e) => ({ ...e, [chave]: "erro" }));
          if (r.mensagem !== SEM_REDE.mensagem) toast(r.mensagem, { erro: true });
          continue;
        }
        const em = r.em ?? new Date().toISOString();
        const id = r.id ?? it.id;
        if (id !== it.id) guardar(it.id, null);
        salvas.current.add(chave);
        itensRef.current = itensRef.current.map((i) => (i.chave === chave ? { ...i, id, em, nova: false } : i));
        trocar(chave, (i) => ({ ...i, id, em, nova: false }));
        if (pend.current.get(chave) === d) {
          pend.current.delete(chave);
          guardar(id, null);
          setEstado(({ [chave]: _, ...e }) => e);
        } else guardar(id, { ...pend.current.get(chave)!, base: em });
      }
    });
    return fila.current;
  }, [toast, trocar]);

  const mudar = useCallback(
    (chave: string, d: Partial<Mudanca>) => {
      const it = itensRef.current.find((i) => i.chave === chave);
      if (!it) return;
      const m = { titulo: it.titulo, texto: it.texto, area: it.area, ...d };
      if (m.titulo === it.titulo && m.texto === it.texto && m.area === it.area) return;
      pend.current.set(chave, m);
      itensRef.current = itensRef.current.map((i) => (i.chave === chave ? { ...i, ...m } : i));
      trocar(chave, (i) => ({ ...i, ...m }));
      guardar(it.id, { ...m, base: it.em, nova: it.nova });
      setEstado((e) => ({ ...e, [chave]: "salvando" }));
      window.clearTimeout(relogio.current);
      relogio.current = window.setTimeout(enviar, 800);
    },
    [enviar, trocar],
  );

  const criar = useCallback(() => {
    void enviar();
    const id = crypto.randomUUID();
    const n: Item = { id, chave: id, nova: true, versao: 0, daEntrada: false, titulo: "", texto: "", area: "Pessoal", fixada: false, arquivada: false, demandaId: null, em: new Date().toISOString() };
    itensRef.current = [n, ...itensRef.current.filter((i) => !vazia(i))];
    setItens((l) => [n, ...l.filter((i) => !vazia(i))]);
    setFiltro("todas");
    setBusca("");
    setSel(id);
    setAberta(true);
    focar.current = id;
  }, [enviar]);

  // o que veio do servidor entra na lista sem passar por cima do que ainda não foi salvo
  useEffect(() => {
    setItens((l) => {
      const porId = new Map(notas.map((n) => [n.id, n]));
      const fica = l
        .filter((i) => i.nova || salvas.current.has(i.chave) || pend.current.has(i.chave) || porId.has(i.id) || i.id.startsWith("e:"))
        .map((i) => {
          const n = porId.get(i.id);
          if (!n || pend.current.has(i.chave) || n.em < i.em) return i;
          return n.em === i.em ? { ...i, fixada: n.fixada, arquivada: n.arquivada, demandaId: n.demandaId } : { ...n, chave: i.chave, versao: i.versao + 1 };
        });
      const tem = new Set(fica.map((i) => i.id));
      return [...fica, ...notas.filter((n) => !tem.has(n.id)).map((n) => ({ ...n, chave: n.id, versao: 0 }))];
    });
  }, [notas]);

  // rascunhos que ficaram neste navegador (rede caiu, aba fechada no meio)
  useEffect(() => {
    let achou = 0;
    try {
      for (const k of Object.keys(localStorage).filter((x) => x.startsWith(PREFIXO))) {
        const id = k.slice(PREFIXO.length);
        const r = JSON.parse(localStorage.getItem(k) ?? "null") as Rascunho | null;
        if (!r) continue;
        const it = itensRef.current.find((i) => i.id === id);
        const m: Mudanca = { titulo: r.titulo, texto: r.texto, area: r.area };
        if (it && it.em === r.base) {
          pend.current.set(it.chave, m);
          const v = { ...it, ...m, versao: it.versao + 1 };
          itensRef.current = itensRef.current.map((i) => (i.chave === it.chave ? v : i));
        } else if (!it || it.texto !== r.texto || it.titulo !== r.titulo) {
          // a nota mudou em outro lugar (ou nunca chegou a ser criada): vira uma nota à parte, nada some
          const novoId = !it && r.nova ? id : crypto.randomUUID();
          const copia: Mudanca = it ? { ...m, titulo: `${r.titulo || "Nota"} (rascunho recuperado)`.slice(0, 200) } : m;
          itensRef.current = [{ id: novoId, chave: novoId, nova: true, versao: 0, daEntrada: false, fixada: false, arquivada: false, demandaId: null, em: new Date().toISOString(), ...copia }, ...itensRef.current];
          pend.current.set(novoId, copia);
          if (novoId !== id) {
            guardar(novoId, { ...copia, base: "", nova: true });
            guardar(id, null);
          }
        } else {
          guardar(id, null);
          continue;
        }
        achou++;
      }
    } catch {
      /* sem acesso ao navegador: nada a recuperar */
    }
    if (achou) {
      setItens(itensRef.current);
      toast(achou === 1 ? "Recuperei uma nota que não tinha sido salva." : `Recuperei ${achou} notas que não tinham sido salvas.`);
      void enviar();
    }
    router.refresh(); // voltar pelo navegador pode trazer uma cópia antiga da página
    if (nova && !comecou.current) {
      comecou.current = true;
      window.history.replaceState(null, "", "/notas");
      criar();
    }
    const sair = (e: BeforeUnloadEvent) => {
      if (pend.current.size) e.preventDefault();
    };
    const sumiu = () => document.visibilityState === "hidden" && pend.current.size && void enviar();
    const voltou = () => pend.current.size && void enviar();
    window.addEventListener("beforeunload", sair);
    document.addEventListener("visibilitychange", sumiu);
    window.addEventListener("online", voltou);
    return () => {
      window.removeEventListener("beforeunload", sair);
      document.removeEventListener("visibilitychange", sumiu);
      window.removeEventListener("online", voltou);
      if (pend.current.size) void enviar();
    };
    // só ao abrir a página
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const temArquivada = itens.some((i) => i.arquivada);
  const lista = useMemo(() => {
    const b = baixa(busca.trim());
    return itens
      .filter((i) => (filtro === "arquivadas" ? i.arquivada : !i.arquivada && (filtro === "todas" || (filtro === "fixadas" ? i.fixada : i.area === filtro))))
      .filter((i) => !b || baixa(`${i.titulo} ${semMarca(i.texto)}`).includes(b))
      .sort((a, z) => Number(z.fixada) - Number(a.fixada) || (a.em < z.em ? 1 : -1));
  }, [itens, filtro, busca]);
  const atual = itens.find((i) => i.chave === sel) ?? lista[0] ?? null;
  const chaveAtual = atual?.chave;

  useEffect(() => {
    if (focar.current && focar.current === chaveAtual && titulo.current) {
      focar.current = null;
      titulo.current.focus();
    }
  }, [chaveAtual]);
  useEffect(() => {
    if (atual && !atual.nova && (sel || aberta)) window.history.replaceState(null, "", `/notas?n=${encodeURIComponent(atual.id)}`);
  }, [atual, sel, aberta]);

  const escolher = (chave: string) => {
    if (pend.current.size) void enviar();
    setItens((l) => l.filter((i) => i.chave === chave || !vazia(i)));
    setSel(chave);
    setAberta(true);
  };

  /** Fixar, arquivar e virar tarefa esperam a nota estar salva. */
  const agir = async (it: Item, f: (id: string) => Promise<RetornoNota>, depois: (r: RetornoNota) => void) => {
    if (pend.current.size) await enviar();
    const agora = itensRef.current.find((i) => i.chave === it.chave);
    if (!agora || agora.nova) return toast(pend.current.has(it.chave) ? "A nota ainda não foi salva." : "Escreva algo na nota antes.", { erro: true });
    const r = await f(agora.id).catch(() => SEM_REDE);
    if (!r.ok) return toast(r.mensagem, { erro: true });
    depois(r);
  };
  const fixar = (it: Item) =>
    agir(it, (id) => fixarNota(id, !it.fixada), (r) => {
      trocar(it.chave, (i) => ({ ...i, id: r.id ?? i.id, fixada: !it.fixada }));
      toast(r.mensagem);
    });
  const arquivar = (it: Item, sim: boolean) =>
    agir(it, (id) => arquivarNota(id, sim), (r) => {
      trocar(it.chave, (i) => ({ ...i, id: r.id ?? i.id, arquivada: sim, fixada: sim ? false : i.fixada }));
      if (sim) {
        setSel(null);
        setAberta(false);
      }
      toast(r.mensagem, sim ? { acao: { rotulo: "Desfazer", fazer: () => void arquivar({ ...it, id: r.id ?? it.id }, false) } } : undefined);
    });
  const virarTarefa = (it: Item) =>
    agir(it, notaViraTarefa, (r) => {
      trocar(it.chave, (i) => ({ ...i, id: r.id ?? i.id, demandaId: r.demandaId ?? null }));
      toast(r.mensagem, r.demandaId ? { acao: { rotulo: "Abrir", fazer: () => router.push(`/demandas/${r.demandaId}`) } } : undefined);
    });
  const apagar = async (it: Item) => {
    setApagando(false);
    pend.current.delete(it.chave);
    await fila.current;
    const agora = itensRef.current.find((i) => i.chave === it.chave) ?? it;
    const r = agora.nova ? { ok: true, mensagem: "Nota apagada." } : await apagarNota(agora.id).catch(() => SEM_REDE);
    toast(r.mensagem, { erro: !r.ok });
    if (!r.ok) return;
    guardar(agora.id, null);
    setItens((l) => l.filter((i) => i.chave !== it.chave));
    setSel(null);
    setAberta(false);
    window.history.replaceState(null, "", "/notas");
  };

  const filtros: { id: string; nome: string; cor?: string }[] = [
    { id: "todas", nome: "Todas" },
    { id: "fixadas", nome: "Fixadas" },
    ...AREAS.map((a) => ({ id: a.id, nome: nomeArea(a.id), cor: a.cor })),
    ...(temArquivada || filtro === "arquivadas" ? [{ id: "arquivadas", nome: "Arquivadas" }] : []),
  ];
  const st = atual ? estado[atual.chave] : undefined;

  return (
    <>
      <header className="pl-top">
        <div>
          <h1>Notas</h1>
          <div className="pl-sub">Só você lê. Os agentes podem criar uma nota, mas não abrir.</div>
        </div>
        <div className="pl-r">
          <button type="button" className="btn btn-acao" onClick={criar}>
            <Plus size={16} strokeWidth={2} /> Nota
          </button>
        </div>
      </header>
      <div className="pl-nt-f">
        <label className="pl-nt-bs">
          <Search size={17} strokeWidth={1.8} aria-hidden />
          <input type="search" placeholder="Buscar nas notas" aria-label="Buscar nas notas" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <div className="pl-fil" role="group" aria-label="Filtro">
          {filtros.map((f) => (
            <button key={f.id} type="button" className="pl-fl" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
              {f.cor && <span className="ponto-area" style={{ background: f.cor }} />}
              {f.nome}
            </button>
          ))}
        </div>
      </div>
      <div className="pl-grid pl-gN">
        <div className="pl-s5 pl-l7 pl-u8 pl-nts">
          {lista.length === 0 && (
            <div className="pl-nt-v pl-card">
              <p className="pl-vazio">{busca ? "Nada com essa palavra. Tente outra ou limpe a busca." : filtro === "todas" ? "Nenhuma nota ainda. Escreva a primeira no botão Nota." : filtro === "fixadas" ? "Fixe uma nota para ela ficar aqui e no Hoje." : "Nenhuma nota aqui."}</p>
            </div>
          )}
          {lista.map((n) => {
            const x = semMarca(n.texto);
            return (
              <button key={n.chave} type="button" className="pl-nt" aria-current={n.chave === chaveAtual} onClick={() => escolher(n.chave)}>
                <span className="pl-nt-h">
                  <b className={n.titulo ? "" : "st"}>{n.titulo || x.slice(0, 220) || "Nota nova"}</b>
                  {n.fixada && <Pin size={15} strokeWidth={1.8} aria-label="fixada no Hoje" />}
                </span>
                {n.titulo && x && <span className="pl-nt-x">{x.slice(0, 260)}</span>}
                <span className="pl-nt-m">
                  <span className="ponto-area" style={{ background: corArea(n.area) }} />
                  {n.area ? nomeArea(n.area) : "Sem área"} · {quando(n.em, hoje)}
                  {n.daEntrada ? " · da Entrada" : ""}
                </span>
              </button>
            );
          })}
        </div>

        {atual && (
          <section className={`pl-card pl-s7 pl-l5 pl-u4 pl-na ${aberta ? "aberta" : ""}`} aria-label="Nota aberta">
            <div className="pl-na-b">
              <button
                type="button"
                className="pl-icm pl-so-m"
                aria-label="Voltar para a lista"
                onClick={() => {
                  if (pend.current.size) void enviar();
                  setAberta(false);
                }}
              >
                <ArrowLeft size={18} strokeWidth={1.8} />
              </button>
              <select aria-label="Área da nota" value={atual.area ?? ""} onChange={(e) => mudar(atual.chave, { area: e.target.value || null })}>
                <option value="">Sem área</option>
                {AREAS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {nomeArea(a.id)}
                  </option>
                ))}
              </select>
              <span className={`pl-na-s ${st === "erro" ? "erro" : ""}`} role="status">
                {st === "erro" ? "Não salvou" : st === "salvando" ? "Salvando…" : atual.nova ? "" : `Salvo ${diaDe(atual.em) === hoje ? `às ${hora(atual.em)}` : quando(atual.em, hoje)}`}
              </span>
              {st === "erro" && (
                <button type="button" className="btn btn-linha btn-sm" onClick={() => void enviar()}>
                  Tentar de novo
                </button>
              )}
              <span className="pl-na-a">
                {!atual.arquivada && <Botao nome={atual.fixada ? "Tirar do Hoje" : "Fixar no Hoje"} ligado={atual.fixada} fazer={() => void fixar(atual)} icone={atual.fixada ? <PinOff size={17} strokeWidth={1.8} /> : <Pin size={17} strokeWidth={1.8} />} />}
                {!atual.demandaId && <Botao nome="Virar tarefa (só o título vai)" fazer={() => void virarTarefa(atual)} icone={<ListChecks size={17} strokeWidth={1.8} />} />}
                <Botao nome={atual.arquivada ? "Tirar do arquivo" : "Arquivar"} fazer={() => void arquivar(atual, !atual.arquivada)} icone={atual.arquivada ? <ArchiveRestore size={17} strokeWidth={1.8} /> : <Archive size={17} strokeWidth={1.8} />} />
                <Botao nome="Apagar" fazer={() => setApagando(true)} icone={<Trash2 size={17} strokeWidth={1.8} />} />
              </span>
            </div>
            <div className="pl-na-t">
              <textarea
                key={`t${atual.chave}.${atual.versao}`}
                ref={titulo}
                className="pl-na-ti"
                rows={1}
                maxLength={200}
                placeholder="Título"
                aria-label="Título da nota"
                defaultValue={atual.titulo}
                onChange={(e) => mudar(atual.chave, { titulo: e.target.value.replace(/\n/g, " ") })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  document.querySelector<HTMLElement>(".pl-na-x")?.focus();
                }}
              />
              <Editor key={`x${atual.chave}.${atual.versao}`} chave={atual.chave} inicial={atual.texto} mudar={mudar} />
            </div>
            <div className="pl-na-f">
              <Formatos />
              {atual.demandaId ? (
                <Link href={`/demandas/${atual.demandaId}`} className="pl-link">
                  Ver a tarefa
                </Link>
              ) : (
                atual.daEntrada && <span className="pl-muted">veio da Entrada</span>
              )}
            </div>
          </section>
        )}
      </div>
      {apagando && atual && (
        <Janela
          titulo="Apagar esta nota?"
          sub="Não dá para desfazer. Se quiser só tirar da lista, arquive."
          fechar={() => setApagando(false)}
          largura={440}
          rodape={(sair) => (
            <>
              <button type="button" className="btn btn-linha" onClick={sair} autoFocus>
                Cancelar
              </button>
              <button type="button" className="btn btn-perigo" onClick={() => void apagar(atual)}>
                Apagar
              </button>
            </>
          )}
        >
          <p style={{ overflowWrap: "anywhere" }}>{atual.titulo || semMarca(atual.texto).slice(0, 140) || "Nota sem texto"}</p>
        </Janela>
      )}
    </>
  );
}

function Botao({ nome, icone, fazer, ligado }: { nome: string; icone: React.ReactNode; fazer: () => void; ligado?: boolean }) {
  return (
    <button type="button" className="pl-icm" aria-label={nome} title={nome} aria-pressed={ligado} onClick={fazer}>
      {icone}
    </button>
  );
}

const itemAtual = () => {
  const n = window.getSelection()?.anchorNode;
  return ((n instanceof Element ? n : n?.parentElement)?.closest(".pl-na-x li") ?? null) as HTMLElement | null;
};
const avisar = () => document.querySelector(".pl-na-x")?.dispatchEvent(new Event("input", { bubbles: true }));

function lista(caixas: boolean) {
  const x = document.querySelector<HTMLElement>(".pl-na-x");
  if (!x) return;
  if (!x.contains(window.getSelection()?.anchorNode ?? null)) x.focus();
  const ul = itemAtual()?.closest("ul");
  if (ul && ul.classList.contains("tk") !== caixas) ul.classList.toggle("tk", caixas); // troca o tipo da lista
  else {
    const antes = new Set(x.querySelectorAll("li"));
    document.execCommand("insertUnorderedList");
    const li = itemAtual();
    let nova = li?.closest("ul");
    if (li && nova && nova.classList.contains("tk") !== caixas && [...nova.children].some((c) => antes.has(c as HTMLLIElement))) {
      // o navegador juntou com a lista de cima, que é de outro tipo: separa
      const outra = document.createElement("ul");
      const s = window.getSelection();
      const [no, onde] = [s?.anchorNode, s?.anchorOffset ?? 0];
      for (let c: Element | null = li; c; ) {
        const prox: Element | null = c.nextElementSibling;
        outra.append(c);
        c = prox;
      }
      nova.after(outra);
      nova = outra;
      if (no) s?.collapse(no, onde);
    }
    if (nova) nova.classList.toggle("tk", caixas);
  }
  avisar();
}

function Formatos() {
  const b = (nome: string, icone: React.ReactNode, fazer: () => void) => (
    <button type="button" aria-label={nome} title={nome} onMouseDown={(e) => e.preventDefault()} onClick={fazer}>
      {icone}
    </button>
  );
  return (
    <div className="pl-seg" role="group" aria-label="Formato">
      {b("Negrito", <b>N</b>, () => {
        document.execCommand("bold");
        avisar();
      })}
      {b("Lista", <List size={16} strokeWidth={1.8} />, () => lista(false))}
      {b("Caixa de marcar (⌘Enter marca)", <SquareCheck size={16} strokeWidth={1.8} />, () => lista(true))}
    </div>
  );
}

/** Área de texto. O React só monta; daí em diante quem manda é o navegador. */
const Editor = memo(
  function Editor({ chave, inicial, mudar }: { chave: string; inicial: string; mudar: (chave: string, d: Partial<Mudanca>) => void }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
      if (ref.current) ref.current.innerHTML = paraHtml(inicial);
      document.execCommand("defaultParagraphSeparator", false, "p");
      document.execCommand("styleWithCSS", false, "false");
      // só ao abrir a nota: depois o texto é o da tela
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const ler = () => {
      const x = ref.current;
      if (!x) return;
      const li = itemAtual();
      if (li?.hasAttribute("data-ok") && !li.textContent) li.removeAttribute("data-ok"); // Enter num item marcado começa um desmarcado
      const t = paraTexto(x);
      if (!t && !x.querySelector("li") && x.childNodes.length <= 1) {
        const so = x.firstElementChild;
        if (!so || so.tagName === "BR" || !so.textContent) x.innerHTML = "";
      }
      mudar(chave, { texto: t });
    };
    const marcar = (li: HTMLElement) => {
      li.toggleAttribute("data-ok");
      ler();
    };
    return (
      <div
        ref={ref}
        className="pl-na-x"
        contentEditable
        suppressContentEditableWarning
        spellCheck
        role="textbox"
        aria-multiline="true"
        aria-label="Texto da nota"
        data-ph="Escreva aqui"
        onInput={ler}
        onClick={(e) => {
          const li = (e.target as HTMLElement).closest<HTMLElement>(".tk li");
          if (li && e.clientX - li.getBoundingClientRect().left < 26) marcar(li);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
          const li = itemAtual();
          if (li?.closest(".tk")) {
            e.preventDefault();
            marcar(li);
          }
        }}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
        onDrop={(e) => e.preventDefault()}
      />
    );
  },
  (a, b) => a.chave === b.chave && a.mudar === b.mudar,
);
