import Link from "next/link";
import { Suspense } from "react";

import { AbasConteudo, Miniatura, SeloRede } from "@/components/conteudo";
import { FiltroUrl } from "@/components/filtro-url";
import { Cabecalho, Caixa, Vazio } from "@/components/ui";
import { desempenho, opcoesConteudo, type LinhaDesempenho } from "@/lib/conteudo";
import { formato, REDES, rede } from "@/lib/conteudo-tipos";
import { dataCurta } from "@/lib/datas";
import { brl } from "@/lib/etapas";
import { lerPausados } from "@/lib/pausados";
import { marcaPausada } from "@/lib/recursos";

export const metadata = { title: "Desempenho do conteúdo" };

const ORDENS = [
  { id: "views", nome: "Visualizações" },
  { id: "engajamento", nome: "Engajamento" },
  { id: "salvamentos", nome: "Salvamentos" },
  { id: "compartilhamentos", nome: "Compartilhamentos" },
] as const;
const PERIODOS = [
  { id: "30", nome: "30 dias" },
  { id: "90", nome: "90 dias" },
  { id: "365", nome: "1 ano" },
];
const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("pt-BR"));
const pct = (n: number | null) => (n === null ? "—" : `${(n * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);

function media(linhas: LinhaDesempenho[], chave: (l: LinhaDesempenho) => string) {
  const g = new Map<string, number[]>();
  for (const l of linhas) if (l.n.visualizacoes !== null && l.n.visualizacoes !== undefined) g.set(chave(l), [...(g.get(chave(l)) ?? []), l.n.visualizacoes]);
  return [...g].map(([nome, v]) => ({ nome, media: v.reduce((a, b) => a + b, 0) / v.length, posts: v.length })).sort((a, b) => b.media - a.media);
}

export default async function Desempenho({ searchParams }: { searchParams: Promise<{ marca?: string; rede?: string; dias?: string; ordem?: string }> }) {
  const b = await searchParams;
  const ordem = ORDENS.some((o) => o.id === b.ordem) ? b.ordem! : "views";
  const dias = PERIODOS.some((p) => p.id === b.dias) ? Number(b.dias) : 90;
  const [d, op, pausados] = await Promise.all([desempenho({ marca: b.marca, rede: b.rede, dias }), opcoesConteudo(), lerPausados()]);
  const linhas = d.linhas.filter((l) => !marcaPausada(l.post.marca, pausados));
  const semNumeros = d.semNumeros.filter((p) => !marcaPausada(p.marca, pausados));
  const valor = (l: LinhaDesempenho) => (ordem === "engajamento" ? (l.taxa ?? -1) : ordem === "salvamentos" ? (l.n.salvamentos ?? -1) : ordem === "compartilhamentos" ? (l.n.compartilhamentos ?? -1) : (l.n.visualizacoes ?? -1));
  const lista = [...linhas].sort((x, y) => valor(y) - valor(x));
  const topo = Math.max(1, ...linhas.map((l) => l.n.visualizacoes ?? 0));
  const soma = (f: (l: LinhaDesempenho) => number) => linhas.reduce((a, l) => a + f(l), 0);
  const investir = [...linhas].filter((l) => (l.contraMedia ?? 0) >= 1.3 && !l.n.investido).sort((x, y) => (y.contraMedia ?? 0) - (x.contraMedia ?? 0)).slice(0, 3);
  const q = (o: string) => `/conteudo/desempenho?${new URLSearchParams({ ...(b.marca ? { marca: b.marca } : {}), ...(b.rede ? { rede: b.rede } : {}), ...(b.dias ? { dias: b.dias } : {}), ordem: o })}`;
  const grupos = [
    { titulo: "Por formato", dados: media(linhas, (l) => formato(l.post.formato).nome) },
    { titulo: "Por rede", dados: media(linhas, (l) => rede(l.post.rede).nome) },
    { titulo: "Por tema", dados: media(linhas.filter((l) => l.post.tema), (l) => l.post.tema!) },
  ].filter((g) => g.dados.length > 1);

  return (
    <>
      <Cabecalho sobre="Conteúdo" titulo="Desempenho" sub="Qual post rendeu mais. Os números são os registrados por você ou pelos agentes em cada post." />
      <AbasConteudo aba="/conteudo/desempenho" />
      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <Suspense>
          <FiltroUrl nome="marca" rotulo="Marca" todos="Todas" opcoes={op.marcas.map((m) => ({ id: m, nome: m }))} />
          <FiltroUrl nome="rede" rotulo="Rede" todos="Todas" opcoes={REDES.map((r) => ({ id: r.id, nome: r.nome }))} />
          <FiltroUrl nome="dias" rotulo="Período" todos="90 dias" opcoes={PERIODOS.filter((p) => p.id !== "90")} />
        </Suspense>
      </div>
      {linhas.length ? (
        <>
          <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { k: "Posts com números", v: num(linhas.length) },
              { k: "Visualizações", v: num(soma((l) => l.n.visualizacoes ?? 0)) },
              { k: "Interações", v: num(soma((l) => l.inter)) },
              { k: "Investido", v: brl(soma((l) => l.n.investido ?? 0)) },
            ].map((x) => (
              <div key={x.k} className="caixa p-5">
                <dt className="rotulo">{x.k}</dt>
                <dd className="num mt-2 text-[26px] font-medium leading-none">{x.v}</dd>
              </div>
            ))}
          </dl>
          {!!investir.length && (
            <Caixa titulo="Vale impulsionar" icone="alvo" sub="Passaram bem da média da própria marca e rede sem investimento. É uma sugestão pelos números, não uma garantia." className="mb-6">
              <ul className="flex flex-col gap-2.5">
                {investir.map((l) => (
                  <li key={l.post.id}>
                    <Link href={`/conteudo/posts/${l.post.id}`} className="flex items-center gap-3 rounded-[10px] px-1 py-1 hover:bg-rebaixo/60">
                      <SeloRede id={l.post.rede} />
                      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{l.post.titulo}</span>
                      <span className="num text-[14px]">{num(l.n.visualizacoes)} views</span>
                      <span className="selo selo-ok">{l.contraMedia!.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x a média</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Caixa>
          )}
          <Caixa
            titulo="Posts"
            icone="grafico"
            corpo="p-0"
            acoes={
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ordenar por">
                {ORDENS.map((o) => (
                  <Link key={o.id} href={q(o.id)} aria-current={o.id === ordem ? "true" : undefined} className={`btn btn-sm ${o.id === ordem ? "btn-acao" : "btn-linha"}`}>
                    {o.nome}
                  </Link>
                ))}
              </div>
            }
          >
            <ol className="divide-y divide-linha">
              {lista.map((l, i) => (
                <li key={l.post.id}>
                  <Link href={`/conteudo/posts/${l.post.id}`} className="flex items-center gap-3.5 px-4 py-3 hover:bg-rebaixo/50 sm:px-5">
                    <span className="num w-6 shrink-0 text-[14px] text-tinta-3">{i + 1}</span>
                    <Miniatura midias={l.post.midias} className="h-[60px] w-12 shrink-0 rounded-[8px]" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <SeloRede id={l.post.rede} />
                        <span className="truncate text-[14.5px] font-semibold">{l.post.titulo}</span>
                      </span>
                      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-rebaixo">
                        <span className="block h-full rounded-full bg-[var(--serie-entrou)]" style={{ width: `${Math.max(1, ((l.n.visualizacoes ?? 0) / topo) * 100)}%` }} />
                      </span>
                      <span className="mt-1.5 flex flex-wrap gap-x-3 text-[12.5px] text-tinta-3">
                        <span>{dataCurta(l.post.postadoEm)}</span>
                        <span>{num(l.inter)} interações</span>
                        {l.n.salvamentos !== null && l.n.salvamentos !== undefined && <span>{num(l.n.salvamentos)} salvos</span>}
                        {!!l.n.investido && <span>{brl(l.n.investido)} investidos</span>}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="num block text-[17px] font-medium">{num(l.n.visualizacoes)}</span>
                      <span className="num block text-[12px] text-tinta-3">{pct(l.taxa)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </Caixa>
          {!!grupos.length && (
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              {grupos.map((g) => (
                <Caixa key={g.titulo} titulo={g.titulo} sub="Média de visualizações por post.">
                  <ul className="flex flex-col gap-3">
                    {g.dados.slice(0, 6).map((x) => (
                      <li key={x.nome}>
                        <span className="mb-1 flex justify-between gap-3 text-[13.5px]">
                          <span className="truncate font-medium">
                            {x.nome} <span className="text-tinta-3">({x.posts})</span>
                          </span>
                          <span className="num">{num(Math.round(x.media))}</span>
                        </span>
                        <span className="block h-1.5 overflow-hidden rounded-full bg-rebaixo">
                          <span className="block h-full rounded-full bg-[var(--serie-entrou)]" style={{ width: `${Math.max(2, (x.media / g.dados[0].media) * 100)}%` }} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </Caixa>
              ))}
            </div>
          )}
        </>
      ) : (
        <Vazio icone="grafico" titulo="Nenhum post com números ainda" texto="Abra um post publicado e registre visualizações e interações, ou peça ao agente." />
      )}
      {!!semNumeros.length && (
        <Caixa titulo="Postados sem números" className="mt-6" corpo="p-0" sub="Os agentes também veem esta lista na fila deles.">
          <ul className="divide-y divide-linha">
            {semNumeros.slice(0, 12).map((p) => (
              <li key={p.id}>
                <Link href={`/conteudo/posts/${p.id}`} className="flex items-center gap-3 px-5 py-3 text-[14px] hover:bg-rebaixo/50">
                  <SeloRede id={p.rede} />
                  <span className="min-w-0 flex-1 truncate font-medium">{p.titulo}</span>
                  <span className="text-[13px] text-tinta-3">{dataCurta(p.postadoEm)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Caixa>
      )}
    </>
  );
}
