import Link from "next/link";
import { notFound } from "next/navigation";

import { anotar } from "@/acoes/demandas";
import { Enviar, Form } from "@/components/cliente";
import { BotoesSituacao, EditarDemanda } from "@/components/demandas";
import { Icone } from "@/components/icones";
import { Avatar, Caixa, Cabecalho, dataHora } from "@/components/ui";
import { dataCurta, hoje } from "@/lib/datas";
import { completar } from "@/lib/central";
import { ehArea, nomeArea, nomeMotivo, slugArea } from "@/lib/central-tipos";
import { db } from "@/lib/db";
import { INCLUI_DEMANDA, opcoesDemandas } from "@/lib/demandas";
import { prazoLegivel, prioridade, quandoRepete, statusDemanda } from "@/lib/rotulos";

export const metadata = { title: "Demanda" };

export default async function Demanda({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [d, op] = await Promise.all([
    db.demanda.findUnique({ where: { id }, include: { ...INCLUI_DEMANDA, recorrente: true, eventos: { orderBy: { criadoEm: "desc" } } } }),
    opcoesDemandas(),
  ]);
  if (!d) notFound();
  const st = statusDemanda(d.status);
  const pr = prioridade(d.prioridade);
  const prazo = prazoLegivel(d.prazo, hoje().getTime());
  const aberta = d.status === "A_FAZER" || d.status === "FAZENDO" || d.status === "AGUARDANDO_CLIENTE";
  const ficha: [string, React.ReactNode][] = [
    ["Situação", <span key="s" className={`selo ${st.cor}`}>{st.nome}</span>],
    ["Prazo", d.prazo ? <span key="p">{dataCurta(d.prazo)}{aberta && <span className={`ml-2 text-[13px] ${prazo.cor || "text-tinta-3"}`}>{prazo.texto}</span>}</span> : "Sem prazo"],
    ["Responsável", d.responsavel],
    ["Prioridade", <span key="pr" className={pr.peso >= 2 ? `selo ${pr.cor}` : ""}>{pr.nome}</span>],
    ["Cliente", d.cliente ? <Link key="c" href={`/clientes/${d.cliente.id}`} className="link">{d.cliente.nome}</Link> : "Do studio"],
    ["Projeto", d.projeto ? <Link key="pj" href={`/projetos/${d.projeto.id}`} className="link">{d.projeto.nome}</Link> : "—"],
    ["Criada por", `${d.criadaPor} em ${dataCurta(d.criadoEm)}`],
  ];
  const c = completar(d);
  ficha.push(["Área", c.areaFinal ? <Link key="a" href={`/area/${ehArea(c.areaFinal) ? slugArea(c.areaFinal) : encodeURIComponent(c.areaFinal)}`} className="link">{nomeArea(c.areaFinal)}{c.frenteFinal ? ` · ${c.frenteFinal}` : ""}</Link> : "Sem área"]);
  if (d.motivoDona || d.oQueFazer || d.link) ficha.push(["Para você", <span key="pa">{nomeMotivo(c.motivo)}{c.fazer ? `: ${c.fazer}` : ""}{c.linkFinal ? <> · <a href={c.linkFinal} target="_blank" rel="noreferrer" className="link">abrir link</a></> : null}</span>]);
  if (d.recorrente) ficha.push(["Repete", <Link key="r" href="/demandas/recorrentes" className="link">{quandoRepete(d.recorrente)}</Link>]);
  if (d.concluidaEm && d.status === "FEITA") ficha.push(["Feita em", dataCurta(d.concluidaEm)]);

  return (
    <>
      <Cabecalho voltar={{ href: "/demandas", texto: "Demandas" }} titulo={d.titulo} acoes={<EditarDemanda d={d} op={op} />} />
      <div className="mb-6">
        <BotoesSituacao d={d} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          {d.descricao && (
            <Caixa titulo="Detalhes" icone="livro">
              <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{d.descricao}</p>
            </Caixa>
          )}
          <Caixa titulo="Histórico" sub="Quem criou, o que mudou e as anotações. Agentes aparecem com o nome da chave." icone="atividade">
            <Form acao={anotar.bind(null, d.id)} limparAoSalvar className="mb-5 flex flex-col gap-2">
              <textarea name="texto" rows={2} className="campo" placeholder="Anotar: o cliente mandou o material, falta aprovar…" required />
              <div>
                <Enviar className="btn btn-linha btn-sm">Anotar</Enviar>
              </div>
            </Form>
            <ol className="flex flex-col gap-4">
              {d.eventos.map((e) => (
                <li key={e.id} className="flex gap-3">
                  <Avatar nome={e.quem} tamanho={28} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-tinta-3">
                      <span className="font-semibold text-tinta">{e.quem}</span> · {dataHora(e.criadoEm)}
                    </p>
                    <p className={`mt-0.5 whitespace-pre-wrap text-[14px] ${e.tipo === "NOTA" ? "rounded-[10px] bg-rebaixo px-3 py-2" : "text-tinta-2"}`}>{e.texto}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Caixa>
        </div>
        <Caixa titulo="Ficha" icone="demandas">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-3 text-[14px]">
            {ficha.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-tinta-3">{k}</dt>
                <dd className="min-w-0">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 flex items-center gap-2 text-[12px] text-tinta-3">
            <Icone nome="codigo" className="h-3.5 w-3.5" /> <span className="num truncate">id {d.id}</span>
          </p>
        </Caixa>
      </div>
    </>
  );
}
