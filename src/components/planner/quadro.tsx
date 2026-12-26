"use client";

import { ArrowUpToLine, ChevronLeft, ChevronRight, Expand, ImagePlus, RotateCcw, RotateCw, Trash2, Type, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { apagarItem, criarFrase, editarItem, paraFrente, renovarQuadro } from "@/acoes/quadro";
import { usePlanner } from "@/components/planner/interface";
import { Janela } from "@/components/planner/janela";
import { TONS, type Tom } from "@/lib/planner-tipos";

export type Item = {
  id: string;
  tipo: "imagem" | "frase";
  texto: string | null;
  legenda: string | null;
  tom: string | null;
  x: number;
  y: number;
  largura: number;
  rotacao: number;
  z: number;
  proporcao: number;
  mini: string | null;
  inteira: string | null;
  novo?: boolean;
};
type Envio = { id: string; nome: string; progresso: number; x: number; y: number };

const TAMANHOS = { P: 14, M: 22, G: 32 } as const;
const LIMITE = 10 * 1024 * 1024;
const celular = () => window.matchMedia("(max-width: 760px)").matches;
const limitar = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/**
 * Quadro de visão: imagens e frases soltas que a dona arrasta para onde quiser
 * (movimentos 32 a 34). No celular vira duas colunas, sem arrastar livre.
 */
export function Quadro({ inicial }: { inicial: Item[] }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [itens, setItens] = useState<Item[]>(inicial);
  const [sel, setSel] = useState<string | null>(null);
  const [pega, setPega] = useState<string | null>(null);
  const [soltando, setSoltando] = useState(false);
  const [envios, setEnvios] = useState<Envio[]>([]);
  const [cheia, setCheia] = useState<{ indice: number | null } | null>(null);
  const [frase, setFrase] = useState(false);
  const [legenda, setLegenda] = useState<Item | null>(null);
  const [mais, setMais] = useState(false);
  const quadro = useRef<HTMLDivElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const apagar = useRef(new Map<string, number>());
  const salvarTeclado = useRef(new Map<string, number>());

  useEffect(() => setItens(inicial), [inicial]);
  // os endereços das imagens vencem em 10 min: renova a cada 8
  useEffect(() => {
    const t = window.setInterval(() => {
      renovarQuadro()
        .then((novos) => setItens((l) => l.map((i) => ({ ...i, ...(novos.find((n) => n.id === i.id) ? { mini: novos.find((n) => n.id === i.id)!.mini, inteira: novos.find((n) => n.id === i.id)!.inteira } : {}) }))))
        .catch(() => null);
    }, 8 * 60 * 1000);
    return () => clearInterval(t);
  }, []);
  // ao sair da página, o que estava esperando o Desfazer é apagado
  useEffect(() => {
    const pendentes = apagar.current;
    return () => {
      for (const [id, t] of pendentes) {
        clearTimeout(t);
        void apagarItem(id);
      }
    };
  }, []);
  // "+" da barra de baixo no celular
  useEffect(() => {
    const abrir = () => setMais(true);
    window.addEventListener("planner:quadro-mais", abrir);
    return () => window.removeEventListener("planner:quadro-mais", abrir);
  }, []);

  const zTopo = () => Math.max(0, ...itens.map((i) => i.z)) + 1;
  const mudarLocal = (id: string, d: Partial<Item>) => setItens((l) => l.map((i) => (i.id === id ? { ...i, ...d } : i)));
  const salvar = useCallback(
    async (id: string, d: Parameters<typeof editarItem>[1]) => {
      const r = await editarItem(id, d);
      if (!r.ok) toast(r.mensagem, { erro: true });
    },
    [toast],
  );

  /** Centro da parte do quadro que está à mostra, em %. */
  function centroVisivel(desloca = 0) {
    const el = quadro.current;
    if (!el) return { x: 39, y: 30 };
    const r = el.getBoundingClientRect();
    const topo = Math.max(r.top, 0);
    const base = Math.min(r.bottom, window.innerHeight);
    const cy = ((topo + base) / 2 - r.top) / r.height;
    return { x: limitar(39 + desloca * 3, 0, 78), y: limitar(cy * 100 - 12 + desloca * 3, 0, 80) };
  }

  // ------------------------------------------------------------ envio
  function enviar(files: FileList | File[]) {
    const lista = [...files].filter((f) => f.size > 0);
    lista.forEach((f, k) => {
      if (f.size > LIMITE) return toast(`${f.name}: grande demais (máximo 10 MB).`, { erro: true });
      if (f.type && !/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type)) return toast(`${f.name}: use JPG, PNG ou WEBP.`, { erro: true });
      const c = centroVisivel(k);
      const tmp: Envio = { id: `envio-${Date.now()}-${k}`, nome: f.name, progresso: 0, ...c };
      setEnvios((e) => [...e, tmp]);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `/quadro/enviar?x=${c.x.toFixed(2)}&y=${c.y.toFixed(2)}`);
      xhr.upload.onprogress = (ev) => ev.lengthComputable && setEnvios((e) => e.map((x) => (x.id === tmp.id ? { ...x, progresso: ev.loaded / ev.total } : x)));
      xhr.onload = () => {
        setEnvios((e) => e.filter((x) => x.id !== tmp.id));
        let dados: { item?: Item; erro?: string } = {};
        try {
          dados = JSON.parse(xhr.responseText);
        } catch {
          dados = { erro: xhr.status === 403 ? "Sem acesso ao Quadro." : "Não consegui guardar a imagem." };
        }
        if (xhr.status >= 200 && xhr.status < 300 && dados.item) {
          setItens((l) => [...l, { ...dados.item!, novo: true }]);
          router.refresh();
        } else toast(dados.erro ?? "Não consegui guardar a imagem.", { erro: true });
      };
      xhr.onerror = () => {
        setEnvios((e) => e.filter((x) => x.id !== tmp.id));
        toast("A imagem não subiu. Confira a internet.", { erro: true });
      };
      xhr.send(f);
    });
  }

  // ------------------------------------------------------------ arrastar
  function pegar(e: React.PointerEvent, it: Item) {
    if ((e.target as HTMLElement).closest(".pl-qi-bar") || e.button !== 0) return;
    setSel(it.id);
    if (celular()) {
      // celular: segurar meio segundo leva para a frente (começo da lista)
      const t = window.setTimeout(() => frente(it.id), 550);
      const soltar = () => (clearTimeout(t), window.removeEventListener("pointerup", soltar), window.removeEventListener("pointercancel", soltar));
      window.addEventListener("pointerup", soltar);
      window.addEventListener("pointercancel", soltar);
      return;
    }
    const el = quadro.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const l0 = it.x;
    const t0 = it.y;
    const z = zTopo();
    let mexeu = false;
    let pos = { x: l0, y: t0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const alvo = e.currentTarget as HTMLElement;
    const mover = (ev: PointerEvent) => {
      if (!mexeu && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
      if (!mexeu) {
        mexeu = true;
        setPega(it.id);
        mudarLocal(it.id, { z });
      }
      pos = { x: limitar(l0 + ((ev.clientX - x0) / r.width) * 100, 0, 100 - it.largura), y: limitar(t0 + ((ev.clientY - y0) / r.height) * 100, 0, 92) };
      mudarLocal(it.id, pos);
    };
    const soltar = () => {
      alvo.removeEventListener("pointermove", mover);
      alvo.removeEventListener("pointerup", soltar);
      alvo.removeEventListener("pointercancel", soltar);
      setPega(null);
      if (mexeu) void salvar(it.id, { x: pos.x, y: pos.y, z });
    };
    alvo.addEventListener("pointermove", mover);
    alvo.addEventListener("pointerup", soltar);
    alvo.addEventListener("pointercancel", soltar);
  }

  function tecla(e: React.KeyboardEvent, it: Item) {
    const d = e.shiftKey ? 5 : 1;
    const m: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
    if (m[e.key]) {
      e.preventDefault();
      const x = limitar(it.x + m[e.key][0], 0, 100 - it.largura);
      const y = limitar(it.y + m[e.key][1], 0, 92);
      mudarLocal(it.id, { x, y });
      clearTimeout(salvarTeclado.current.get(it.id));
      salvarTeclado.current.set(
        it.id,
        window.setTimeout(() => void salvar(it.id, { x, y }), 400),
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      setLegenda(it);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remover(it);
    } else if (e.key === "Escape") setSel(null);
  }

  // ------------------------------------------------------------ barra
  function girar(it: Item, d: number) {
    const rotacao = limitar(Math.round((it.rotacao + d) * 10) / 10, -4, 4);
    mudarLocal(it.id, { rotacao });
    void salvar(it.id, { rotacao });
  }
  function tamanho(it: Item, t: keyof typeof TAMANHOS) {
    const largura = TAMANHOS[t];
    const x = limitar(it.x, 0, 100 - largura);
    mudarLocal(it.id, { largura, x });
    void salvar(it.id, { largura, x });
  }
  async function frente(id: string) {
    mudarLocal(id, { z: zTopo() });
    const r = await paraFrente(id);
    if (r.ok && r.z) mudarLocal(id, { z: r.z });
    else if (!r.ok) toast(r.mensagem, { erro: true });
    if (celular()) toast("Foi para o começo.");
  }
  function remover(it: Item) {
    setItens((l) => l.filter((i) => i.id !== it.id));
    setSel(null);
    const t = window.setTimeout(async () => {
      apagar.current.delete(it.id);
      const r = await apagarItem(it.id);
      if (!r.ok) toast(r.mensagem, { erro: true });
    }, 5000);
    apagar.current.set(it.id, t);
    toast(it.tipo === "imagem" ? "Imagem removida." : "Frase removida.", {
      acao: {
        rotulo: "Desfazer",
        fazer: () => {
          clearTimeout(apagar.current.get(it.id));
          apagar.current.delete(it.id);
          setItens((l) => [...l, it]);
        },
      },
    });
  }

  const ordem = [...itens].sort((a, b) => b.z - a.z);
  const vazio = itens.length === 0 && envios.length === 0;
  const selItem = itens.find((i) => i.id === sel) ?? null;

  return (
    <>
      <div className="pl-q-acoes">
        <button type="button" className="btn btn-linha" onClick={() => arquivo.current?.click()}>
          <Upload size={16} strokeWidth={1.8} />
          Imagem
        </button>
        <button type="button" className="btn btn-linha" onClick={() => setFrase(true)}>
          <Type size={16} strokeWidth={1.8} />
          Frase
        </button>
        <button type="button" className="btn btn-acao" onClick={() => setCheia({ indice: null })} disabled={!itens.length}>
          <Expand size={16} strokeWidth={1.8} />
          Tela cheia
        </button>
        <input
          ref={arquivo}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) enviar(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <section
        ref={quadro}
        className={`pl-quadro ${vazio ? "vazio" : ""} ${soltando ? "soltando" : ""}`}
        aria-label="Quadro de visão. Arraste os itens para mudar de lugar."
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) setSel(null);
        }}
        onDragOver={(e) => {
          if (![...e.dataTransfer.types].includes("Files")) return;
          e.preventDefault();
          setSoltando(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;
          setSoltando(false);
        }}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          setSoltando(false);
          enviar(e.dataTransfer.files);
        }}
      >
        {vazio && (
          <button type="button" className="pl-q-solta grande" onClick={() => arquivo.current?.click()}>
            <ImagePlus size={28} strokeWidth={1.6} aria-hidden />
            <b>Solte suas imagens aqui</b>
            <span>ou clique para escolher · JPG, PNG ou WEBP até 10 MB (fotos do iPhone também)</span>
          </button>
        )}
        {ordem.map((it) => {
          const estilo = { left: `${it.x}%`, top: `${it.y}%`, width: `${it.largura}%`, zIndex: it.z, ["--r" as string]: `${it.rotacao}deg` };
          const classe = `pl-qi ${it.tipo === "frase" ? `pl-qi-frase pl-t-${it.tom ?? "mel"}` : "pl-qi-foto"} ${sel === it.id ? "sel" : ""} ${pega === it.id ? "pega" : ""} ${it.novo ? "novo" : ""}`;
          const conteudo =
            it.tipo === "frase" ? (
              <span className="pl-serif">{it.texto}</span>
            ) : (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.mini ?? ""} alt={it.legenda || "Imagem do quadro"} draggable={false} style={{ aspectRatio: `${1 / it.proporcao}` }} />
                {it.legenda && <figcaption>{it.legenda}</figcaption>}
              </>
            );
          return (
            <figure key={it.id} className={classe} style={estilo} tabIndex={0} aria-label={it.tipo === "frase" ? `Frase: ${it.texto}` : `Imagem${it.legenda ? `: ${it.legenda}` : ""}`} onPointerDown={(e) => pegar(e, it)} onKeyDown={(e) => tecla(e, it)} onFocus={() => setSel(it.id)}>
              {conteudo}
              {sel === it.id && pega !== it.id && (
                <div className={`pl-qi-bar ${it.y > 55 ? "cima" : ""}`} role="toolbar" aria-label="Item selecionado">
                  <button type="button" onClick={() => setLegenda(it)}>
                    <Type size={14} strokeWidth={1.8} />
                    {it.tipo === "frase" ? "Texto" : "Legenda"}
                  </button>
                  <button type="button" aria-label="Girar para a esquerda" onClick={() => girar(it, -2)}>
                    <RotateCcw size={14} strokeWidth={1.8} />
                  </button>
                  <button type="button" aria-label="Girar para a direita" onClick={() => girar(it, 2)}>
                    <RotateCw size={14} strokeWidth={1.8} />
                  </button>
                  <span className="pl-seg mini" role="radiogroup" aria-label="Tamanho">
                    {(Object.keys(TAMANHOS) as (keyof typeof TAMANHOS)[]).map((t) => (
                      <button key={t} type="button" role="radio" aria-checked={Math.abs(it.largura - TAMANHOS[t]) < 1} onClick={() => tamanho(it, t)}>
                        {t}
                      </button>
                    ))}
                  </span>
                  <button type="button" aria-label="Para a frente" onClick={() => frente(it.id)}>
                    <ArrowUpToLine size={14} strokeWidth={1.8} />
                  </button>
                  <button type="button" aria-label="Tela cheia (só este item)" onClick={() => setCheia({ indice: itens.findIndex((x) => x.id === it.id) })}>
                    <Expand size={14} strokeWidth={1.8} />
                  </button>
                  <button type="button" aria-label="Remover" className="perigo" onClick={() => remover(it)}>
                    <Trash2 size={14} strokeWidth={1.8} />
                  </button>
                </div>
              )}
            </figure>
          );
        })}
        {envios.map((e) => (
          <figure key={e.id} className="pl-qi pl-qi-foto enviando" style={{ left: `${e.x}%`, top: `${e.y}%`, width: "22%", zIndex: 9999 }} aria-label={`Enviando ${e.nome}`}>
            <div className="pl-qi-vazio" />
            <div className="pl-qi-prog" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(e.progresso * 100)}>
              <i style={{ width: `${Math.round(e.progresso * 100)}%` }} />
            </div>
          </figure>
        ))}
        {!vazio && soltando && <div className="pl-q-solta-borda" aria-hidden />}
      </section>
      <p className="pl-muted pl-q-dica pl-hide-m">Arraste para mudar de lugar. Com o teclado: Tab escolhe, as setas movem (Shift: 5%), Enter edita a legenda, Delete remove.</p>
      <p className="pl-muted pl-q-dica pl-so-m">Toque para escolher. Segure para levar ao começo.</p>

      {selItem && <span className="sr-only" aria-live="polite">{`Selecionado: ${selItem.tipo === "frase" ? selItem.texto : selItem.legenda || "imagem"}`}</span>}

      {frase && <NovaFrase fechar={() => setFrase(false)} centro={centroVisivel()} />}
      {legenda && (
        <EditarTexto
          item={legenda}
          fechar={() => setLegenda(null)}
          salvar={(v) => {
            if (legenda.tipo === "frase") {
              mudarLocal(legenda.id, { texto: v });
              void salvar(legenda.id, { texto: v });
            } else {
              mudarLocal(legenda.id, { legenda: v || null });
              void salvar(legenda.id, { legenda: v || null });
            }
          }}
        />
      )}
      {mais && (
        <Janela titulo="Pôr no quadro" fechar={() => setMais(false)} largura={420}>
          <div style={{ display: "grid", gap: 10, paddingBottom: 8 }}>
            <button type="button" className="btn btn-linha btn-lg" onClick={() => (setMais(false), arquivo.current?.click())}>
              <ImagePlus size={18} strokeWidth={1.8} />
              Imagem da galeria
            </button>
            <button type="button" className="btn btn-linha btn-lg" onClick={() => (setMais(false), setFrase(true))}>
              <Type size={18} strokeWidth={1.8} />
              Frase
            </button>
          </div>
        </Janela>
      )}
      {cheia && <TelaCheia itens={[...itens].sort((a, b) => a.z - b.z)} inicio={cheia.indice === null ? null : itens[cheia.indice]?.id ?? null} fechar={() => setCheia(null)} />}
    </>
  );
}

function NovaFrase({ fechar, centro }: { fechar: () => void; centro: { x: number; y: number } }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [tom, setTom] = useState<Tom>("mel");
  const [ocupado, setOcupado] = useState(false);
  return (
    <Janela
      titulo="Nova frase"
      sub="Algo para ler de relance."
      fechar={fechar}
      largura={480}
      rodape={(sair) => (
        <>
          <button type="button" className="btn btn-linha" onClick={sair}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-acao"
            disabled={ocupado || !texto.trim()}
            onClick={async () => {
              setOcupado(true);
              const r = await criarFrase({ texto, tom, x: centro.x, y: centro.y });
              setOcupado(false);
              toast(r.mensagem, { erro: !r.ok });
              if (r.ok) {
                sair();
                router.refresh();
              }
            }}
          >
            Pôr no quadro
          </button>
        </>
      )}
    >
      <label className="pl-fld">
        <span className="pl-label">Frase</span>
        <textarea className="pl-inp pl-area pl-serif" style={{ fontSize: 20 }} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={160} rows={3} autoFocus placeholder="Menos pressa, mais presença." />
      </label>
      <div className="pl-fld">
        <span className="pl-label">Cor do papel</span>
        <div className="pl-tons" role="radiogroup" aria-label="Cor do papel">
          {TONS.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={tom === t} aria-label={t} style={{ background: `var(--${t}-bg)`, boxShadow: `inset 0 0 0 2px var(--${t}-bar)` }} onClick={() => setTom(t)} />
          ))}
        </div>
      </div>
    </Janela>
  );
}

function EditarTexto({ item, fechar, salvar }: { item: Item; fechar: () => void; salvar: (v: string) => void }) {
  const [v, setV] = useState((item.tipo === "frase" ? item.texto : item.legenda) ?? "");
  return (
    <Janela
      titulo={item.tipo === "frase" ? "Editar frase" : "Legenda"}
      fechar={fechar}
      largura={480}
      rodape={(sair) => (
        <>
          <button type="button" className="btn btn-linha" onClick={sair}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-acao"
            disabled={item.tipo === "frase" && !v.trim()}
            onClick={() => {
              salvar(v.trim());
              sair();
            }}
          >
            Salvar
          </button>
        </>
      )}
    >
      <label className="pl-fld">
        <span className="pl-label">{item.tipo === "frase" ? "Frase" : "Legenda (opcional)"}</span>
        <input
          className="pl-inp"
          value={v}
          onChange={(e) => setV(e.target.value)}
          maxLength={item.tipo === "frase" ? 160 : 120}
          autoFocus
          placeholder={item.tipo === "frase" ? "" : "Mais tempo perto do mar"}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (item.tipo !== "frase" || v.trim())) {
              salvar(v.trim());
              fechar();
            }
          }}
        />
      </label>
    </Janela>
  );
}

/** Tela cheia (movimento 34): o quadro inteiro, ou um item por vez com ← →. Esc sai. */
function TelaCheia({ itens, inicio, fechar }: { itens: Item[]; inicio: string | null; fechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [i, setI] = useState<number | null>(inicio ? Math.max(0, itens.findIndex((x) => x.id === inicio)) : null);
  const toque = useRef<number | null>(null);
  const sair = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => null);
    fechar();
  }, [fechar]);
  useEffect(() => {
    const el = caixa.current;
    if (el?.requestFullscreen) void el.requestFullscreen().catch(() => null);
    const saiuDoFull = () => {
      if (!document.fullscreenElement) fechar();
    };
    document.addEventListener("fullscreenchange", saiuDoFull);
    return () => document.removeEventListener("fullscreenchange", saiuDoFull);
  }, [fechar]);
  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        sair();
      } else if (e.key === "ArrowRight") setI((x) => (x === null ? 0 : (x + 1) % itens.length));
      else if (e.key === "ArrowLeft") setI((x) => (x === null ? itens.length - 1 : (x - 1 + itens.length) % itens.length));
    };
    window.addEventListener("keydown", t, true);
    return () => window.removeEventListener("keydown", t, true);
  }, [itens.length, sair]);
  const it = i === null ? null : itens[i];
  return (
    <div
      ref={caixa}
      className="pl-q-cheia"
      role="dialog"
      aria-modal="true"
      aria-label="Quadro em tela cheia"
      onTouchStart={(e) => (toque.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (toque.current === null) return;
        const dx = e.changedTouches[0].clientX - toque.current;
        toque.current = null;
        if (Math.abs(dx) > 40) setI((x) => (x === null ? 0 : (x + (dx < 0 ? 1 : -1) + itens.length) % itens.length));
      }}
    >
      <button type="button" className="pl-q-cheia-x" onClick={sair} aria-label="Sair da tela cheia">
        <X size={18} strokeWidth={1.8} />
      </button>
      {it ? (
        <div key={it.id} className="pl-q-um">
          {it.tipo === "frase" ? (
            <div className={`pl-qi-frase pl-t-${it.tom ?? "mel"} pl-q-um-frase`}>
              <span className="pl-serif">{it.texto}</span>
            </div>
          ) : (
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.inteira ?? it.mini ?? ""} alt={it.legenda || "Imagem do quadro"} />
              {it.legenda && <figcaption className="pl-serif">{it.legenda}</figcaption>}
            </figure>
          )}
        </div>
      ) : (
        <div className="pl-quadro cheia">
          {itens.map((x) => (
            <figure key={x.id} className={`pl-qi ${x.tipo === "frase" ? `pl-qi-frase pl-t-${x.tom ?? "mel"}` : "pl-qi-foto"}`} style={{ left: `${x.x}%`, top: `${x.y}%`, width: `${x.largura}%`, zIndex: x.z, ["--r" as string]: `${x.rotacao}deg` }}>
              {x.tipo === "frase" ? (
                <span className="pl-serif">{x.texto}</span>
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={x.inteira ?? x.mini ?? ""} alt={x.legenda || "Imagem do quadro"} style={{ aspectRatio: `${1 / x.proporcao}` }} />
                  {x.legenda && <figcaption>{x.legenda}</figcaption>}
                </>
              )}
            </figure>
          ))}
        </div>
      )}
      <div className="pl-q-cheia-d">
        {itens.length > 1 && (
          <button type="button" aria-label="Anterior" onClick={() => setI((x) => (x === null ? itens.length - 1 : (x - 1 + itens.length) % itens.length))}>
            <ChevronLeft size={16} strokeWidth={1.8} />
          </button>
        )}
        <span>Esc para sair · ← → um item por vez</span>
        {itens.length > 1 && (
          <button type="button" aria-label="Próximo" onClick={() => setI((x) => (x === null ? 0 : (x + 1) % itens.length))}>
            <ChevronRight size={16} strokeWidth={1.8} />
          </button>
        )}
      </div>
    </div>
  );
}
