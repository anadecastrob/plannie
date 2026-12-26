"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { salvarContrato } from "@/acoes/studio";
import { Enviar, Form } from "@/components/cliente";
import { Papel } from "@/components/papel-contrato";
import { Campo } from "@/components/ui";
import {
  FORMAS_PAGAMENTO,
  ITENS_ESCOPO,
  ITENS_OBJETO,
  TIPOS_PROJETO,
  mascararDocumento,
  montarContrato,
  progresso,
  type CampoId,
  type DadosContrato,
  type Pessoa,
  type UnidadePrazo,
} from "@/lib/contrato/modelo";

type Opcao = { id: string; nome: string };

/** Campo que cada lacuna do texto focaliza ao ser clicada. */
const ALVO: Partial<Record<CampoId, string>> = { prazo: "prazo_quantidade", valor_total: "valor_total", entrada: "entrada" };

const paraReais = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));
function deReais(s: string): number | null {
  let v = s.trim().replace(/[R$\s]/g, "");
  if (!v) return null;
  if (v.includes(",")) v = v.replace(/\./g, "").replace(",", ".");
  const n = Math.round(Number(v) * 100);
  return Number.isFinite(n) ? n : null;
}

export function EditorContrato({ id, inicial, titulo: tituloInicial, clienteId: clienteInicial, clientes }: { id: string | null; inicial: DadosContrato; titulo: string; clienteId: string | null; clientes: Opcao[] }) {
  const [d, setD] = useState<DadosContrato>(inicial);
  const [titulo, setTitulo] = useState(tituloInicial);
  const [clienteId, setClienteId] = useState(clienteInicial ?? "");
  const [valores, setValores] = useState({ valor_total: paraReais(inicial.valor_total_centavos), entrada: paraReais(inicial.entrada_centavos) });
  const montado = useMemo(() => montarContrato(d), [d]);
  const prog = useMemo(() => progresso(d), [d]);
  const mudar = <K extends keyof DadosContrato>(k: K, v: DadosContrato[K]) => setD((x) => ({ ...x, [k]: v }));
  const marcar = (k: "itens_objeto" | "itens_escopo", item: string, sim: boolean) => setD((x) => ({ ...x, [k]: sim ? [...x[k], item] : x[k].filter((i) => i !== item) }));
  const erro = (c: CampoId) => prog.campos.find((x) => x.id === c)?.erro;
  const focar = (c: CampoId) => document.getElementById(`ct-${ALVO[c] ?? c}`)?.focus();
  const txt = (k: keyof DadosContrato, rotulo: string, extra: { dica?: string; ph?: string; tipo?: string } = {}) => (
    <Campo rotulo={rotulo} dica={extra.dica} erro={erro(k as CampoId)}>
      <input id={`ct-${k}`} type={extra.tipo ?? "text"} className="campo" value={String(d[k] ?? "")} placeholder={extra.ph} onChange={(e) => mudar(k, e.target.value as never)} />
    </Campo>
  );
  const pessoa = (k: "contratante_tipo" | "contratado_tipo") => (
    <div className="grid grid-cols-2 rounded-[10px] bg-rebaixo p-0.5 text-[13px]" role="radiogroup">
      {(["pf", "pj"] as Pessoa[]).map((p) => (
        <button key={p} type="button" role="radio" aria-checked={d[k] === p} onClick={() => mudar(k, p)} className={`h-8 rounded-[8px] font-semibold ${d[k] === p ? "bg-superficie shadow-[var(--sombra)]" : "text-tinta-3"}`}>
          {p === "pf" ? "Pessoa física" : "Empresa"}
        </button>
      ))}
    </div>
  );
  const doc = (k: "contratante_documento" | "contratado_documento", tipo: Pessoa) => (
    <Campo rotulo={tipo === "pj" ? "CNPJ" : "CPF"} erro={erro(k)}>
      <input id={`ct-${k}`} className="campo num" inputMode="numeric" value={mascararDocumento(tipo, d[k])} onChange={(e) => mudar(k, e.target.value.replace(/\D/g, ""))} />
    </Campo>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <Form acao={salvarContrato.bind(null, id)} className="flex min-w-0 flex-col gap-5">
        <input type="hidden" name="json" value={JSON.stringify(d)} />
        <input type="hidden" name="titulo" value={titulo} />
        <input type="hidden" name="clienteId" value={clienteId} />

        <section className="caixa flex flex-col gap-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Nome do contrato">
              <input className="campo" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Contrato do site da Padaria Sol" />
            </Campo>
            <Campo rotulo="Cliente">
              <select className="campo" value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
                <option value="">Nenhum</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <div>
            <div className="mb-1.5 flex justify-between text-[13px]">
              <span className="font-medium text-tinta-2">{prog.completo ? "Contrato completo" : `Faltam ${prog.faltam} campo(s)`}</span>
              <span className="num text-tinta-3">
                {prog.ok}/{prog.total}
              </span>
            </div>
            <span className="block h-2 overflow-hidden rounded-full bg-rebaixo">
              <span className={`block h-full rounded-full transition-[width] duration-500 ${prog.completo ? "bg-ok" : "bg-acao"}`} style={{ width: `${(prog.ok / prog.total) * 100}%` }} />
            </span>
          </div>
        </section>

        <Secao titulo="1. Contratante" sub="O seu cliente.">
          {pessoa("contratante_tipo")}
          {txt("contratante_nome", d.contratante_tipo === "pj" ? "Razão social" : "Nome completo")}
          {doc("contratante_documento", d.contratante_tipo)}
          {txt("contratante_endereco", d.contratante_tipo === "pj" ? "Sede (endereço completo)" : "Endereço completo")}
          {d.contratante_tipo === "pj" && txt("contratante_representante", "Representante", { ph: "Nome e cargo de quem assina" })}
        </Secao>

        <Secao titulo="2. Contratado" sub="Você. Vem de Dados do studio.">
          {pessoa("contratado_tipo")}
          {txt("contratado_nome", "Nome ou razão social")}
          {doc("contratado_documento", d.contratado_tipo)}
          {txt("contratado_endereco", "Endereço completo")}
          {txt("contratado_email", "E-mail", { tipo: "email" })}
        </Secao>

        <Secao titulo="3. Projeto">
          <Campo rotulo="Tipo de projeto" erro={erro("tipo_projeto")}>
            <select
              id="ct-tipo_projeto"
              className="campo"
              value={TIPOS_PROJETO.some((t) => t.nome === d.tipo_projeto) ? d.tipo_projeto : ""}
              onChange={(e) => {
                const t = TIPOS_PROJETO.find((x) => x.nome === e.target.value);
                if (t) setD((x) => ({ ...x, tipo_projeto: t.nome, tipo_projeto_genero: t.genero }));
              }}
            >
              {TIPOS_PROJETO.map((t) => (
                <option key={t.nome} value={t.nome}>
                  {t.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Lista titulo="O projeto pode ter (cláusula 1)" itens={ITENS_OBJETO} marcados={d.itens_objeto} mudar={(i, s) => marcar("itens_objeto", i, s)} />
          <Campo rotulo="Itens a mais (um por linha)">
            <textarea className="campo" rows={2} value={d.itens_extras.join("\n")} onChange={(e) => mudar("itens_extras", e.target.value.split("\n"))} placeholder="Integração com o WhatsApp" />
          </Campo>
          <Lista titulo="Escopo (cláusula 2)" itens={ITENS_ESCOPO} marcados={d.itens_escopo} mudar={(i, s) => marcar("itens_escopo", i, s)} />
        </Secao>

        <Secao titulo="4. Prazo e pagamento">
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Prazo" erro={erro("prazo")}>
              <input id="ct-prazo_quantidade" type="number" min={1} max={999} className="campo num" value={d.prazo_quantidade ?? ""} onChange={(e) => mudar("prazo_quantidade", e.target.value ? Number(e.target.value) : null)} />
            </Campo>
            <Campo rotulo="Contado em">
              <select className="campo" value={d.prazo_unidade} onChange={(e) => mudar("prazo_unidade", e.target.value as UnidadePrazo)}>
                {(["dias corridos", "dias úteis", "semanas", "meses"] as UnidadePrazo[]).map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </Campo>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Valor total (R$)" erro={erro("valor_total")}>
              <input
                id="ct-valor_total"
                className="campo num"
                inputMode="decimal"
                value={valores.valor_total}
                onChange={(e) => {
                  setValores((v) => ({ ...v, valor_total: e.target.value }));
                  mudar("valor_total_centavos", deReais(e.target.value));
                }}
              />
            </Campo>
            <Campo rotulo="Revisões incluídas" erro={erro("numero_revisoes")}>
              <input id="ct-numero_revisoes" type="number" min={1} max={50} className="campo num" value={d.numero_revisoes ?? ""} onChange={(e) => mudar("numero_revisoes", e.target.value ? Number(e.target.value) : null)} />
            </Campo>
          </div>
          <Campo rotulo="Forma de pagamento" erro={erro("forma_pagamento")}>
            <input id="ct-forma_pagamento" className="campo" list="formas-pagamento" value={d.forma_pagamento} onChange={(e) => mudar("forma_pagamento", e.target.value)} placeholder="Pix" />
            <datalist id="formas-pagamento">
              {FORMAS_PAGAMENTO.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </Campo>
          <div className="grid grid-cols-2 rounded-[10px] bg-rebaixo p-0.5 text-[13px]" role="radiogroup" aria-label="Como paga">
            {(["avista", "entrada"] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={d.pagamento_modo === m} onClick={() => mudar("pagamento_modo", m)} className={`h-8 rounded-[8px] font-semibold ${d.pagamento_modo === m ? "bg-superficie shadow-[var(--sombra)]" : "text-tinta-3"}`}>
                {m === "avista" ? "À vista" : "Entrada + saldo"}
              </button>
            ))}
          </div>
          {d.pagamento_modo === "entrada" && (
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Entrada (R$)" erro={erro("entrada")}>
                <input
                  id="ct-entrada"
                  className="campo num"
                  inputMode="decimal"
                  value={valores.entrada}
                  onChange={(e) => {
                    setValores((v) => ({ ...v, entrada: e.target.value }));
                    mudar("entrada_centavos", deReais(e.target.value));
                  }}
                />
              </Campo>
              {txt("saldo_condicao", "O saldo é pago", { ph: "na entrega do projeto" })}
            </div>
          )}
        </Secao>

        <Secao titulo="5. Foro e data">
          {txt("foro_cidade_uf", "Foro (cidade/UF)", { ph: "São Paulo/SP" })}
          <div className="grid grid-cols-2 gap-3">
            {txt("local_assinatura", "Local da assinatura", { ph: "São Paulo" })}
            {txt("data", "Data", { tipo: "date" })}
          </div>
        </Secao>

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-[16px] border border-linha bg-superficie/95 p-3 shadow-[var(--sombra-alta)] backdrop-blur">
          <Enviar className="btn btn-acao">{id ? "Salvar" : "Salvar contrato"}</Enviar>
          {id ? (
            <Link href={`/contrato/${id}`} target="_blank" className={`btn ${prog.completo ? "btn-linha" : "btn-fantasma"}`} title={prog.completo ? "Abre a versão para imprimir ou salvar em PDF" : "Ainda tem campos vazios"}>
              Baixar PDF
            </Link>
          ) : (
            <span className="text-[13px] text-tinta-3">Salve para baixar o PDF.</span>
          )}
        </div>
      </Form>

      <div className="min-w-0 xl:sticky xl:top-6 xl:max-h-[calc(100svh-48px)] xl:overflow-y-auto">
        <Papel montado={montado} aoClicar={focar} />
      </div>
    </div>
  );
}

function Secao({ titulo, sub, children }: { titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="caixa p-5">
      <h2 className="text-[16px]">{titulo}</h2>
      {sub && <p className="text-[13px] text-tinta-3">{sub}</p>}
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Lista({ titulo, itens, marcados, mudar }: { titulo: string; itens: readonly string[]; marcados: string[]; mudar: (item: string, sim: boolean) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-medium text-tinta-2">{titulo}</legend>
      <div className="flex flex-col gap-1.5">
        {itens.map((i) => (
          <label key={i} className="flex items-start gap-2 text-[14px]">
            <input type="checkbox" className="mt-1 accent-[var(--acao)]" checked={marcados.includes(i)} onChange={(e) => mudar(i, e.target.checked)} />
            <span>{i.replace(/[;.]$/, "")}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
