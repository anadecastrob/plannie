"use client";

import { useActionState, useState } from "react";

import { criarChave, mudarPermissoes } from "@/acoes/material";
import { Copiar, Enviar, Form } from "@/components/cliente";
import { PACOTES, PERMISSOES, type Permissao } from "@/lib/permissoes";

/** Caixas de permissão com os pacotes prontos em cima. */
function Permissoes({ inicial }: { inicial: Permissao[] }) {
  const [marcadas, setMarcadas] = useState<Permissao[]>(inicial);
  const igual = (l: Permissao[]) => l.length === marcadas.length && l.every((p) => marcadas.includes(p));
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="rotulo mb-2">O que esta chave pode fazer</legend>
      <div className="flex flex-wrap gap-1.5">
        {PACOTES.map((p) => (
          <button
            key={p.nome}
            type="button"
            title={p.texto}
            onClick={() => setMarcadas(p.permissoes)}
            className={`btn btn-sm ${igual(p.permissoes) ? "btn-acao" : "btn-linha"}`}
            aria-pressed={igual(p.permissoes)}
          >
            {p.nome}
          </button>
        ))}
      </div>
      <ul className="flex flex-col gap-1 rounded-[12px] border border-linha p-2">
        {PERMISSOES.map((p) => {
          const fixa = p.id === "ler";
          const sensivel = p.id === "apagar" || p.id === "sistema" || p.id === "mensagens";
          return (
            <li key={p.id}>
              <label className={`flex items-start gap-3 rounded-[8px] px-2 py-2 ${fixa ? "opacity-70" : "cursor-pointer hover:bg-rebaixo"}`}>
                <input
                  type="checkbox"
                  name="permissoes"
                  value={p.id}
                  checked={fixa || marcadas.includes(p.id)}
                  disabled={fixa}
                  onChange={(e) => setMarcadas((m) => (e.target.checked ? [...m, p.id] : m.filter((x) => x !== p.id)))}
                  className="mt-0.5 accent-[var(--acao)]"
                />
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-[14px] font-semibold">
                    {p.nome}
                    {sensivel && <span className="selo selo-alerta">cuidado</span>}
                  </span>
                  <span className="block text-[13px] text-tinta-3">{p.texto}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {/* "Consultar" vai sempre: a caixa desativada não é enviada. */}
      <input type="hidden" name="permissoes" value="ler" />
    </fieldset>
  );
}

export function ChaveNova() {
  const [r, criar] = useActionState(criarChave, null);
  const chave = r?.dados?.chave as string | undefined;
  return (
    <form action={criar} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="rotulo">Quem vai usar</span>
        <input name="nome" className="campo" placeholder="Assistente, Claude Code, n8n…" required maxLength={60} />
      </label>
      <Permissoes inicial={["ler", "demandas"]} />
      {r && !r.ok && <p className="text-[14px] text-erro">{r.mensagem}</p>}
      {chave ? (
        <div className="entra rounded-lg border border-acao/40 bg-acao-suave p-3">
          <p className="text-[13px] text-acao">{r?.mensagem}</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="num min-w-0 flex-1 truncate rounded-md bg-superficie px-2.5 py-1.5 text-[13px]">{chave}</code>
            <Copiar texto={chave} />
          </div>
        </div>
      ) : (
        <Enviar className="btn btn-acao btn-lg">Criar chave</Enviar>
      )}
    </form>
  );
}

export function EditarPermissoes({ id, permissoes }: { id: string; permissoes: Permissao[] }) {
  return (
    <Form acao={mudarPermissoes.bind(null, id)} fecharAoSalvar className="flex flex-col gap-5">
      <Permissoes inicial={permissoes} />
      <Enviar className="btn btn-acao btn-lg">Salvar permissões</Enviar>
    </Form>
  );
}
