"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";

import { alternarPasso, moverIdeia } from "@/acoes/conteudo";
import { Icone } from "@/components/icones";
import { rede, STATUS_IDEIA } from "@/lib/conteudo-tipos";

export type MidiaTela = { id: string; nome: string; tipo: string; alt: string | null; capa: boolean; miniatura: boolean };

/** Prévia do post: passa as telas do carrossel, toca o vídeo e mostra a legenda. */
export function Previa({ midias, legenda, conta, marca, redeId, titulo }: { midias: MidiaTela[]; legenda: string | null; conta: string | null; marca: string; redeId: string; titulo: string }) {
  const capa = midias.find((m) => m.capa);
  const telas = midias.filter((m) => !m.capa);
  const lista = telas.length ? telas : midias;
  const [i, setI] = useState(0);
  const [inteira, setInteira] = useState(false);
  const atual = lista[Math.min(i, lista.length - 1)];
  const r = rede(redeId);
  const longa = (legenda?.length ?? 0) > 320;
  const ir = (n: number) => setI((x) => Math.max(0, Math.min(lista.length - 1, x + n)));
  return (
    <article className="caixa overflow-hidden" aria-label={`Prévia de ${titulo}`}>
      <header className="flex items-center gap-3 px-4 py-3">
        <span className="grid h-9 w-9 place-items-center rounded-full text-[12px] font-bold text-white" style={{ background: r.cor }} aria-hidden>
          {marca.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[14px] font-semibold">{conta || marca}</span>
          <span className="block text-[12px] text-tinta-3">{r.nome}</span>
        </span>
        {lista.length > 1 && (
          <span className="num rounded-full bg-rebaixo px-2 text-[12px] leading-6 text-tinta-2">
            {i + 1}/{lista.length}
          </span>
        )}
      </header>
      {atual ? (
        <div
          className="relative flex min-h-[220px] items-center justify-center bg-[#0c100e]"
          tabIndex={lista.length > 1 ? 0 : undefined}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") ir(-1);
            if (e.key === "ArrowRight") ir(1);
          }}
          aria-roledescription={lista.length > 1 ? "carrossel" : undefined}
          aria-label={lista.length > 1 ? "Telas do carrossel: use as setas" : undefined}
        >
          {atual.tipo.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/midias/${atual.id}`} alt={atual.alt || `Tela ${i + 1} de ${titulo}`} className="max-h-[640px] w-full object-contain" />
          ) : atual.tipo.startsWith("video/") ? (
            <video key={atual.id} src={`/midias/${atual.id}`} poster={capa ? `/midias/${capa.id}` : undefined} controls playsInline preload="metadata" className="max-h-[640px] w-full" />
          ) : (
            <a href={`/midias/${atual.id}?baixar=1`} className="btn btn-linha my-16">
              <Icone nome="abrir" /> Baixar {atual.nome}
            </a>
          )}
          {lista.length > 1 && (
            <>
              <button type="button" onClick={() => ir(-1)} disabled={i === 0} aria-label="Tela anterior" className="absolute left-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-[18px] text-white disabled:opacity-0">
                ‹
              </button>
              <button type="button" onClick={() => ir(1)} disabled={i === lista.length - 1} aria-label="Próxima tela" className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-[18px] text-white disabled:opacity-0">
                ›
              </button>
              <span className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5" aria-hidden>
                {lista.map((m, n) => (
                  <span key={m.id} className={`h-1.5 rounded-full transition-all ${n === i ? "w-4 bg-white" : "w-1.5 bg-white/50"}`} />
                ))}
              </span>
            </>
          )}
        </div>
      ) : (
        <div className="grid min-h-[180px] place-items-center bg-rebaixo px-6 text-center text-[14px] text-tinta-3">Sem imagem ou vídeo ainda.</div>
      )}
      <div className="px-4 py-4">
        {legenda ? (
          <>
            <p className={`whitespace-pre-wrap break-words text-[14px] leading-relaxed ${longa && !inteira ? "line-clamp-6" : ""}`}>{legenda}</p>
            {longa && (
              <button type="button" className="mt-1.5 text-[13px] font-semibold text-tinta-3 hover:text-tinta" onClick={() => setInteira((x) => !x)} aria-expanded={inteira}>
                {inteira ? "Mostrar menos" : "Ler a legenda inteira"}
              </button>
            )}
            <p className="num mt-3 text-[12px] text-tinta-3">{legenda.length.toLocaleString("pt-BR")} caracteres</p>
          </>
        ) : (
          <p className="text-[14px] text-tinta-3">Sem legenda ainda.</p>
        )}
      </div>
    </article>
  );
}

/** Envio de arquivos (um por vez, com progresso). */
export function EnviarArquivos({ postId }: { postId: string }) {
  const router = useRouter();
  const campo = useRef<HTMLInputElement>(null);
  const [capa, setCapa] = useState(false);
  const [estado, setEstado] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [andando, setAndando] = useState(false);
  const enviar = async (arquivos: FileList | null) => {
    if (!arquivos?.length || andando) return;
    setAndando(true);
    const lista = [...arquivos].sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
    const erros: string[] = [];
    for (const [n, a] of lista.entries()) {
      setEstado({ texto: `Enviando ${n + 1} de ${lista.length}: ${a.name}` });
      try {
        const r = await fetch(`/midias/enviar/${postId}?nome=${encodeURIComponent(a.name)}${capa ? "&capa=1" : ""}`, { method: "POST", body: a, headers: { "content-type": "application/octet-stream" } });
        if (!r.ok) erros.push(`${a.name}: ${((await r.json().catch(() => null)) as { mensagem?: string } | null)?.mensagem ?? `erro ${r.status}`}`);
      } catch {
        erros.push(`${a.name}: a conexão caiu`);
      }
    }
    setAndando(false);
    if (campo.current) campo.current.value = "";
    setEstado(erros.length ? { texto: erros.join(" · "), erro: true } : { texto: `${lista.length} ${lista.length === 1 ? "arquivo enviado" : "arquivos enviados"}.` });
    router.refresh();
  };
  return (
    <div className="flex flex-col gap-2.5">
      <label className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-[14px] border border-dashed border-linha-forte px-4 py-6 text-center text-[14px] hover:bg-rebaixo/50 focus-within:outline-2 ${andando ? "opacity-60" : ""}`}>
        <Icone nome="upload" className="h-5 w-5 text-tinta-3" />
        <span className="font-semibold">Escolher imagens, vídeo ou PDF</span>
        <span className="text-[12px] text-tinta-3">Entram na ordem do nome. Até 200 MB cada.</span>
        <input ref={campo} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,application/pdf" className="sr-only" disabled={andando} onChange={(e) => void enviar(e.target.files)} />
      </label>
      <label className="flex items-center gap-2 text-[13px] text-tinta-2">
        <input type="checkbox" checked={capa} onChange={(e) => setCapa(e.target.checked)} className="accent-[var(--acao)]" /> É a capa do vídeo
      </label>
      {estado && (
        <p role={estado.erro ? "alert" : "status"} className={`text-[13px] ${estado.erro ? "text-erro" : "text-tinta-3"}`}>
          {estado.texto}
        </p>
      )}
    </div>
  );
}

/** Passo do post: marca na hora, sem esperar a página. */
export function Passos({ postId, passos }: { postId: string; passos: { id: string; texto: string; feito: boolean; quem: string | null }[] }) {
  const [, iniciar] = useTransition();
  const [lista, marcar] = useOptimistic(passos, (atual, { id, feito }: { id: string; feito: boolean }) => atual.map((p) => (p.id === id ? { ...p, feito } : p)));
  const feitos = lista.filter((p) => p.feito).length;
  return (
    <>
      <div className="mb-3 flex items-center gap-3">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-rebaixo">
          <span className="block h-full rounded-full bg-acao transition-[width] duration-300" style={{ width: `${lista.length ? (feitos / lista.length) * 100 : 0}%` }} />
        </span>
        <span className="num text-[12px] text-tinta-3">
          {feitos}/{lista.length}
        </span>
      </div>
      <ul className="flex flex-col gap-0.5">
        {lista.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-[10px] px-2 py-1.5 text-[14px] hover:bg-rebaixo/60">
              <input
                type="checkbox"
                checked={p.feito}
                onChange={(e) => {
                  const feito = e.target.checked;
                  iniciar(async () => {
                    marcar({ id: p.id, feito });
                    await alternarPasso(postId, p.id, feito);
                  });
                }}
                className="h-4 w-4 accent-[var(--acao)]"
              />
              <span className={`flex-1 ${p.feito ? "text-tinta-3 line-through decoration-1" : ""}`}>{p.texto}</span>
              {p.feito && p.quem && <span className="text-[12px] text-tinta-3">{p.quem}</span>}
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}

export type IdeiaTela = { id: string; titulo: string; descricao: string | null; marca: string | null; rede: string | null; tema: string | null; fonte: string; status: string; responsavel: string | null; posts: number; noAr: number };

/** Banco de ideias em colunas: arrasta no computador, usa os botões no celular. */
export function QuadroIdeias({ ideias, editar }: { ideias: IdeiaTela[]; editar: Record<string, React.ReactNode> }) {
  const [, iniciar] = useTransition();
  const [lista, mover] = useOptimistic(ideias, (atual, { id, status }: { id: string; status: string }) => atual.map((x) => (x.id === id ? { ...x, status } : x)));
  const [sobre, setSobre] = useState<string | null>(null);
  const soltar = (id: string, status: string) => {
    const atual = lista.find((x) => x.id === id);
    if (!atual || atual.status === status) return;
    iniciar(async () => {
      mover({ id, status });
      await moverIdeia(id, status);
    });
  };
  const colunas = STATUS_IDEIA.filter((s) => s.id !== "DESCARTADA");
  const proximo: Record<string, { status: string; nome: string }> = { IDEIA: { status: "A_FAZER", nome: "Produzir" }, A_FAZER: { status: "EM_ANDAMENTO", nome: "Começar" }, EM_ANDAMENTO: { status: "FEITA", nome: "Concluir" } };
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-10 sm:px-10">
      <div className="grid min-w-[1020px] grid-cols-4 gap-3 max-md:min-w-0 max-md:grid-cols-1">
        {colunas.map((col) => {
          const daqui = lista.filter((x) => x.status === col.id);
          return (
            <section
              key={col.id}
              aria-label={col.nome}
              onDragOver={(e) => {
                e.preventDefault();
                setSobre(col.id);
              }}
              onDragLeave={() => setSobre((s) => (s === col.id ? null : s))}
              onDrop={(e) => {
                e.preventDefault();
                setSobre(null);
                soltar(e.dataTransfer.getData("text/plain"), col.id);
              }}
              className={`flex flex-col rounded-[16px] border p-2.5 transition-colors md:min-h-[56vh] ${sobre === col.id ? "border-acao bg-acao-suave" : "border-transparent bg-rebaixo/60"}`}
            >
              <header className="flex items-center justify-between px-1.5 pb-3 pt-1.5">
                <h2 className="flex items-center gap-2 text-[14px]">
                  <span className="h-2 w-2 rounded-full" style={{ background: col.ponto }} /> {col.nome}
                </h2>
                <span className="num rounded-full bg-superficie px-2 text-[12px] leading-5 text-tinta-2">{daqui.length}</span>
              </header>
              <ol className="flex flex-col gap-2">
                {daqui.map((x) => (
                  <li key={x.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", x.id)} className="rounded-[12px] border border-linha bg-superficie p-3.5 shadow-[var(--sombra)] md:cursor-grab md:active:cursor-grabbing">
                    <p className="text-[14px] font-semibold leading-snug">{x.titulo}</p>
                    {x.descricao && <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-tinta-3">{x.descricao.replace(/[#*_>`]+/g, "").replace(/\s+/g, " ").trim()}</p>}
                    <p className="mt-2 flex flex-wrap gap-1">
                      {x.marca && <span className="selo">{x.marca}</span>}
                      {x.rede && <span className="selo">{rede(x.rede).nome}</span>}
                      {x.posts > 0 && (
                        <span className={`selo ${x.noAr === x.posts ? "selo-ok" : "selo-info"}`}>
                          {x.noAr}/{x.posts} no ar
                        </span>
                      )}
                    </p>
                    <p className="mt-2 truncate text-[11.5px] text-tinta-3">{[x.fonte, x.tema, x.responsavel && `com ${x.responsavel}`].filter(Boolean).join(" · ")}</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {proximo[x.status] && (
                        <button type="button" className="btn btn-linha btn-sm" onClick={() => soltar(x.id, proximo[x.status].status)}>
                          {proximo[x.status].nome}
                        </button>
                      )}
                      {editar[x.id]}
                      {x.posts === 0 && (x.status === "A_FAZER" || x.status === "EM_ANDAMENTO") && (
                        <Link href={`/conteudo?novo=${x.id}`} className="btn btn-fantasma btn-sm">
                          Criar post
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
                {!daqui.length && <li className="rounded-[12px] border border-dashed border-linha-forte px-3 py-6 text-center text-[13px] text-tinta-3">{col.id === "A_FAZER" ? "Arraste para cá o que os agentes podem produzir." : "Vazio."}</li>}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
