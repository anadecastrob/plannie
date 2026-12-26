import { Suspense } from "react";

import { moverIdeia, removerIdeia } from "@/acoes/conteudo";
import { Confirmar, Enviar } from "@/components/cliente";
import { AbasConteudo, FormIdeia, FormVariasIdeias } from "@/components/conteudo";
import { QuadroIdeias } from "@/components/conteudo-cliente";
import { FiltroUrl } from "@/components/filtro-url";
import { Gaveta } from "@/components/gaveta";
import { Cabecalho, dataHora } from "@/components/ui";
import { opcoesConteudo } from "@/lib/conteudo";
import { FONTES, nomeFonte } from "@/lib/conteudo-tipos";
import { db } from "@/lib/db";
import { lerPausados } from "@/lib/pausados";
import { marcaPausada } from "@/lib/recursos";

export const metadata = { title: "Banco de ideias" };

export default async function Ideias({ searchParams }: { searchParams: Promise<{ marca?: string; fonte?: string; q?: string }> }) {
  const b = await searchParams;
  const onde = { ...(b.marca ? { marca: b.marca } : {}), ...(b.fonte ? { fonte: b.fonte } : {}), ...(b.q ? { OR: [{ titulo: { contains: b.q } }, { descricao: { contains: b.q } }] } : {}) };
  const incluir = { posts: { select: { status: true } }, eventos: { orderBy: { criadoEm: "desc" as const }, take: 6 } };
  const pausados = await lerPausados();
  const [ideiasTodas, descartadasTodas, op] = await Promise.all([
    db.ideia.findMany({ where: { status: { not: "DESCARTADA" }, ...onde }, orderBy: [{ atualizadoEm: "desc" }], include: incluir, take: 400 }),
    db.ideia.findMany({ where: { status: "DESCARTADA", ...onde }, orderBy: { atualizadoEm: "desc" }, take: 30 }),
    opcoesConteudo(),
  ]);
  const ideias = ideiasTodas.filter((i) => !marcaPausada(i.marca, pausados));
  const descartadas = descartadasTodas.filter((i) => !marcaPausada(i.marca, pausados));
  return (
    <>
      <Cabecalho
        sobre="Conteúdo"
        titulo="Banco de ideias"
        sub="Temas das suas notas, dos seus agentes ou seus. Passe para A fazer e os agentes produzem; quando o post nasce, a ideia anda sozinha."
        acoes={
          <>
            <Gaveta rotulo="Várias de uma vez" icone="lista" botao="btn btn-linha" titulo="Várias ideias">
              <FormVariasIdeias op={op} />
            </Gaveta>
            <Gaveta rotulo="Nova ideia" titulo="Nova ideia">
              <FormIdeia op={op} />
            </Gaveta>
          </>
        }
      />
      <AbasConteudo aba="/conteudo/ideias" />
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <form className="min-w-[200px] flex-1" role="search">
          <input name="q" className="campo" defaultValue={b.q ?? ""} placeholder="Buscar nas ideias…" aria-label="Buscar nas ideias" />
          {b.marca && <input type="hidden" name="marca" value={b.marca} />}
          {b.fonte && <input type="hidden" name="fonte" value={b.fonte} />}
        </form>
        <Suspense>
          <FiltroUrl nome="marca" rotulo="Marca" todos="Todas" opcoes={op.marcas.map((m) => ({ id: m, nome: m }))} />
          <FiltroUrl nome="fonte" rotulo="De onde" todos="Tudo" opcoes={FONTES.map((f) => ({ id: f.id, nome: f.nome }))} />
        </Suspense>
      </div>
      <QuadroIdeias
        ideias={ideias.map((i) => ({ id: i.id, titulo: i.titulo, descricao: i.descricao, marca: i.marca, rede: i.rede, tema: i.tema, fonte: nomeFonte(i.fonte), status: i.status, responsavel: i.responsavel, posts: i.posts.filter((p) => p.status !== "CANCELADO").length, noAr: i.posts.filter((p) => p.status === "POSTADO").length }))}
        editar={Object.fromEntries(
          ideias.map((i) => [
            i.id,
            <Gaveta key={i.id} rotulo="Abrir" icone={null} botao="btn btn-fantasma btn-sm" titulo={i.titulo} descricao={`${nomeFonte(i.fonte)} · ${i.criadaPor} em ${dataHora(i.criadoEm)}`}>
              <FormIdeia i={i} op={op} />
              {!!i.eventos.length && (
                <ol className="mt-6 flex flex-col gap-2 border-t border-linha pt-4 text-[13px]">
                  {i.eventos.map((e) => (
                    <li key={e.id}>
                      <span className="font-semibold">{e.quem}</span> <span className="text-tinta-3">· {dataHora(e.criadoEm)}</span>
                      <p className="whitespace-pre-wrap text-tinta-2">{e.texto}</p>
                    </li>
                  ))}
                </ol>
              )}
              <div className="mt-6 flex flex-wrap gap-2 border-t border-linha pt-4">
                <form action={moverIdeia.bind(null, i.id, "DESCARTADA")}>
                  <Enviar className="btn btn-linha btn-sm">Descartar</Enviar>
                </form>
                <form action={removerIdeia.bind(null, i.id)}>
                  <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Apagar de vez?">
                    Apagar
                  </Confirmar>
                </form>
              </div>
            </Gaveta>,
          ]),
        )}
      />
      {!!descartadas.length && (
        <details className="mt-8">
          <summary className="cursor-pointer text-[14px] font-semibold text-tinta-3">Descartadas ({descartadas.length})</summary>
          <ul className="caixa mt-3 divide-y divide-linha">
            {descartadas.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-4 py-2.5 text-[14px]">
                <span className="min-w-0 flex-1 truncate">{i.titulo}</span>
                <form action={moverIdeia.bind(null, i.id, "IDEIA")}>
                  <Enviar className="btn btn-fantasma btn-sm">Trazer de volta</Enviar>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
