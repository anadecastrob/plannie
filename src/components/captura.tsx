"use client";

import { Camera, Paperclip, Plus, Send, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

/**
 * Campo de captura da central: uma frase, um link, um arquivo ou a foto da
 * página do caderno vão para a Entrada. A equipe faz a triagem depois.
 */
export function Captura({ area }: { area?: string }) {
  const [texto, setTexto] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const foto = useRef<HTMLInputElement>(null);
  const anexo = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const vazio = !texto.trim() && !arquivo;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (vazio) return;
    setEnviando(true);
    setMsg(null);
    const fd = new FormData();
    fd.set("texto", texto.trim());
    if (area) fd.set("area", area);
    if (arquivo) fd.set("arquivo", arquivo);
    const r = await fetch("/api/v1/entradas", { method: "POST", body: fd }).catch(() => null);
    setEnviando(false);
    if (!r?.ok) {
      const j = await r?.json().catch(() => null);
      setMsg({ ok: false, texto: j?.mensagem || "Não consegui guardar. Tente de novo." });
      return;
    }
    setTexto("");
    setArquivo(null);
    setMsg({ ok: true, texto: "Foi para a Entrada. A equipe organiza e mostra antes de virar tarefa." });
    router.refresh();
  }

  return (
    <form onSubmit={enviar}>
      <div className="caixa flex items-center gap-2 py-2 pl-4 pr-2 sm:gap-3 sm:pl-6">
        <Plus className="h-5 w-5 shrink-0 text-acao" strokeWidth={2.2} aria-hidden />
        <input
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Jogue aqui o que anotou: uma frase, um link ou a foto do caderno"
          aria-label="O que mandar para a Entrada"
          className="h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-tinta-3"
        />
        {arquivo && (
          <span className="hidden max-w-[180px] items-center gap-1 truncate rounded-[8px] bg-rebaixo px-2 py-1 text-[12.5px] sm:inline-flex" title={arquivo.name}>
            <span className="truncate">{arquivo.name}</span>
            <button type="button" onClick={() => setArquivo(null)} aria-label="Tirar o arquivo">
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        )}
        <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-rebaixo text-tinta-2 hover:text-tinta" onClick={() => foto.current?.click()} aria-label="Foto da página do caderno">
          <Camera className="h-5 w-5" />
        </button>
        <button type="button" className="hidden h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-rebaixo text-tinta-2 hover:text-tinta sm:grid" onClick={() => anexo.current?.click()} aria-label="Anexar arquivo">
          <Paperclip className="h-5 w-5" />
        </button>
        <button type="submit" className="btn btn-acao h-11 shrink-0 rounded-[12px] px-3 sm:px-5" disabled={enviando || vazio} aria-label="Mandar para a Entrada">
          <span className="hidden sm:inline">{enviando ? "Mandando…" : "Mandar para a Entrada"}</span>
          <Send className="h-4 w-4" />
        </button>
        <input ref={foto} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
        <input ref={anexo} type="file" hidden onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
      </div>
      {arquivo && <p className="mt-2 truncate px-2 text-[13px] text-tinta-3 sm:hidden">Arquivo: {arquivo.name}</p>}
      {msg && <p className={`mt-2 px-2 text-[13.5px] ${msg.ok ? "text-tinta-3" : "text-erro"}`}>{msg.texto}</p>}
    </form>
  );
}
