import { CalendarClock, CreditCard, Download, PiggyBank } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Indicador, TopoPagina } from "@/components/planner/blocos";
import { BotoesFinancas, Cofrinhos } from "@/components/planner/cofrinhos";
import { Barra, LegendaCaixa, SeisMeses } from "@/components/planner/graficos";
import { PagarConta } from "@/components/planner/pagar-conta";
import { dataCurta, ehCompetencia, isoDia, mesAno, somarMeses } from "@/lib/datas";
import { exigirDona } from "@/lib/dona";
import { brl } from "@/lib/etapas";
import { financasDoMes } from "@/lib/financas-pessoais";
import { TONS } from "@/lib/planner-tipos";

export const metadata = { title: "Finanças pessoais" };
export const dynamic = "force-dynamic";

const ICO = { size: 16, strokeWidth: 1.8 } as const;
const reais = (c: number) => `${c < 0 ? "−" : ""}R$ ${Math.round(Math.abs(c) / 100).toLocaleString("pt-BR")}`;

/** Finanças pessoais (v5): quanto pode gastar, cofrinhos, gasto por dia, orçamento e contas. Só a dona. */
export default async function Financas({ searchParams }: { searchParams: Promise<{ lado?: string; mes?: string; orcamento?: string }> }) {
  const sp = await searchParams;
  // o lado Empresa não fica aqui: é o Financeiro
  if (sp.lado === "empresa") redirect(`/financeiro${ehCompetencia(sp.mes) ? `?mes=${sp.mes}` : ""}`);
  await exigirDona();
  const atual = isoDia().slice(0, 7);
  const comp = ehCompetencia(sp.mes) ? sp.mes : atual;
  const f = await financasDoMes(comp);
  const { r } = f;
  const url = (c: string) => `/dinheiro${c !== atual ? `?mes=${c}` : ""}`;
  const maxDia = Math.max(1, ...f.gasto);
  const diaMaior = f.gasto.indexOf(maxDia);
  const hojeDia = comp === atual ? Number(f.hoje.slice(8, 10)) : 0;
  const totalGasto = f.gasto.reduce((s, v) => s + v, 0);
  const semanaDo1 = (new Date(`${comp}-01T12:00:00Z`).getUTCDay() + 6) % 7; // segunda = 0
  const deCor = (i: number) => TONS[i % TONS.length];
  const sobrou = f.orcamento - r.saiu;

  return (
    <>
      <TopoPagina
        titulo="Finanças pessoais"
        sub={`${mesAno(comp)}. Na tela, só você vê. Um agente com a permissão Finanças pessoais também lança as contas.`}
        direita={
          <>
            <div className="flex items-center gap-1.5">
              <Link href={url(somarMeses(comp, -1))} className="pl-go" aria-label="Mês anterior">
                ←
              </Link>
              <Link href={url(somarMeses(comp, 1))} className="pl-go" aria-label="Próximo mês">
                →
              </Link>
              {comp !== atual && (
                <Link href="/dinheiro" className="btn btn-fantasma btn-sm">
                  Este mês
                </Link>
              )}
            </div>
            <BotoesFinancas orcamentos={f.orcamentos} abrirOrcamento={sp.orcamento === "1"} dia={comp === atual ? f.hoje : `${comp}-10`} />
          </>
        }
      />

      <div className="pl-tiles pl-t4">
        {f.dia ? (
          <Indicador
            tom="mel"
            icone={<PiggyBank {...ICO} />}
            titulo="Pode gastar por dia"
            valor={Math.floor(f.dia.porDia / 100)}
            prefixo="R$ "
            frase={f.dia.temOrcamento ? undefined : "Definir orçamento"}
            texto={!f.dia.temOrcamento ? "diga quanto quer gastar no mês" : f.dia.acima ? `${reais(f.dia.acima)} acima do combinado` : f.dia.dias === 1 ? "só hoje, último dia do mês" : `por ${f.dia.dias} dias, contando hoje`}
            href={f.dia.temOrcamento ? "#pf-orc" : "/dinheiro?orcamento=1"}
            i={0}
          />
        ) : (
          <Indicador tom="mel" icone={<PiggyBank {...ICO} />} titulo="Do orçamento" valor={Math.abs(Math.round(sobrou / 100))} prefixo="R$ " frase={f.orcamento ? undefined : "sem orçamento"} texto={!f.orcamento ? "vale o orçamento de hoje" : sobrou < 0 ? "acima do combinado" : "sobraram neste mês"} href="#pf-orc" i={0} />
        )}
        <Indicador tom="broto" icone={<Download {...ICO} />} titulo="Entrou" valor={Math.round(r.entrou / 100)} prefixo="R$ " texto={r.aReceber ? `+ ${brl(r.aReceber)} ainda a entrar` : "no mês"} href={`/financeiro/pessoal${comp !== atual ? `?mes=${comp}` : ""}`} i={1} />
        <Indicador tom="coral" icone={<CreditCard {...ICO} />} titulo="Saiu" valor={Math.round(r.saiu / 100)} prefixo="R$ " texto={f.orcamento ? `de ${reais(f.orcamento)} do orçamento` : "contas pagas no mês"} progresso={f.orcamento ? (r.saiu / f.orcamento) * 100 : undefined} href={`/financeiro/pessoal${comp !== atual ? `?mes=${comp}` : ""}`} i={2} />
        <Indicador tom="ceu" icone={<CalendarClock {...ICO} />} titulo="A pagar" valor={Math.round(r.aPagar / 100)} prefixo="R$ " texto={r.atrasadoQuantas ? `${r.atrasadoQuantas} ${r.atrasadoQuantas === 1 ? "atrasada" : "atrasadas"}: ${brl(r.atrasado)}` : `${r.aPagarQuantas} ${r.aPagarQuantas === 1 ? "conta" : "contas"} no mês`} href="#pf-contas" i={3} />
      </div>

      <div className="pl-grid">
        <section className="pl-card pl-s12 pl-entra" style={{ ["--i" as string]: 4 }} aria-labelledby="pf-cof">
          <div className="pl-card-h">
            <h2 id="pf-cof">Cofrinhos</h2>
            <div className="pl-r">{f.guardado !== 0 && <span className="pl-chip">{f.guardado > 0 ? `guardado no mês: ${reais(f.guardado)}` : `tirado no mês: ${reais(-f.guardado)}`}</span>}</div>
          </div>
          <Cofrinhos lista={f.cofrinhos} mesAtual={atual} />
        </section>

        <section className="pl-card pl-s8 pl-l6 pl-u5 pl-col pl-entra" style={{ ["--i" as string]: 5 }} aria-labelledby="pf-dia">
          <div className="pl-card-h">
            <h2 id="pf-dia">Gasto por dia</h2>
            <div className="pl-r">
              <span className="pl-chip">
                {reais(totalGasto)}
                {comp === atual ? " até hoje" : ""}
              </span>
            </div>
          </div>
          <div className="pl-gd" role="img" aria-label={totalGasto ? `Gasto por dia em ${mesAno(comp).toLowerCase()}. Maior: dia ${diaMaior + 1}, ${brl(maxDia)}` : "Nenhum gasto pago neste mês"} style={{ gridTemplateColumns: `repeat(${f.gasto.length}, minmax(0, 1fr))` }}>
            {f.gasto.map((v, i) => {
              const d = i + 1;
              const rot = d === 1 || d === f.gasto.length || d === hojeDia || (d % 5 === 0 && Math.abs(d - hojeDia) > 1 && f.gasto.length - d > 1);
              return (
                <div key={d} className={d === hojeDia ? "hoje" : ""} title={v ? `dia ${d}: ${brl(v)}` : i < f.passados ? `dia ${d}: sem gasto` : undefined}>
                  <span className="pl-gd-b">
                    {v ? (
                      <i className="pl-grow" style={{ height: `${Math.max(4, (v / maxDia) * 100)}%`, ["--i" as string]: i }}>
                        {i === diaMaior && <em className={i > f.gasto.length / 2 ? "dir" : ""}>{reais(v)}</em>}
                      </i>
                    ) : i < f.passados ? (
                      <i className="z" />
                    ) : null}
                  </span>
                  <small>{rot ? d : ""}</small>
                </div>
              );
            })}
          </div>
        </section>

        <section className="pl-card pl-s4 pl-l3 pl-u4 pl-entra" style={{ ["--i" as string]: 6 }} aria-labelledby="pf-orc">
          <div className="pl-card-h">
            <h2 id="pf-orc">Orçamento</h2>
          </div>
          {f.categorias.length === 0 && <p className="pl-vazio">Sem orçamento e sem gasto neste mês.</p>}
          {f.categorias.slice(0, 6).map((c, i) => (
            <div key={c.nome} className="pl-mt">
              <div className="pl-mt-t">
                <b>{c.nome}</b>
                <span>
                  {reais(c.gasto)} <em>{c.limite ? `de ${Math.round(c.limite / 100).toLocaleString("pt-BR")}` : "sem limite"}</em>
                </span>
              </div>
              {c.limite > 0 && <Barra pct={(c.gasto / c.limite) * 100} tom={deCor(i)} i={i} rotulo={`${c.nome}: ${brl(c.gasto)} de ${brl(c.limite)}`} />}
              {c.limite > 0 && c.gasto > c.limite && <div className="pl-m">{reais(c.gasto - c.limite)} acima</div>}
            </div>
          ))}
          {f.categorias.length > 6 && <p className="pl-m13 mt-3">e mais {f.categorias.length - 6}: {reais(f.categorias.slice(6).reduce((s, c) => s + c.gasto, 0))}</p>}
        </section>

        <section className="pl-card pl-s5 pl-l3 pl-u3 pl-entra" style={{ ["--i" as string]: 7 }} aria-labelledby="pf-contas">
          <div className="pl-card-h">
            <h2 id="pf-contas">Contas a pagar</h2>
          </div>
          {r.proximas.length === 0 && <p className="pl-vazio">Nenhuma conta pendente.</p>}
          {r.proximas.slice(0, 6).map((l) => {
            const iso = isoDia(l.vencimento);
            const tarde = iso < f.hoje;
            return (
              <div key={l.id} className="pl-row">
                <PagarConta id={l.id} nome={l.descricao} />
                <div style={{ minWidth: 0 }}>
                  <div className="pl-t truncate">{l.descricao}</div>
                  <div className={`pl-m ${tarde ? "pl-tarde" : ""}`}>{iso === f.hoje ? "hoje" : `${tarde ? "venceu" : "vence"} ${dataCurta(l.vencimento)}`}</div>
                </div>
                <b className="pl-r pl-vl">{brl(l.valor)}</b>
              </div>
            );
          })}
          <Link href={`/financeiro/pessoal${comp !== atual ? `?mes=${comp}` : ""}`} className="pl-link" style={{ marginTop: 12 }}>
            Todos os lançamentos
          </Link>
        </section>

        <section className="pl-card pl-s4 pl-l7 pl-u8 pl-col pl-entra" style={{ ["--i" as string]: 8 }} aria-labelledby="pf-6m">
          <div className="pl-card-h">
            <h2 id="pf-6m">Últimos 6 meses</h2>
            <div className="pl-r pl-hide-n">
              <LegendaCaixa />
            </div>
          </div>
          {f.hist.every((h) => !h.entrou && !h.saiu) ? <p className="pl-vazio">Nada pago nem recebido nesses meses.</p> : <SeisMeses hist={f.hist} atual={comp} link={url} />}
        </section>

        <section className="pl-card pl-s3 pl-l5 pl-u4 pl-entra" style={{ ["--i" as string]: 9 }} aria-labelledby="pf-sem">
          <div className="pl-card-h">
            <h2 id="pf-sem">Dias sem gastar</h2>
          </div>
          <div className="pl-sg">
            <div className="pl-sg-n">
              <b className="pl-num">{f.semGastar}</b>
              <span>
                de {f.passados} {f.passados === 1 ? "dia" : "dias"}
                <br />
                neste mês
              </span>
            </div>
            <div className="pl-sg-g" aria-hidden>
              {["s", "t", "q", "q", "s", "s", "d"].map((d, i) => (
                <span key={i}>{d}</span>
              ))}
              {Array.from({ length: semanaDo1 }, (_, i) => (
                <span key={`v${i}`} />
              ))}
              {f.gasto.map((v, i) => (
                <i key={i} className={i >= f.passados ? "fut" : v ? "" : "on"}>
                  {i + 1}
                </i>
              ))}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
