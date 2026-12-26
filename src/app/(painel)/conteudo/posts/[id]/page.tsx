import Link from "next/link";
import { notFound } from "next/navigation";

import { anotarNoPost, aprovarAgendado, mudarEtapa, moverMidia, removerMidia, removerPost } from "@/acoes/conteudo";
import { Confirmar, Copiar, Enviar, Form } from "@/components/cliente";
import { Caminho, FormAjuste, FormNumeros, FormPost, FormPostado, SeloEstado, SeloRede } from "@/components/conteudo";
import { EnviarArquivos, Passos, Previa } from "@/components/conteudo-cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Avatar, Cabecalho, Caixa, dataHora } from "@/components/ui";
import { INCLUI_POST, opcoesConteudo, segundaDe } from "@/lib/conteudo";
import { CAMPOS_NUMERO, engajamento, formato, horaDe, interacoes, rede, statusPost, type NumerosPost } from "@/lib/conteudo-tipos";
import { dataCurta, dia, isoDia } from "@/lib/datas";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";

export const metadata = { title: "Post" };

export default async function Post({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [p, op, eventos] = await Promise.all([db.post.findUnique({ where: { id }, include: INCLUI_POST }), opcoesConteudo(), db.conteudoEvento.findMany({ where: { postId: id }, orderBy: { criadoEm: "desc" }, take: 60 })]);
  if (!p) notFound();
  const n = p.numeros[0] as (NumerosPost & { dia: Date; origem: string }) | undefined;
  const taxa = engajamento(n);
  const r = rede(p.rede);
  const quando = p.publicarEm ? `${dia(isoDia(p.publicarEm)).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })} às ${horaDe(p.publicarEm)}` : "Sem data marcada";
  const noCaminho = p.status !== "CANCELADO" && p.status !== "FALHOU";
  const ficha: [string, React.ReactNode][] = [
    ["Rede", `${r.nome}${p.conta ? ` · ${p.conta}` : ""}`],
    ["Formato", formato(p.formato).nome],
    ["Marca", p.marca],
    ["Responsável", p.responsavel ?? "—"],
    ...(p.tema ? ([["Tema", p.tema]] as [string, React.ReactNode][]) : []),
    ...(p.ideia ? ([["Ideia", <Link key="i" href="/conteudo/ideias" className="link">{p.ideia.titulo}</Link>]] as [string, React.ReactNode][]) : []),
    ["Aprovação", p.aprovadoEm ? `${p.aprovadoPor} em ${dataHora(p.aprovadoEm)}` : "Ainda não"],
    ...(p.postadoEm ? ([["Postado em", dataHora(p.postadoEm)]] as [string, React.ReactNode][]) : []),
    ["Criado por", `${p.criadoPor} em ${dataCurta(p.criadoEm)}`],
  ];
  return (
    <>
      <Cabecalho
        voltar={{ href: p.publicarEm ? `/conteudo?dia=${segundaDe(isoDia(p.publicarEm))}` : "/conteudo", texto: "Calendário" }}
        titulo={p.titulo}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <SeloRede id={p.rede} />
            <span className="first-letter:uppercase">{quando}</span>
            <SeloEstado p={p} agoraMs={Date.now()} />
          </span>
        }
        acoes={
          <>
            <Gaveta rotulo="Editar" icone={null} botao="btn btn-linha btn-sm" titulo="Editar post" largura={620}>
              <FormPost p={p} op={op} />
            </Gaveta>
            <form action={removerPost.bind(null, p.id)}>
              <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Apagar post e arquivos?">
                Apagar
              </Confirmar>
            </form>
          </>
        }
      />

      <div className="mb-6 flex flex-col gap-4">
        {noCaminho && <Caminho status={p.status} aprovado={!!p.aprovadoEm} />}
        {p.status === "FALHOU" && (
          <p className="flex items-start gap-2.5 rounded-[12px] bg-erro-suave px-4 py-3 text-[14px] text-erro">
            <Icone nome="alerta" className="mt-0.5 h-4 w-4 shrink-0" /> <span>Não foi ao ar. {p.falha || "O motivo não foi informado."}</span>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          {["RASCUNHO", "EM_PRODUCAO", "REVISAR"].includes(p.status) && (
            <form action={mudarEtapa.bind(null, p.id, "APROVADO")}>
              <Enviar className="btn btn-acao btn-sm">
                <Icone nome="feito" /> Aprovar
              </Enviar>
            </form>
          )}
          {p.status === "AGENDADO" && !p.aprovadoEm && (
            <form action={aprovarAgendado.bind(null, p.id)}>
              <Enviar className="btn btn-acao btn-sm">
                <Icone nome="feito" /> Aprovar
              </Enviar>
            </form>
          )}
          {["REVISAR", "APROVADO", "AGENDADO", "FALHOU"].includes(p.status) && (
            <Gaveta rotulo="Pedir ajuste" icone={null} botao="btn btn-linha btn-sm" titulo="Pedir ajuste">
              <FormAjuste id={p.id} />
            </Gaveta>
          )}
          {p.status !== "POSTADO" && p.status !== "CANCELADO" && (
            <Gaveta rotulo="Já foi postado" icone={null} botao="btn btn-linha btn-sm" titulo="Marcar como postado">
              <FormPostado id={p.id} link={p.link} />
            </Gaveta>
          )}
          {p.status === "APROVADO" && (
            <form action={mudarEtapa.bind(null, p.id, "AGENDADO")}>
              <Enviar className="btn btn-linha btn-sm">Está agendado</Enviar>
            </form>
          )}
          {["CANCELADO", "FALHOU"].includes(p.status) && (
            <form action={mudarEtapa.bind(null, p.id, "EM_PRODUCAO")}>
              <Enviar className="btn btn-linha btn-sm">Voltar para produção</Enviar>
            </form>
          )}
          {p.status === "POSTADO" && (
            <form action={mudarEtapa.bind(null, p.id, "AGENDADO")}>
              <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Não foi postado?">
                Desfazer postado
              </Confirmar>
            </form>
          )}
          {!["POSTADO", "CANCELADO"].includes(p.status) && (
            <form action={mudarEtapa.bind(null, p.id, "CANCELADO")}>
              <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Cancelar este post?">
                Cancelar
              </Confirmar>
            </form>
          )}
          {p.link && (
            <a href={p.link} target="_blank" rel="noopener noreferrer" className="btn btn-linha btn-sm">
              <Icone nome="abrir" /> Ver no {r.nome}
            </a>
          )}
          {p.legenda && <Copiar texto={p.legenda} rotulo="Copiar legenda" />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
          <Previa midias={p.midias} legenda={p.legenda} conta={p.conta} marca={p.marca} redeId={p.rede} titulo={p.titulo} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Caixa titulo="Passos" icone="demandas">
            <Passos postId={p.id} passos={p.passos.map((x) => ({ id: x.id, texto: x.texto, feito: x.feito, quem: x.feitoPor }))} />
          </Caixa>
          <Caixa titulo="Ficha" icone="livro">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2.5 text-[14px]">
              {ficha.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-tinta-3">{k}</dt>
                  <dd className="min-w-0 break-words">{v}</dd>
                </div>
              ))}
            </dl>
          </Caixa>
          <Caixa
            titulo="Números"
            icone="grafico"
            sub={n ? `Total até ${dataCurta(n.dia)}, por ${n.origem}.` : "Ainda sem números."}
            acoes={
              <Gaveta rotulo={n ? "Atualizar" : "Registrar"} icone={null} botao="btn btn-linha btn-sm" titulo="Números do post">
                <FormNumeros id={p.id} atual={n as never} />
              </Gaveta>
            }
          >
            {n ? (
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {CAMPOS_NUMERO.filter((c) => n[c.id] !== null && n[c.id] !== undefined).map((c) => (
                  <div key={c.id}>
                    <dt className="text-[12px] text-tinta-3">{c.nome}</dt>
                    <dd className="num mt-1 text-[20px] font-medium leading-none">{n[c.id]!.toLocaleString("pt-BR")}</dd>
                  </div>
                ))}
                <div>
                  <dt className="text-[12px] text-tinta-3">Interações</dt>
                  <dd className="num mt-1 text-[20px] font-medium leading-none">{interacoes(n).toLocaleString("pt-BR")}</dd>
                </div>
                {taxa !== null && (
                  <div>
                    <dt className="text-[12px] text-tinta-3">Engajamento</dt>
                    <dd className="num mt-1 text-[20px] font-medium leading-none">{(taxa * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</dd>
                  </div>
                )}
                {!!n.investido && (
                  <div>
                    <dt className="text-[12px] text-tinta-3">Investido</dt>
                    <dd className="num mt-1 text-[20px] font-medium leading-none">{brl(n.investido)}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-[14px] text-tinta-3">Depois de postado, você ou um agente registra visualizações, curtidas e salvamentos aqui.</p>
            )}
          </Caixa>
          <Caixa titulo="Arquivos" icone="conteudo" sub={p.midias.length ? `${p.midias.length} ${p.midias.length === 1 ? "arquivo" : "arquivos"}, na ordem em que aparecem.` : undefined}>
            {!!p.midias.length && (
              <ul className="mb-4 flex flex-col gap-1.5">
                {p.midias.map((m, i) => {
                  const telas = p.midias.filter((x) => !x.capa);
                  const pos = telas.findIndex((x) => x.id === m.id);
                  return (
                    <li key={m.id} className="flex items-center gap-2.5 text-[13.5px]">
                      <span className="num w-5 shrink-0 text-tinta-3">{m.capa ? "★" : pos + 1}</span>
                      <span className="min-w-0 flex-1 truncate" title={m.alt ?? m.nome}>
                        {m.nome}
                        {m.capa && <span className="ml-1.5 text-tinta-3">(capa)</span>}
                      </span>
                      {!m.capa && telas.length > 1 && (
                        <>
                          <form action={moverMidia.bind(null, m.id, p.id, -1)}>
                            <button className="btn btn-fantasma btn-sm h-8 w-8 p-0" disabled={pos === 0} aria-label={`Subir ${m.nome}`}>
                              ↑
                            </button>
                          </form>
                          <form action={moverMidia.bind(null, m.id, p.id, 1)}>
                            <button className="btn btn-fantasma btn-sm h-8 w-8 p-0" disabled={pos === telas.length - 1} aria-label={`Descer ${m.nome}`}>
                              ↓
                            </button>
                          </form>
                        </>
                      )}
                      <a href={`/midias/${m.id}?baixar=1`} className="btn btn-fantasma btn-sm" aria-label={`Baixar ${m.nome}`}>
                        Baixar
                      </a>
                      <form action={removerMidia.bind(null, m.id, p.id)}>
                        <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Remover?">
                          Remover
                        </Confirmar>
                      </form>
                      <span className="sr-only">{i}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <EnviarArquivos postId={p.id} />
          </Caixa>
          {p.observacoes && (
            <Caixa titulo="Roteiro e recados" icone="livro">
              <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed">{p.observacoes}</p>
            </Caixa>
          )}
          <Caixa titulo="Histórico" icone="atividade" sub="Quem fez o quê. Os agentes aparecem com o nome da chave.">
            <Form acao={anotarNoPost.bind(null, p.id)} limparAoSalvar className="mb-5 flex flex-col gap-2">
              <textarea name="texto" rows={2} className="campo" placeholder="Anotar…" required aria-label="Nova anotação" />
              <div>
                <Enviar className="btn btn-linha btn-sm">Anotar</Enviar>
              </div>
            </Form>
            <ol className="flex flex-col gap-4">
              {eventos.map((e) => (
                <li key={e.id} className="flex gap-3">
                  <Avatar nome={e.quem} tamanho={28} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-tinta-3">
                      <span className="font-semibold text-tinta">{e.quem}</span> · {dataHora(e.criadoEm)}
                    </p>
                    <p className={`mt-0.5 whitespace-pre-wrap break-words text-[14px] ${e.tipo === "NOTA" ? "rounded-[10px] bg-rebaixo px-3 py-2" : "text-tinta-2"}`}>{e.texto}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Caixa>
          <p className="num text-[12px] text-tinta-3">
            {statusPost(p.status).nome} · id {p.id}
          </p>
        </div>
      </div>
    </>
  );
}
