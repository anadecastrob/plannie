import { notFound } from "next/navigation";

import { apagarCanal } from "@/acoes/marketing";
import { Confirmar } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone, type NomeIcone } from "@/components/icones";
import { BotaoColetar, FormCanal, FormNumeros, GradeMetricas } from "@/components/marketing";
import { Caixa, Cabecalho, dataHora } from "@/components/ui";
import { db } from "@/lib/db";
import { canaisComResumo } from "@/lib/marketing";
import { formatarMetrica, tipoCanal } from "@/lib/marketing-tipos";

export const metadata = { title: "Canal" };

export default async function Canal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [[c], bruto, clientes, historico] = await Promise.all([
    canaisComResumo({ ids: [id] }),
    db.canal.findUnique({ where: { id } }),
    db.cliente.findMany({ where: { status: { not: "CANCELADO" } }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    db.metrica.findMany({ where: { canalId: id }, orderBy: { dia: "desc" }, take: 400 }),
  ]);
  if (!c || !bruto) notFound();
  const tipo = tipoCanal(c.tipo);
  const dias = [...new Set(historico.map((h) => h.dia.toISOString()))].slice(0, 30);
  const dono = c.marca === "CLIENTE" ? (c.cliente?.nome ?? "Cliente") : c.marca === "PESSOAL" ? "Pessoal" : "Meu negócio";

  return (
    <>
      <Cabecalho
        voltar={{ href: `/marketing?marca=${c.marca}`, texto: `Marketing · ${dono}` }}
        titulo={c.nome}
        sub={
          <span className="flex flex-wrap items-center gap-x-2">
            <Icone nome={c.icone as NomeIcone} className="h-4 w-4" /> {tipo.nome}
            {c.endereco && (
              <a href={c.endereco} target="_blank" rel="noopener noreferrer" className="link">
                abrir
              </a>
            )}
          </span>
        }
        acoes={
          <div className="flex flex-wrap items-center gap-1.5">
            {tipo.coleta ? (
              <BotaoColetar id={c.id} />
            ) : (
              <Gaveta rotulo="Registrar números" icone="mais" botao="btn btn-acao btn-sm" titulo={`Números de ${c.nome}`} descricao={`Copie do app do ${tipo.nome}.`}>
                <FormNumeros id={c.id} tipo={c.tipo} />
              </Gaveta>
            )}
            <Gaveta rotulo="Editar" icone={null} botao="btn btn-linha btn-sm" titulo="Editar canal">
              <FormCanal c={bruto} clientes={clientes} />
            </Gaveta>
            <form action={apagarCanal.bind(null, c.id)}>
              <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Apagar canal e números?">
                Apagar
              </Confirmar>
            </form>
          </div>
        }
      />

      {c.ultimoErro && (
        <p className="caixa mb-6 flex items-start gap-3 border-erro/40 bg-erro-suave/60 p-4 text-[14px]">
          <Icone nome="alerta" className="mt-0.5 h-4 w-4 shrink-0 text-erro" />
          <span>
            <span className="font-semibold">A última coleta falhou.</span> {c.ultimoErro}
          </span>
        </p>
      )}

      <GradeMetricas metricas={c.metricas} />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        {c.tipo === "SITE" && (
          <Caixa titulo="O que melhorar" sub={c.detalhes?.url ? `Teste do Google no celular em ${c.detalhes.url}` : "Sai junto com a próxima coleta."} icone="brilho">
            {c.detalhes?.oportunidades?.length ? (
              <ol className="flex flex-col gap-2.5 text-[14px]">
                {c.detalhes.oportunidades.map((o, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="num w-5 shrink-0 text-tinta-3">{i + 1}.</span>
                    <span className="min-w-0 flex-1">{o.titulo}</span>
                    {o.economia && <span className="num shrink-0 text-[13px] text-tinta-3">−{o.economia}</span>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-[14px] text-tinta-3">{c.ultimaColetaEm ? "Nada importante a corrigir no último teste." : "Ainda sem teste."}</p>
            )}
          </Caixa>
        )}
        <Caixa titulo="Histórico" sub="Os últimos 30 dias com números. Dá para ver de onde veio cada um (passe o mouse)." icone="atividade" corpo="p-0" className={c.tipo === "SITE" ? "" : "xl:col-span-2"}>
          {dias.length ? (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Dia</th>
                    {tipo.metricas.map((m) => (
                      <th key={m.id} className="text-right">
                        {m.nome}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dias.map((d) => (
                    <tr key={d}>
                      <td className="num">{new Date(d).toLocaleDateString("pt-BR", { timeZone: "UTC" })}</td>
                      {tipo.metricas.map((m) => {
                        const v = historico.find((h) => h.dia.toISOString() === d && h.chave === m.id);
                        return (
                          <td key={m.id} className="num text-right" title={v ? `origem: ${v.origem}` : undefined}>
                            {v ? formatarMetrica(v.valor, m.formato) : "—"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-5 text-[14px] text-tinta-3">{tipo.coleta ? "Os números chegam na primeira coleta." : "Registre os primeiros números: com dois registros já dá para ver a evolução."}</p>
          )}
        </Caixa>
      </div>
      <p className="mt-6 text-[12px] text-tinta-3">
        {c.ultimaColetaEm ? `Última coleta: ${dataHora(c.ultimaColetaEm)}. ` : ""}
        {tipo.coleta ? "Coleta automática uma vez por dia." : "Sem coleta automática: entra pela tela ou pelos agentes (POST /api/v1/marketing/canais/{id}/metricas)."} <span className="num">id {c.id}</span>
      </p>
    </>
  );
}
