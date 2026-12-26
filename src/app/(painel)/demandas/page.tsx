import Link from "next/link";
import { Suspense } from "react";

import { FormDemanda, FormRecorrente, LinhaDemanda } from "@/components/demandas";
import { FiltroUrl } from "@/components/filtro-url";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Cabecalho, Vazio } from "@/components/ui";
import { hoje } from "@/lib/datas";
import { db } from "@/lib/db";
import { contarVisoes, ehVisao, gerarRecorrentes, listarDemandas, opcoesDemandas, VISOES, type Visao } from "@/lib/demandas";

export const metadata = { title: "Demandas" };

type Busca = { visao?: string; cliente?: string; resp?: string };

export default async function Demandas({ searchParams }: { searchParams: Promise<Busca> }) {
  const b = await searchParams;
  const visao: Visao = ehVisao(b.visao) ? b.visao : "semana";
  const filtros = { clienteId: b.cliente || null, responsavel: b.resp || null };
  await gerarRecorrentes();
  const [lista, contagem, op, recorrentes] = await Promise.all([listarDemandas({ visao, ...filtros, semPausados: true }), contarVisoes({ ...filtros, semPausados: true }), opcoesDemandas(), db.demandaRecorrente.count({ where: { ativa: true } })]);
  const hojeMs = hoje().getTime();
  const q = (v: Visao) => {
    const p = new URLSearchParams({ visao: v, ...(b.cliente ? { cliente: b.cliente } : {}), ...(b.resp ? { resp: b.resp } : {}) });
    return `/demandas?${p}`;
  };
  const info = VISOES.find((v) => v.id === visao)!;

  return (
    <>
      <Cabecalho
        sobre="Studio"
        titulo="Demandas"
        sub="O que precisa ser feito, para quem, por quem e até quando. Agentes criam e atualizam pela API; tudo fica no histórico."
        acoes={
          <>
            <Gaveta rotulo="Recorrente" icone="repetir" botao="btn btn-linha" titulo="Nova demanda recorrente" descricao="Social media, manutenção, relatório: a demanda aparece sozinha antes do prazo.">
              <FormRecorrente op={op} clienteId={b.cliente} />
            </Gaveta>
            <Gaveta rotulo="Nova demanda" titulo="Nova demanda">
              <FormDemanda op={op} clienteId={b.cliente} />
            </Gaveta>
          </>
        }
      />

      <nav aria-label="Visões" className="-mx-1 mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-linha px-1 [scrollbar-width:none]">
        {VISOES.map((v) => {
          const ativa = v.id === visao;
          const n = contagem[v.id];
          return (
            <Link
              key={v.id}
              href={q(v.id)}
              aria-current={ativa ? "page" : undefined}
              title={v.texto}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 pb-3 pt-1 text-[14px] font-semibold transition-colors ${ativa ? "border-acao text-tinta" : "border-transparent text-tinta-3 hover:text-tinta"}`}
            >
              {v.nome}
              {v.id !== "feitas" && !!n && <span className={`num rounded-full px-1.5 text-[11px] leading-[18px] ${v.id === "atrasadas" ? "bg-erro text-white" : "bg-rebaixo text-tinta-2"}`}>{n}</span>}
            </Link>
          );
        })}
        <Link href="/demandas/recorrentes" className="-mb-px ml-auto flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 pb-3 pt-1 text-[14px] font-semibold text-tinta-3 hover:text-tinta">
          <Icone nome="repetir" /> Recorrentes
          {!!recorrentes && <span className="num rounded-full bg-rebaixo px-1.5 text-[11px] leading-[18px] text-tinta-2">{recorrentes}</span>}
        </Link>
      </nav>

      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="mr-auto text-[14px] text-tinta-3">{info.texto}</p>
        <Suspense>
          <FiltroUrl nome="cliente" rotulo="Cliente" todos="Todos" opcoes={op.clientes} />
          <FiltroUrl nome="resp" rotulo="Responsável" todos="Todos" opcoes={op.responsaveis.map((r) => ({ id: r.nome, nome: r.nome }))} />
        </Suspense>
      </div>

      {lista.length ? (
        <ul className="caixa escalonado divide-y divide-linha">
          {lista.map((d) => (
            <LinhaDemanda key={d.id} d={d} hojeMs={hojeMs} />
          ))}
        </ul>
      ) : (
        <Vazio
          icone="demandas"
          titulo={visao === "atrasadas" ? "Nada atrasado" : visao === "hoje" ? "Nada para hoje" : "Nenhuma demanda aqui"}
          texto={contagem.abertas ? <Link href={q("abertas")} className="link">Ver todas as abertas ({contagem.abertas})</Link> : "Crie a primeira demanda ou uma recorrente para as entregas que se repetem."}
        />
      )}
    </>
  );
}
