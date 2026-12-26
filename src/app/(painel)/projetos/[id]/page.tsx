import Link from "next/link";
import { notFound } from "next/navigation";

import { apagarProjeto, testarProjeto } from "@/acoes/studio";
import { Confirmar } from "@/components/cliente";
import { Expansivel, Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { BotaoAcao } from "@/components/studio-cliente";
import { FormDespesa } from "@/components/financas";
import { FormProjeto } from "@/components/studio-forms";
import { Caixa, Cabecalho, dataHora, quando } from "@/components/ui";
import { dataCurta, diaMes, diasAte, hoje } from "@/lib/datas";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { margemProjetos, opcoesContas } from "@/lib/financas";
import { disponibilidade } from "@/lib/monitor";
import { categoriaDespesa, estadoDespesa, nomeTipo, situacao, statusProjeto } from "@/lib/rotulos";

export const metadata = { title: "Projeto" };

function duracao(ms: number) {
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${Math.max(1, min)} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ${min % 60} min`;
  return `${Math.floor(h / 24)} d`;
}

export default async function Projeto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await db.projeto.findUnique({
    where: { id },
    include: {
      cliente: { select: { id: true, nome: true } },
      checagens: { orderBy: { criadoEm: "desc" }, take: 72 },
      incidentes: { orderBy: { inicio: "desc" }, take: 20 },
      mensalidades: { where: { status: "ATIVA" }, select: { valor: true } },
      despesas: { where: { status: { not: "CANCELADA" } }, orderBy: { vencimento: "desc" }, take: 12, include: { freela: { select: { nome: true } } } },
    },
  });
  if (!p) notFound();
  const [[margem], op] = await Promise.all([margemProjetos([p.id]), opcoesContas()]);
  const hojeMs = hoje().getTime();
  const [d24, d7, d30] = await Promise.all([disponibilidade(p.id, 24), disponibilidade(p.id, 24 * 7), disponibilidade(p.id, 24 * 30)]);
  const s = situacao(p);
  const sp = statusProjeto(p.status);
  const checks = [...p.checagens].reverse();
  const maxMs = Math.max(500, ...checks.map((c) => c.ms ?? 0));
  const media = checks.filter((c) => c.ok && c.ms).reduce((a, c, _, arr) => a + (c.ms ?? 0) / arr.length, 0);
  const dom = p.dominioVenceEm ? diasAte(p.dominioVenceEm) : null;

  return (
    <>
      <Cabecalho
        voltar={{ href: `/clientes/${p.cliente.id}`, texto: p.cliente.nome }}
        titulo={p.nome}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <span className={`selo ${s.cor}`}>
              <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${s.ponto}`} />
              {s.nome}
              {p.situacaoDesde && p.monitorar && p.url ? ` há ${duracao(Date.now() - p.situacaoDesde.getTime())}` : ""}
            </span>
            <span className={`selo ${sp.cor}`}>{sp.nome}</span>
            <span>{nomeTipo(p.tipo)}</span>
            {p.plataforma && <span>· {p.plataforma}</span>}
          </span>
        }
        acoes={
          <>
            {p.url && (
              <a href={p.url} target="_blank" rel="noopener noreferrer" className="btn btn-linha">
                <Icone nome="abrir" /> Abrir
              </a>
            )}
            {p.url && (
              <BotaoAcao acao={testarProjeto.bind(null, p.id)} className="btn btn-linha">
                <Icone nome="recarregar" /> Testar agora
              </BotaoAcao>
            )}
            <Gaveta rotulo="Editar" icone={null} botao="btn btn-acao" titulo="Editar projeto">
              <FormProjeto p={p} />
            </Gaveta>
          </>
        }
      />

      {p.situacao === "FORA" && p.monitorar && (
        <div className="caixa mb-6 border-erro/40 bg-erro-suave px-5 py-4 text-erro" role="alert">
          <p className="font-semibold">Fora do ar: {p.ultimoErro ?? "sem resposta"}</p>
          <p className="text-[13px]">Último teste {quando(p.checadoEm)}. O monitoramento continua testando a cada 5 minutos e avisa quando voltar.</p>
        </div>
      )}

      <section className="escalonado mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { rotulo: "Disponível em 24 h", valor: d24 === null ? "—" : `${d24}%` },
          { rotulo: "Em 7 dias", valor: d7 === null ? "—" : `${d7}%` },
          { rotulo: "Em 30 dias", valor: d30 === null ? "—" : `${d30}%` },
          { rotulo: "Resposta média", valor: media ? `${Math.round(media)} ms` : "—" },
        ].map((x) => (
          <div key={x.rotulo} className="caixa hachura p-5">
            <p className="rotulo">{x.rotulo}</p>
            <p className="num mt-2 text-[26px] font-medium leading-none">{x.valor}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Caixa titulo="Últimos testes" sub={checks.length ? "Altura = tempo de resposta. Vermelho = fora do ar." : undefined} icone="atividade">
            {!p.url ? (
              <p className="text-[14px] text-tinta-3">Sem endereço: cadastre o endereço em Editar para monitorar.</p>
            ) : !p.monitorar ? (
              <p className="text-[14px] text-tinta-3">Monitoramento desligado. Ligue em Editar.</p>
            ) : checks.length ? (
              <>
                <div className="flex h-[120px] items-end justify-end gap-[3px]" role="img" aria-label={`${checks.length} testes, ${checks.filter((c) => !c.ok).length} com falha`}>
                  {checks.map((c) => (
                    <span
                      key={c.id}
                      title={`${dataHora(c.criadoEm)} · ${c.ok ? `${c.ms} ms` : (c.erro ?? "falhou")}`}
                      className={`min-w-[3px] max-w-[14px] flex-1 rounded-t-[3px] ${c.ok ? "bg-ok/70 hover:bg-ok" : "bg-erro hover:bg-erro"}`}
                      style={{ height: `${c.ok ? Math.max(6, ((c.ms ?? 0) / maxMs) * 100) : 100}%` }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[12px] text-tinta-3">
                  <span>{dataHora(checks[0].criadoEm)}</span>
                  <span>agora</span>
                </div>
                <table className="sr-only">
                  <caption>Testes recentes</caption>
                  <tbody>
                    {checks.map((c) => (
                      <tr key={c.id}>
                        <td>{dataHora(c.criadoEm)}</td>
                        <td>{c.ok ? `no ar, ${c.ms} ms` : `fora: ${c.erro}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <p className="text-[14px] text-tinta-3">Aguardando o primeiro teste (até 5 minutos).</p>
            )}
          </Caixa>

          <Caixa titulo="Quedas" icone="alerta" corpo="p-0">
            {p.incidentes.length ? (
              <ul className="divide-y divide-linha">
                {p.incidentes.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-[14px]">
                    <span className={`h-2.5 w-2.5 rounded-full ${i.fim ? "bg-linha-forte" : "bg-erro"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{dataHora(i.inicio)}</span>
                      <span className="block truncate text-[13px] text-tinta-3">{i.erro ?? "sem resposta"}</span>
                    </span>
                    <span className={`selo ${i.fim ? "" : "selo-erro"}`}>{i.fim ? `durou ${duracao(i.fim.getTime() - i.inicio.getTime())}` : "em andamento"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-[14px] text-tinta-3">Nenhuma queda registrada.</p>
            )}
          </Caixa>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Caixa titulo="Ficha" icone="projetos">
            <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[14px]">
              {[
                ["Cliente", <Link key="c" href={`/clientes/${p.cliente.id}`} className="link">{p.cliente.nome}</Link>],
                ["Endereço", p.url ?? "—"],
                ["Domínio", p.dominio ? `${p.dominio}${p.dominioVenceEm ? ` · vence ${dataCurta(p.dominioVenceEm)}` : ""}` : "—"],
                ["Prazo", dataCurta(p.prazo)],
                ["Entregue", dataCurta(p.entregueEm)],
                ["Implantação", p.valorImplantacao ? brl(p.valorImplantacao) : "—"],
                ["Mensalidade", p.mensalidades.length ? brl(p.mensalidades.reduce((a, m) => a + m.valor, 0)) : "—"],
              ].map(([k, v]) => (
                <div key={String(k)} className="contents">
                  <dt className="text-tinta-3">{k}</dt>
                  <dd className="min-w-0 break-words">{v}</dd>
                </div>
              ))}
            </dl>
            {dom !== null && dom <= 30 && <p className={`mt-3 text-[13px] ${dom < 0 ? "text-erro" : "text-alerta"}`}>{dom < 0 ? `O domínio venceu há ${-dom} dias.` : `O domínio vence em ${dom} dias.`}</p>}
            {p.observacoes && <p className="mt-3 whitespace-pre-wrap border-t border-linha pt-3 text-[14px] text-tinta-2">{p.observacoes}</p>}
          </Caixa>
          <Caixa
            titulo="Custos e margem"
            icone="financeiro"
            acoes={
              <Gaveta rotulo="Lançar custo" icone="mais" botao="btn btn-linha btn-sm" titulo="Custo do projeto" descricao="Freela, licença, domínio, plugin…">
                <FormDespesa freelas={op.freelas} projetos={op.projetos} categoria="FREELA" projetoId={p.id} />
              </Gaveta>
            }
          >
            <dl className="grid grid-cols-3 gap-3 text-center">
              {[
                ["Recebido", brl(margem?.recebido ?? 0), margem?.aReceber ? `+ ${brl(margem.aReceber)} a receber` : null, ""],
                ["Custos", brl(margem?.custos ?? 0), margem?.aPagar ? `+ ${brl(margem.aPagar)} a pagar` : null, ""],
                ["Margem", `${(margem?.margem ?? 0) < 0 ? "−" : ""}${brl(Math.abs(margem?.margem ?? 0))}`, margem?.pct != null ? `${margem.pct}%` : null, (margem?.margem ?? 0) < 0 ? "text-erro" : ""],
              ].map(([k, v, extra, cor]) => (
                <div key={String(k)} className="rounded-[12px] bg-rebaixo px-2 py-3">
                  <dt className="rotulo">{k}</dt>
                  <dd className={`num mt-1 text-[17px] font-medium ${cor}`}>{v}</dd>
                  {extra && <dd className="text-[11px] text-tinta-3">{extra}</dd>}
                </div>
              ))}
            </dl>
            {p.despesas.length ? (
              <ul className="mt-4 flex flex-col gap-2.5 border-t border-linha pt-3 text-[13px]">
                {p.despesas.map((d) => {
                  const st = estadoDespesa(d, hojeMs);
                  return (
                    <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3">
                      <span className="truncate font-medium">{d.descricao}</span>
                      <span className="num text-right">{brl(d.valor)}</span>
                      <span className="col-span-2 flex items-center gap-2 text-[12px] text-tinta-3">
                        <span className="min-w-0 truncate">{[d.freela?.nome ?? d.fornecedor ?? categoriaDespesa(d.categoria).nome, d.status === "PAGA" ? `pago em ${dataCurta(d.pagaEm)}` : `vence ${diaMes(d.vencimento)}`].join(" · ")}</span>
                        {d.status !== "PAGA" && <span className={`selo ${st.cor}`}>{st.nome}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-[13px] text-tinta-3">Nenhum custo ligado a este projeto.</p>
            )}
          </Caixa>
          <Expansivel icone="escudo" titulo="Apagar projeto" resumo="Apaga os testes e as quedas. As cobranças ficam no cliente." acao="Abrir">
            <form action={apagarProjeto.bind(null, p.id)}>
              <Confirmar texto="Apagar este projeto?">Apagar projeto</Confirmar>
            </form>
          </Expansivel>
        </div>
      </div>
    </>
  );
}
