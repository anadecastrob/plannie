import Link from "next/link";
import { Suspense } from "react";

import { AbasConteudo, CartaoPost, FormPost, LinhaPost } from "@/components/conteudo";
import { FiltroUrl } from "@/components/filtro-url";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Cabecalho, Vazio } from "@/components/ui";
import { atencaoConteudo, INCLUI_POST, opcoesConteudo, postsEntre, segundaDe, somarDias } from "@/lib/conteudo";
import { ETAPAS_POST, estadoPost, REDES } from "@/lib/conteudo-tipos";
import { dia, isoDia } from "@/lib/datas";
import { db } from "@/lib/db";
import { lerPausados } from "@/lib/pausados";
import { marcaPausada } from "@/lib/recursos";

export const metadata = { title: "Conteúdo" };

const VISTAS = [
  { id: "semana", nome: "Semana" },
  { id: "dia", nome: "Dia" },
  { id: "etapas", nome: "Etapas" },
] as const;
type Vista = (typeof VISTAS)[number]["id"];
type Busca = { vista?: string; dia?: string; marca?: string; rede?: string; resp?: string; novo?: string };

const nomeDia = (iso: string, o: Intl.DateTimeFormatOptions) => dia(iso).toLocaleDateString("pt-BR", { ...o, timeZone: "UTC" }).replace(/\./g, "");

export default async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  const b = await searchParams;
  const vista: Vista = VISTAS.some((v) => v.id === b.vista) ? (b.vista as Vista) : "semana";
  const hojeIso = isoDia();
  const foco = /^\d{4}-\d{2}-\d{2}$/.test(b.dia ?? "") && !Number.isNaN(dia(b.dia!).getTime()) ? b.dia! : hojeIso;
  const seg = segundaDe(foco);
  const filtro = { marca: b.marca || null, rede: b.rede || null, responsavel: b.resp || null };
  const ondeFiltro = { ...(filtro.marca ? { marca: filtro.marca } : {}), ...(filtro.rede ? { rede: filtro.rede } : {}), ...(filtro.responsavel ? { responsavel: filtro.responsavel } : {}) };
  const pausados = await lerPausados();
  const [postsTodos, semDataTodos, etapasTodas, atencao, op, ideia, agendadosPausados] = await Promise.all([
    vista === "dia" ? postsEntre(foco, foco, filtro) : vista === "semana" ? postsEntre(seg, somarDias(seg, 6), filtro) : Promise.resolve([]),
    vista === "etapas" ? Promise.resolve([]) : db.post.findMany({ where: { publicarEm: null, status: { notIn: ["POSTADO", "CANCELADO"] }, ...ondeFiltro }, include: INCLUI_POST, orderBy: { atualizadoEm: "desc" }, take: 12 }),
    vista === "etapas"
      ? db.post.findMany({ where: { ...ondeFiltro, OR: [{ status: { in: ["RASCUNHO", "EM_PRODUCAO", "REVISAR", "APROVADO", "AGENDADO", "FALHOU"] } }, { status: "POSTADO", postadoEm: { gte: new Date(Date.now() - 14 * 86_400_000) } }] }, include: INCLUI_POST, orderBy: [{ publicarEm: { sort: "asc", nulls: "last" } }], take: 300 })
      : Promise.resolve([]),
    atencaoConteudo(pausados),
    opcoesConteudo(),
    b.novo ? db.ideia.findUnique({ where: { id: b.novo } }) : Promise.resolve(null),
    db.post.findMany({ where: { status: { in: ["AGENDADO", "APROVADO"] }, publicarEm: { gte: new Date() } }, select: { id: true, titulo: true, marca: true, publicarEm: true }, orderBy: { publicarEm: "asc" } }),
  ]);
  // Marcas pausadas saem das listas. Post delas que ainda vai ao ar fica avisado.
  const naTela = <T extends { marca: string }>(l: T[]) => l.filter((p) => !marcaPausada(p.marca, pausados));
  const [posts, semData, etapas] = [naTela(postsTodos), naTela(semDataTodos), naTela(etapasTodas)];
  const aindaSaem = agendadosPausados.filter((p) => marcaPausada(p.marca, pausados));
  const agoraMs = Date.now();
  const url = (x: Partial<Busca>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ vista, dia: foco, marca: b.marca, rede: b.rede, resp: b.resp, ...x })) if (v && !(k === "vista" && v === "semana") && !(k === "dia" && v === hojeIso)) p.set(k, v);
    return `/conteudo${p.size ? `?${p}` : ""}`;
  };
  const passo = vista === "dia" ? 1 : 7;
  const titulo = vista === "dia" ? nomeDia(foco, { weekday: "long", day: "numeric", month: "long" }) : `${nomeDia(seg, { day: "numeric", month: "short" })} a ${nomeDia(somarDias(seg, 6), { day: "numeric", month: "short" })}`;
  const contagem = (estado: string) => posts.filter((p) => estadoPost(p, agoraMs).id === estado).length;

  return (
    <>
      <Cabecalho
        titulo="Conteúdo"
        sub="O que vai ao ar, quando, com que imagem e legenda. Os agentes sobem e atualizam; a publicação é feita por eles nas redes."
        acoes={
          <Gaveta rotulo="Novo post" titulo="Novo post" largura={620}>
            <FormPost op={op} diaInicial={vista === "dia" ? foco : undefined} />
          </Gaveta>
        }
      />
      <AbasConteudo aba="/conteudo" />

      {ideia && (
        <section className="caixa mb-6 p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <p className="rotulo">Criar post da ideia</p>
              <h2 className="mt-1 text-[18px]">{ideia.titulo}</h2>
            </div>
            <Link href="/conteudo/ideias" className="btn btn-fantasma btn-sm">
              Voltar às ideias
            </Link>
          </div>
          <FormPost op={op} ideia={ideia} />
        </section>
      )}

      {aindaSaem.length > 0 && (
        <details className="mb-6 rounded-[12px] bg-alerta-suave px-4 py-3 text-[14px] text-alerta">
          <summary className="cursor-pointer font-semibold">
            {aindaSaem.length} {aindaSaem.length === 1 ? "post de marca pausada ainda está agendado" : "posts de marcas pausadas ainda estão agendados"}
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {aindaSaem.map((p) => (
              <li key={p.id}>
                <Link href={`/conteudo/posts/${p.id}`} className="hover:underline">
                  {nomeDia(isoDia(p.publicarEm!), { day: "numeric", month: "short" })} · {p.marca} · {p.titulo}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      {atencao.total > 0 && (
        <ul className="mb-6 flex flex-wrap gap-2.5 text-[13.5px]">
          {atencao.semConfirmacao > 0 && (
            <li>
              <Link href={url({ vista: "etapas" })} className="flex items-center gap-2 rounded-[12px] bg-erro-suave px-3.5 py-2.5 font-medium text-erro">
                <Icone nome="alerta" /> {atencao.semConfirmacao} {atencao.semConfirmacao === 1 ? "post passou da hora" : "posts passaram da hora"} sem confirmação
              </Link>
            </li>
          )}
          {atencao.falhou > 0 && (
            <li>
              <Link href={url({ vista: "etapas" })} className="flex items-center gap-2 rounded-[12px] bg-erro-suave px-3.5 py-2.5 font-medium text-erro">
                <Icone nome="alerta" /> {atencao.falhou} não {atencao.falhou === 1 ? "foi" : "foram"} ao ar
              </Link>
            </li>
          )}
          {atencao.revisar > 0 && (
            <li>
              <Link href={url({ vista: "etapas" })} className="flex items-center gap-2 rounded-[12px] bg-alerta-suave px-3.5 py-2.5 font-medium text-alerta">
                <Icone nome="relogio" /> {atencao.revisar} para você revisar
              </Link>
            </li>
          )}
        </ul>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex rounded-[12px] bg-rebaixo p-1" role="group" aria-label="Visão">
          {VISTAS.map((v) => (
            <Link key={v.id} href={url({ vista: v.id })} aria-current={v.id === vista ? "true" : undefined} className={`rounded-[9px] px-3.5 py-1.5 text-[13.5px] font-semibold ${v.id === vista ? "bg-superficie shadow-[var(--sombra)]" : "text-tinta-3 hover:text-tinta"}`}>
              {v.nome}
            </Link>
          ))}
        </div>
        {vista !== "etapas" && (
          <div className="flex items-center gap-2">
            <Link href={url({ dia: somarDias(foco, -passo) })} className="btn btn-linha btn-sm" aria-label={vista === "dia" ? "Dia anterior" : "Semana anterior"}>
              ←
            </Link>
            <h2 className="min-w-[150px] text-center text-[17px] first-letter:uppercase">{titulo}</h2>
            <Link href={url({ dia: somarDias(foco, passo) })} className="btn btn-linha btn-sm" aria-label={vista === "dia" ? "Próximo dia" : "Próxima semana"}>
              →
            </Link>
            {foco !== hojeIso && (
              <Link href={url({ dia: hojeIso })} className="btn btn-fantasma btn-sm">
                Hoje
              </Link>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:ml-auto">
          <Suspense>
            <FiltroUrl nome="marca" rotulo="Marca" todos="Todas" opcoes={op.marcas.map((m) => ({ id: m, nome: m }))} />
            <FiltroUrl nome="rede" rotulo="Rede" todos="Todas" opcoes={REDES.map((r) => ({ id: r.id, nome: r.nome }))} />
          </Suspense>
        </div>
      </div>

      {vista === "semana" && (
        <>
          <ol className="grid gap-2.5 lg:grid-cols-7">
            {Array.from({ length: 7 }, (_, n) => somarDias(seg, n)).map((d) => {
              const doDia = posts.filter((p) => isoDia(p.publicarEm!) === d);
              const ehHoje = d === hojeIso;
              return (
                <li key={d} className={`flex min-w-0 flex-col rounded-[16px] p-2 ${ehHoje ? "bg-acao-suave" : "bg-rebaixo/60"} ${doDia.length ? "" : "max-lg:hidden"}`}>
                  <Link href={url({ vista: "dia", dia: d })} className="mb-2 flex items-baseline justify-between px-1.5 pt-1 hover:underline" aria-label={`Abrir ${nomeDia(d, { weekday: "long", day: "numeric", month: "long" })}`}>
                    <span className={`text-[12px] font-semibold uppercase tracking-[0.06em] ${ehHoje ? "text-tinta" : "text-tinta-3"}`}>{ehHoje ? "Hoje" : nomeDia(d, { weekday: "short" })}</span>
                    <span className="num text-[17px] font-medium">{Number(d.slice(8))}</span>
                  </Link>
                  <div className="flex flex-1 flex-col gap-2 lg:min-h-[220px]">
                    {doDia.map((p) => (
                      <CartaoPost key={p.id} p={p} agoraMs={agoraMs} />
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
          {posts.length ? (
            <p className="mt-4 text-[13px] text-tinta-3">
              {posts.length} {posts.length === 1 ? "post" : "posts"} na semana: {contagem("POSTADO")} {contagem("POSTADO") === 1 ? "postado" : "postados"}, {contagem("AGENDADO")} {contagem("AGENDADO") === 1 ? "agendado" : "agendados"}, {contagem("REVISAR")} para revisar
              {contagem("SEM_CONFIRMACAO") ? `, ${contagem("SEM_CONFIRMACAO")} sem confirmação` : ""}.
            </p>
          ) : (
            <div className="mt-5">
              <Vazio icone="conteudo" titulo="Nenhum post nesta semana" texto="Quando um agente subir um post com data, ele aparece aqui." />
            </div>
          )}
        </>
      )}

      {vista === "dia" &&
        (posts.length ? (
          <ol className="escalonado flex flex-col gap-3.5">
            {posts.map((p) => (
              <li key={p.id}>
                <LinhaPost p={p} agoraMs={agoraMs} />
              </li>
            ))}
          </ol>
        ) : (
          <Vazio icone="conteudo" titulo={foco === hojeIso ? "Nenhum post para hoje" : "Nenhum post neste dia"} texto={<Link href={url({ vista: "semana" })} className="link">Ver a semana</Link>} />
        ))}

      {vista === "etapas" && (
        <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-10 sm:px-10">
          <div className="grid min-w-[1180px] grid-cols-6 gap-2.5 max-md:min-w-0 max-md:grid-cols-1">
            {ETAPAS_POST.map((e) => {
              const daqui = etapas.filter((p) => p.status === e.id || (e.id === "AGENDADO" && p.status === "FALHOU"));
              return (
                <section key={e.id} aria-label={e.nome} className="flex flex-col rounded-[16px] bg-rebaixo/60 p-2">
                  <header className="flex items-center justify-between px-1.5 pb-2.5 pt-1.5">
                    <h2 className="flex items-center gap-2 text-[13.5px]">
                      <span className="h-2 w-2 rounded-full" style={{ background: e.ponto }} /> {e.nome}
                    </h2>
                    <span className="num rounded-full bg-superficie px-2 text-[12px] leading-5 text-tinta-2">{daqui.length}</span>
                  </header>
                  <div className="flex flex-col gap-2">
                    {daqui.map((p) => (
                      <div key={p.id}>
                        <CartaoPost p={p} agoraMs={agoraMs} />
                        {p.publicarEm && <p className="num px-1.5 pt-1 text-[11.5px] text-tinta-3">{nomeDia(isoDia(p.publicarEm), { weekday: "short", day: "numeric", month: "short" })}</p>}
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {!!semData.length && (
        <section className="mt-10">
          <h2 className="mb-1 text-[19px]">Sem data</h2>
          <p className="mb-4 text-[14px] text-tinta-3">Posts em produção que ainda não têm dia marcado.</p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {semData.map((p) => (
              <li key={p.id}>
                <CartaoPost p={p} agoraMs={agoraMs} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
