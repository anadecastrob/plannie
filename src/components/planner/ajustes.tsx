"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { mudarPausa } from "@/acoes/ajustes";
import { zerarGrupos } from "@/acoes/zerar";
import { usePlanner } from "@/components/planner/interface";

export function BotaoPausa({ id, nome, pausado }: { id: string; nome: string; pausado: boolean }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const mudar = (p: boolean) =>
    comecar(async () => {
      const r = await mudarPausa(id, p).catch(() => ({ ok: false, mensagem: "Sem conexão. Tente de novo." }));
      toast(r.mensagem, { erro: !r.ok, acao: r.ok ? { rotulo: "Desfazer", fazer: () => mudar(!p) } : undefined });
      router.refresh();
    });
  return (
    <button type="button" className="btn btn-linha btn-sm" disabled={pendente} onClick={() => mudar(!pausado)} aria-label={`${pausado ? "Reativar" : "Pausar"}: ${nome}`}>
      {pendente ? "Salvando…" : pausado ? "Reativar" : "Pausar"}
    </button>
  );
}

export function EditarRotinas() {
  const { abrir } = usePlanner();
  return (
    <>
      <button type="button" className="pl-row pl-row-ir" onClick={() => abrir("rotinaEditar", { tipo: "manha" })}>
        <span className="pl-t">Rotina da manhã</span>
        <span className="pl-r pl-muted">Editar</span>
      </button>
      <button type="button" className="pl-row pl-row-ir" onClick={() => abrir("rotinaEditar", { tipo: "noite" })}>
        <span className="pl-t">Rotina da noite</span>
        <span className="pl-r pl-muted">Editar</span>
      </button>
    </>
  );
}

/**
 * Recomeçar do zero (só a dona): escolhe os grupos, vê quantos registros saem,
 * escreve ZERAR e confirma. O servidor guarda uma cópia do banco antes de apagar.
 */
export function RecomecarDoZero({ grupos, contagem }: { grupos: readonly { id: string; nome: string; texto: string; unidade: readonly [string, string] }[]; contagem: Record<string, number> }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const [marcados, setMarcados] = useState<string[]>([]);
  const [palavra, setPalavra] = useState("");
  const [feito, setFeito] = useState<string | null>(null);
  const total = marcados.reduce((s, g) => s + (contagem[g] ?? 0), 0);
  const pronto = marcados.length > 0 && palavra.trim().toUpperCase() === "ZERAR";
  const zerar = () =>
    comecar(async () => {
      const r = await zerarGrupos(marcados, palavra).catch(() => ({ ok: false, mensagem: "Sem conexão. Nada foi apagado." }));
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok) {
        setFeito(r.mensagem);
        setMarcados([]);
        setPalavra("");
        router.refresh();
      }
    });
  return (
    <div className="pl-zerar">
      <fieldset>
        <legend className="sr-only">O que zerar</legend>
        {grupos.map((g) => (
          <label key={g.id} className="pl-zerar-g">
            <input type="checkbox" checked={marcados.includes(g.id)} onChange={(e) => setMarcados((m) => (e.target.checked ? [...m, g.id] : m.filter((x) => x !== g.id)))} />
            <span className="min-w-0">
              <span className="pl-t block">
                {g.nome} <span className="pl-muted">· {contagem[g.id] ?? 0} {contagem[g.id] === 1 ? g.unidade[0] : g.unidade[1]}</span>
              </span>
              <span className="pl-m block">{g.texto}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {marcados.length > 0 && (
        <div className="pl-zerar-ok">
          <p>
            Vão sair <b>{total}</b> {total === 1 ? "registro" : "registros"}. Antes, a Central guarda uma cópia do banco inteiro em Conta › Cópias guardadas e confere que ela tem tudo o que vai sair; sem a cópia, nada é apagado. A cópia fica em Conta › Cópias guardadas, com tudo como estava antes.
          </p>
          <label className="pl-fld">
            <span className="pl-label">Escreva ZERAR para confirmar</span>
            <input className="campo" value={palavra} onChange={(e) => setPalavra(e.target.value)} autoComplete="off" spellCheck={false} />
          </label>
          <button type="button" className="btn btn-perigo" disabled={!pronto || pendente} onClick={zerar}>
            {pendente ? "Guardando a cópia e zerando…" : "Zerar e recomeçar"}
          </button>
        </div>
      )}
      {feito && (
        <p className="pl-zerar-feito" role="status">
          {feito} A cópia com esse nome fica em Conta › Cópias guardadas, com tudo como estava antes.
        </p>
      )}
    </div>
  );
}
