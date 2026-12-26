import Link from "next/link";
import { notFound } from "next/navigation";

import { anotarCliente, apagarCliente, mudarMensalidade } from "@/acoes/studio";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { LinhaFatura } from "@/components/fatura";
import { Expansivel, Gaveta } from "@/components/gaveta";
import { FormDemanda, FormRecorrente, LinhaDemanda } from "@/components/demandas";
import { Icone } from "@/components/icones";
import { CartaoCanal, FormCanal } from "@/components/marketing";
import { FormCliente, FormFatura, FormMensalidade, FormProjeto } from "@/components/studio-forms";
import { Avatar, Caixa, Cabecalho, quando, Vazio } from "@/components/ui";
import { ativo, configStudio, enderecoPublico } from "@/lib/config";
import { dataCurta, diasAte, hoje } from "@/lib/datas";
import { db } from "@/lib/db";
import { INCLUI_DEMANDA, opcoesDemandas, ordenar } from "@/lib/demandas";
import { canaisComResumo } from "@/lib/marketing";
import { brl } from "@/lib/etapas";
import { nomeTipo, situacao, statusCliente, statusMensalidade, statusProjeto } from "@/lib/rotulos";
import { gerarFaturasDoMes, linkWhatsApp } from "@/lib/studio";
import { numeroLegivel } from "@/lib/telefone";
import { lerPausados } from "@/lib/pausados";

export const metadata = { title: "Cliente" };

export default async function FichaCliente({ params }: { params: Promise<{ id: string }> }) {
  const comProspeccao = !(await lerPausados()).prospeccao;
  const { id } = await params;
  await gerarFaturasDoMes();
  const c = await db.cliente.findUnique({
    where: { id },
    include: {
      negocio: { select: { id: true, nome: true } },
      projetos: { orderBy: { criadoEm: "asc" } },
      mensalidades: { orderBy: { criadoEm: "asc" }, include: { projeto: { select: { nome: true } } } },
      faturas: { orderBy: [{ vencimento: "desc" }], take: 60, include: { cobranca: { select: { token: true, status: true } } } },
      notas: { orderBy: { criadoEm: "desc" }, take: 50 },
      contratos: { orderBy: { atualizadoEm: "desc" }, select: { id: true, titulo: true, atualizadoEm: true } },
    },
  });
  if (!c) notFound();
  const [cfg, base, checkout, demandasAbertas, opDem, recorrentes, canais] = await Promise.all([
    configStudio(),
    enderecoPublico(),
    ativo("checkout"),
    db.demanda.findMany({ where: { clienteId: id, status: { in: ["A_FAZER", "FAZENDO", "AGUARDANDO_CLIENTE"] } }, include: INCLUI_DEMANDA }),
    opcoesDemandas(),
    db.demandaRecorrente.findMany({ where: { clienteId: id, ativa: true }, select: { id: true } }),
    canaisComResumo({ marca: "CLIENTE", clienteId: id }),
  ]);
  const demandas = ordenar(demandasAbertas);
  const hojeMs = hoje().getTime();
  const mensal = c.mensalidades.filter((m) => m.status === "ATIVA").reduce((s, m) => s + m.valor, 0);
  const emAberto = c.faturas.filter((f) => f.status === "PENDENTE").reduce((s, f) => s + f.valor, 0);
  const atrasado = c.faturas.filter((f) => f.status === "PENDENTE" && f.vencimento.getTime() < hojeMs).reduce((s, f) => s + f.valor, 0);
  const pago = c.faturas.filter((f) => f.status === "PAGA").reduce((s, f) => s + f.valor, 0);
  const projetosOpc = c.projetos.map((p) => ({ id: p.id, nome: p.nome }));
  const zap = linkWhatsApp(c.whatsapp);
  const st = statusCliente(c.status);

  return (
    <>
      <Cabecalho
        voltar={{ href: "/clientes", texto: "Clientes" }}
        titulo={
          <span className="flex items-center gap-4">
            <Avatar nome={c.nome} tamanho={52} />
            <span className="min-w-0">
              {c.nome}
              <span className="mt-1 flex flex-wrap items-center gap-2 text-[14px] font-normal text-tinta-3">
                <span className={`selo ${st.cor}`}>{st.nome}</span>
                {c.empresa && c.empresa !== c.nome && <span>{c.empresa}</span>}
                {c.cidade && <span>{c.cidade}</span>}
                <span>cliente desde {dataCurta(c.criadoEm)}</span>
              </span>
            </span>
          </span>
        }
        acoes={
          <>
            {zap && (
              <a href={zap} target="_blank" rel="noopener noreferrer" className="btn btn-linha">
                <Icone nome="mensagem" /> {numeroLegivel(c.whatsapp)}
              </a>
            )}
            <Link href={`/contratos/novo?cliente=${c.id}`} className="btn btn-linha">
              <Icone nome="contratos" /> Gerar contrato
            </Link>
            <Gaveta rotulo="Editar" icone={null} botao="btn btn-linha" titulo="Dados do cliente">
              <FormCliente c={c} />
            </Gaveta>
          </>
        }
      />

      <section className="escalonado mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { rotulo: "Por mês", valor: brl(mensal), texto: `${c.mensalidades.filter((m) => m.status === "ATIVA").length} mensalidade(s) ativa(s)` },
          { rotulo: "Em aberto", valor: brl(emAberto), texto: atrasado ? `${brl(atrasado)} atrasado` : "nada atrasado", cor: atrasado ? "text-erro" : "" },
          { rotulo: "Já pagou", valor: brl(pago), texto: "no total registrado", cor: "text-ok" },
          { rotulo: "Projetos", valor: String(c.projetos.length), texto: `${c.projetos.filter((p) => p.situacao === "FORA" && p.monitorar).length} fora do ar` },
        ].map((x) => (
          <div key={x.rotulo} className="caixa hachura p-5">
            <p className="rotulo">{x.rotulo}</p>
            <p className={`num mt-2 text-[26px] font-medium leading-none ${x.cor ?? ""}`}>{x.valor}</p>
            <p className="mt-2 text-[13px] text-tinta-3">{x.texto}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Caixa
            titulo="Projetos"
            icone="projetos"
            corpo="p-0"
            acoes={
              <Gaveta rotulo="Novo projeto" botao="btn btn-linha btn-sm" titulo="Novo projeto" descricao={`Para ${c.nome}.`}>
                <FormProjeto clienteId={c.id} />
              </Gaveta>
            }
          >
            {c.projetos.length ? (
              <ul className="divide-y divide-linha">
                {c.projetos.map((p) => {
                  const s = situacao(p);
                  const sp = statusProjeto(p.status);
                  const dom = p.dominioVenceEm ? diasAte(p.dominioVenceEm) : null;
                  return (
                    <li key={p.id}>
                      <Link href={`/projetos/${p.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 hover:bg-rebaixo/50">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${s.ponto}`} title={s.nome} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-semibold">{p.nome}</span>
                          <span className="block truncate text-[13px] text-tinta-3">{[nomeTipo(p.tipo), p.url?.replace(/^https?:\/\//, ""), p.plataforma].filter(Boolean).join(" · ")}</span>
                        </span>
                        {dom !== null && dom <= 30 && <span className={`selo ${dom < 0 ? "selo-erro" : "selo-alerta"}`}>{dom < 0 ? "domínio vencido" : `domínio vence em ${dom} d`}</span>}
                        <span className={`selo ${sp.cor}`}>{sp.nome}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-5 py-6 text-[14px] text-tinta-3">Nenhum projeto ainda. Cadastre o site, a automação ou o sistema que você entregou.</p>
            )}
          </Caixa>

          <Caixa
            titulo="Cobranças"
            icone="fatura"
            corpo="p-0"
            acoes={
              <Gaveta rotulo="Nova cobrança" botao="btn btn-linha btn-sm" titulo="Nova cobrança" descricao="Implantação, ajuste extra ou qualquer valor avulso.">
                <FormFatura clienteId={c.id} projetos={projetosOpc} />
              </Gaveta>
            }
          >
            {c.faturas.length ? (
              <ul className="divide-y divide-linha">
                {c.faturas.map((f) => (
                  <LinhaFatura key={f.id} f={{ ...f, cliente: c }} cfg={cfg} base={base} hojeMs={hojeMs} mostrarCliente={false} temCheckout={!!checkout} />
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-[14px] text-tinta-3">Nenhuma cobrança. As mensalidades geram a do mês sozinhas.</p>
            )}
          </Caixa>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Caixa
            titulo="Mensalidades"
            icone="repetir"
            corpo="p-0"
            acoes={
              <Gaveta rotulo="Nova" botao="btn btn-linha btn-sm" titulo="Nova mensalidade" descricao="Vira uma cobrança todo mês, sozinha e nunca em dobro.">
                <FormMensalidade clienteId={c.id} projetos={projetosOpc} />
              </Gaveta>
            }
          >
            {c.mensalidades.length ? (
              <ul className="divide-y divide-linha">
                {c.mensalidades.map((m) => {
                  const sm = statusMensalidade(m.status);
                  return (
                    <li key={m.id} className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-semibold">{m.descricao}</span>
                          <span className="block truncate text-[13px] text-tinta-3">
                            dia {m.diaVencimento}
                            {m.projeto ? ` · ${m.projeto.nome}` : ""}
                            {m.fim ? ` · até ${dataCurta(m.fim)}` : ""}
                          </span>
                        </span>
                        <span className="num text-[16px] font-medium">{brl(m.valor)}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className={`selo ${sm.cor}`}>{sm.nome}</span>
                        <Gaveta rotulo="Editar" icone={null} botao="btn btn-fantasma btn-sm" titulo="Editar mensalidade">
                          <FormMensalidade m={m} />
                        </Gaveta>
                        {m.status === "ATIVA" && (
                          <form action={mudarMensalidade.bind(null, m.id, "PAUSADA")}>
                            <button className="btn btn-fantasma btn-sm">Pausar</button>
                          </form>
                        )}
                        {m.status === "PAUSADA" && (
                          <form action={mudarMensalidade.bind(null, m.id, "ATIVA")}>
                            <button className="btn btn-fantasma btn-sm">Retomar</button>
                          </form>
                        )}
                        {m.status !== "ENCERRADA" && (
                          <form action={mudarMensalidade.bind(null, m.id, "ENCERRADA")}>
                            <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Encerrar mesmo?">
                              Encerrar
                            </Confirmar>
                          </form>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-5 py-6 text-[14px] text-tinta-3">Sem mensalidade. Manutenção, hospedagem ou suporte mensal entram aqui.</p>
            )}
          </Caixa>

          <Caixa
            titulo="Demandas abertas"
            sub={recorrentes.length ? `${recorrentes.length} recorrente(s) ativa(s) para este cliente.` : undefined}
            icone="demandas"
            corpo="p-0"
            acoes={
              <div className="flex gap-1.5">
                <Gaveta rotulo="Recorrente" icone="repetir" botao="btn btn-fantasma btn-sm" titulo={`Recorrente para ${c.nome}`}>
                  <FormRecorrente op={opDem} clienteId={c.id} />
                </Gaveta>
                <Gaveta rotulo="Nova" botao="btn btn-linha btn-sm" titulo={`Demanda para ${c.nome}`}>
                  <FormDemanda op={opDem} clienteId={c.id} />
                </Gaveta>
              </div>
            }
          >
            {demandas.length ? (
              <>
                <ul className="divide-y divide-linha">
                  {demandas.map((d) => (
                    <LinhaDemanda key={d.id} d={d} hojeMs={hojeMs} mostrarCliente={false} />
                  ))}
                </ul>
                <Link href={`/demandas?visao=abertas&cliente=${c.id}`} className="block border-t border-linha px-5 py-3 text-[13px] font-semibold text-tinta-3 hover:text-tinta">
                  Ver no quadro de demandas →
                </Link>
              </>
            ) : (
              <p className="px-5 py-6 text-[14px] text-tinta-3">Nada aberto para este cliente.</p>
            )}
          </Caixa>

          <Caixa
            titulo="Marketing"
            sub="Site, Google e redes deste cliente: a evolução para mostrar na reunião."
            icone="alvo"
            acoes={
              <Gaveta rotulo="Acompanhar" botao="btn btn-linha btn-sm" titulo={`Acompanhar canal de ${c.nome}`}>
                <FormCanal clientes={[{ id: c.id, nome: c.nome }]} marca="CLIENTE" clienteId={c.id} />
              </Gaveta>
            }
          >
            {canais.length ? (
              <ul className="grid gap-4 md:grid-cols-2">
                {canais.map((x) => (
                  <CartaoCanal key={x.id} c={x} />
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-tinta-3">Nada acompanhado. Comece pelo site: a nota do Google e as melhorias sugeridas viram argumento na conversa com o cliente.</p>
            )}
          </Caixa>

          <Caixa titulo="Anotações" icone="livro">
            <Form acao={anotarCliente.bind(null, c.id)} limparAoSalvar className="mb-4 flex flex-col gap-2">
              <textarea name="texto" rows={2} className="campo" placeholder="Reunião, pedido, combinado…" aria-label="Nova anotação" />
              <Enviar className="btn btn-linha btn-sm self-end">Anotar</Enviar>
            </Form>
            {c.notas.length ? (
              <ol className="flex flex-col gap-3">
                {c.notas.map((n) => (
                  <li key={n.id} className="border-l-2 border-linha-forte pl-3">
                    <p className="whitespace-pre-wrap text-[14px]">{n.texto}</p>
                    <p className="mt-0.5 text-[12px] text-tinta-3">{quando(n.criadoEm)}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-[14px] text-tinta-3">Nada anotado.</p>
            )}
          </Caixa>

          <Caixa titulo="Dados" icone="usuario">
            <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[14px]">
              {[
                ["WhatsApp", c.whatsapp ? numeroLegivel(c.whatsapp) : null],
                ["E-mail", c.email],
                ["CPF/CNPJ", c.documento],
                ["Endereço", [c.endereco, c.cidade].filter(Boolean).join(", ")],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-tinta-3">{k}</dt>
                  <dd className="min-w-0 break-words">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            {c.observacoes && <p className="mt-3 whitespace-pre-wrap border-t border-linha pt-3 text-[14px] text-tinta-2">{c.observacoes}</p>}
            {comProspeccao && c.negocio && (
              <Link href={`/negocios/${c.negocio.id}`} className="link mt-3 inline-block text-[13px]">
                Ver a conversa da prospecção →
              </Link>
            )}
          </Caixa>

          {!!c.contratos.length && (
            <Caixa titulo="Contratos" icone="contratos" corpo="p-0">
              <ul className="divide-y divide-linha">
                {c.contratos.map((k) => (
                  <li key={k.id}>
                    <Link href={`/contratos/${k.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-[14px] hover:bg-rebaixo/50">
                      <span className="truncate font-medium">{k.titulo}</span>
                      <span className="text-[12px] text-tinta-3">{quando(k.atualizadoEm)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Caixa>
          )}

          <Expansivel icone="escudo" titulo="Apagar cliente" resumo="Apaga projetos, mensalidades, cobranças e anotações dele." acao="Abrir">
            <form action={apagarCliente.bind(null, c.id)}>
              <Confirmar texto="Apagar tudo deste cliente?">Apagar cliente</Confirmar>
            </form>
          </Expansivel>
        </div>
      </div>
      {!c.projetos.length && !c.mensalidades.length && !c.faturas.length && (
        <div className="mt-8">
          <Vazio icone="brilho" titulo="Cliente novo" texto="Comece pelo projeto que você entregou e, se houver manutenção, pela mensalidade." />
        </div>
      )}
    </>
  );
}
