import { CalendarClock, CheckCheck, Clock, Flag, FolderPlus, Lock, Users, Wallet } from "lucide-react";
import Link from "next/link";

import { Motivo, Indicador } from "@/components/planner/blocos";
import { ConcluirTarefa } from "@/components/planner/concluir";
import { Barra, LegendaCaixa, SeisMeses, VazioCartao } from "@/components/planner/graficos";
import { BotaoNovaMeta } from "@/components/planner/metas";
import type { Area } from "@/lib/central-tipos";
import { nomeArea } from "@/lib/central-tipos";
import { dataCurta, mesAno } from "@/lib/datas";
import { brl } from "@/lib/etapas";
import { andamentoEtapas } from "@/lib/etapas-semana";
import type { painelDaArea } from "@/lib/painel-empresa";
import { prazoLegivel } from "@/lib/rotulos";

const ICO = { size: 16, strokeWidth: 1.8 } as const;
const TOM: Record<Area, string> = { Pessoal: "ceu", Empresa: "coral" };
const TONS = ["ceu", "mel", "broto", "lavanda", "coral"];
const lista = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : (l[0] ?? ""));

/** A primeira aba de cada área: o que fazer, caixa (só a dona), metas, projetos e a semana. */
export function PainelEmpresa({ area, base, p, hojeMs, frente }: { area: Area; base: string; p: Awaited<ReturnType<typeof painelDaArea>>; hojeMs: number; frente: string | null }) {
  const tom = TOM[area];
  const caixa = p.caixa;
  const semCaixa = !caixa;
  const mes = mesAno(p.comp).split(" ")[0].toLowerCase();
  const saldo = caixa ? caixa.entrou - caixa.saiu : 0;
  const vazioCaixa = !caixa || caixa.hist.every((h) => !h.entrou && !h.saiu);
  const freelaTudo = false;
  const linkCaixa = `${base}?aba=caixa`;
  const livres = p.semana.slice(1).filter((d) => !d.itens.length).map((d) => d.nome);
  const dif = p.feitasSemana - p.feitasAntes;
  const n = (q: number, um: string, varios: string) => (q === 1 ? um : varios);

  return (
    <>
      <div className="pl-tiles pl-t4">
        <Indicador tom="ceu" icone={<Clock {...ICO} />} titulo="Para hoje" valor={p.paraHoje.length} sufixo={n(p.paraHoje.length, "tarefa", "tarefas")} texto={p.paraHoje[0]?.titulo ?? "nada vence hoje"} href={`${base}?aba=tarefas`} i={0} />
        <Indicador tom="coral" icone={<CalendarClock {...ICO} />} titulo="Passaram do prazo" valor={p.atrasadas.length} sufixo={n(p.atrasadas.length, "tarefa", "tarefas")} texto={p.atrasadas.length ? "dá para remarcar" : "nada para trás"} href={`${base}?aba=tarefas`} i={1} />
        <Indicador tom="lavanda" icone={<Flag {...ICO} />} titulo="Esperando você" valor={p.esperando.length} sufixo={n(p.esperando.length, "pedido", "pedidos")} texto={p.esperando.length ? "a equipe para aqui" : "ninguém parado"} href={`${base}?aba=tarefas`} i={2} />
        {caixa ? (
          <Indicador tom="broto" icone={<Wallet {...ICO} />} titulo={`Saldo de ${mes}`} valor={Math.abs(Math.round(saldo / 100))} prefixo={saldo < 0 ? "−R$ " : "R$ "} texto={caixa.entrou || caixa.saiu ? `entrou ${brl(caixa.entrou).replace(",00", "")}${freelaTudo ? " · toda a Freela" : ""}` : "nada lançado"} href={linkCaixa} i={3} />
        ) : (
          <Indicador tom="broto" icone={<CheckCheck {...ICO} />} titulo="Feitas na semana" valor={p.feitasSemana} sufixo={n(p.feitasSemana, "tarefa", "tarefas")} texto={dif > 0 ? `${dif} a mais que na anterior` : dif < 0 ? `${-dif} a menos que na anterior` : "igual à anterior"} href={`${base}?aba=tarefas`} i={3} />
        )}
      </div>

      <div className={`pl-grid pl-gE ${semCaixa ? "sem-caixa" : ""}`}>
        <section className={`pl-card pl-s5 pl-l4 ${semCaixa ? "pl-u4" : "pl-u3"} e1 pl-entra`} style={{ ["--i" as string]: 4 }} aria-labelledby="pe-fazer">
          <div className="pl-card-h">
            <h2 id="pe-fazer">O que fazer agora</h2>
          </div>
          {p.fazer.length === 0 && <p className="pl-vazio">Nada aberto{frente ? ` em ${frente}` : ""}.</p>}
          {p.fazer.map((d) => {
            const pz = d.prazo ? prazoLegivel(d.prazo, hojeMs) : null;
            const tarde = !!d.prazo && d.prazo.getTime() < hojeMs;
            return (
              <div key={d.id} className="pl-row pl-fz">
                <ConcluirTarefa id={d.id} titulo={d.titulo} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <Link href={`/demandas/${d.id}`} className="pl-t block hover:underline">
                    {d.titulo}
                  </Link>
                  {d.motivo && (
                    <div className="pl-m">
                      <Motivo m={d.motivo} />
                    </div>
                  )}
                </div>
                {pz && <span className={`pl-r pl-qd ${tarde ? "pl-tarde" : ""}`}>{pz.texto}</span>}
              </div>
            );
          })}
          {p.abertas > 0 && (
            <Link href={`${base}?aba=tarefas`} className="pl-link" style={{ marginTop: 12 }}>
              Todas as tarefas ({p.abertas})
            </Link>
          )}
        </section>

        {caixa && (
          <section className="pl-card pl-s7 pl-l5 pl-u5 e1 pl-col pl-entra" style={{ ["--i" as string]: 5 }} aria-labelledby="pe-caixa">
            <div className="pl-card-h">
              <h2 id="pe-caixa">Fluxo de caixa</h2>
              {!vazioCaixa && (
                <div className="pl-r">
                  <LegendaCaixa />
                </div>
              )}
            </div>
            {vazioCaixa ? (
              <VazioCartao icone={<Wallet size={24} strokeWidth={1.6} />} titulo="Nada lançado ainda" texto="O gráfico aparece com o primeiro valor que entrar ou sair." acao={{ rotulo: "Lançar", href: linkCaixa }} />
            ) : (
              <>
                <SeisMeses hist={caixa.hist} atual={p.comp} link={(c) => `${base}?aba=caixa&mes=${c}`} />
                <p className="pl-nota-p">
                  <Lock size={15} strokeWidth={1.8} aria-hidden />
                  Só você vê o caixa{freelaTudo ? ". Aqui é o da Freela toda, sem o filtro de projeto" : ""}.
                </p>
              </>
            )}
          </section>
        )}

        <section className={`pl-card ${semCaixa ? "pl-s7 pl-l4 pl-u4" : "pl-s4 pl-l3 pl-u4"} e2 pl-entra`} style={{ ["--i" as string]: 6 }} aria-labelledby="pe-metas">
          <div className="pl-card-h">
            <h2 id="pe-metas">Metas</h2>
            <div className="pl-r">
              <BotaoNovaMeta icone />
            </div>
          </div>
          {p.metas.length === 0 && <p className="pl-vazio">Nenhuma meta de {nomeArea(area)}. Crie uma no +.</p>}
          {p.metas.slice(0, 5).map((m, i) => (
            <div key={m.id} className="pl-mt">
              <div className="pl-mt-t">
                <b>{m.nome}</b>
                <span>{m.pct}%</span>
              </div>
              <Barra pct={m.pct} tom={m.tom} i={i} rotulo={`Progresso de ${m.nome}`} />
              <div className="pl-m">{m.medida === "numero" ? `${m.atual.toLocaleString("pt-BR")} de ${(m.alvo ?? 0).toLocaleString("pt-BR")}${m.unidade ? ` ${m.unidade}` : ""}` : andamentoEtapas(m.etapas)}</div>
            </div>
          ))}
        </section>

        <section className="pl-card pl-s12 pl-l8 pl-u8 e3 pl-col pl-entra" style={{ ["--i" as string]: 7 }} aria-labelledby="pe-proj">
          <div className="pl-card-h">
            <h2 id="pe-proj">{frente ? "Projeto" : "Projetos"}</h2>
            <div className="pl-r">
              <Link href={`${base}?aba=projetos`} className="pl-link">
                Ver todos
              </Link>
            </div>
          </div>
          {p.projetos.length === 0 ? (
            <VazioCartao icone={<FolderPlus size={24} strokeWidth={1.6} />} titulo="Nenhum projeto ainda" texto="Cada projeto ganha a página dele, com as tarefas separadas." acao={{ rotulo: "Projeto", href: `${base}?aba=projetos` }} />
          ) : (
            <div className="pl-pjs">
              {p.projetos.slice(0, 8).map((x, i) => (
                <Link key={x.chave} href={x.href ?? `${base.split("/").slice(0, 3).join("/")}/${encodeURIComponent(x.nome)}`} className="pl-pj">
                  <span className="pl-pj-t">
                    <b>{x.nome}</b>
                    {x.selo && <span className="pl-chip">{x.selo}</span>}
                  </span>
                  {x.texto && <span className="pl-pj-x">{x.texto}</span>}
                  <Barra pct={x.total ? (x.feitas / x.total) * 100 : 0} tom={x.tom} i={i} />
                  <span className="pl-m13">{x.total ? `${x.feitas} de ${x.total} ${n(x.total, "feita", "feitas")}` : "sem tarefas ainda"}</span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className={`pl-card ${semCaixa ? "pl-s12" : "pl-s8"} pl-l4 pl-u4 e4 pl-entra`} style={{ ["--i" as string]: 8 }} aria-labelledby="pe-semana">
          <div className="pl-card-h">
            <h2 id="pe-semana">Próximos 7 dias</h2>
          </div>
          {p.semana
            .filter((d, i) => !i || d.itens.length)
            .map((d, i) => (
              <div key={d.iso} className={`pl-sm-d ${i ? "" : "hoje"}`}>
                <span>{d.rotulo}</span>
                <div>
                  {d.itens.length === 0 && <em>livre</em>}
                  {d.itens.slice(0, 4).map((t) => (
                    <Link key={t.id} href={`/demandas/${t.id}`} title={t.titulo} style={{ ["--c" as string]: `var(--${tom}-bg)`, ["--cc" as string]: `var(--${tom}-ink)` }}>
                      {t.titulo}
                    </Link>
                  ))}
                  {d.itens.length > 4 && <em>e mais {d.itens.length - 4}</em>}
                </div>
              </div>
            ))}
          {livres.length > 0 && <p className="pl-sm-l">Livres: {lista(livres)}.</p>}
        </section>

        {p.freela && !frente && (
          <>
            <section className="pl-card pl-s7 pl-l8 pl-u8 e5 pl-col pl-entra" style={{ ["--i" as string]: 9 }} aria-labelledby="pe-cli">
              <div className="pl-card-h">
                <h2 id="pe-cli">Clientes</h2>
                <div className="pl-r">
                  <Link href="/clientes" className="pl-link">
                    Ver todos
                  </Link>
                </div>
              </div>
              {p.freela.clientes.length === 0 ? (
                <VazioCartao icone={<Users size={24} strokeWidth={1.6} />} titulo="Nenhum cliente ainda" texto="Quem fechar com você aparece aqui." acao={{ rotulo: "Cliente", href: "/clientes" }} />
              ) : (
                <div className="pl-cls">
                  {p.freela.clientes.map((x, i) => (
                    <Link key={x.id} href={`/clientes/${x.id}`} className="pl-cl">
                      <span className="pl-cl-a" style={{ background: `var(--${TONS[i % TONS.length]}-forte)` }} aria-hidden>
                        {x.nome.charAt(0).toUpperCase()}
                      </span>
                      <div>
                        <b>{x.nome}</b>
                        <small>{x.pausado ? "Pausado" : x.porMes ? "Contrato mensal" : x.projeto ? "Projeto" : "Sem projeto aberto"}</small>
                        {(x.porMes > 0 || x.projeto) && <small>{x.porMes ? `${brl(x.porMes).replace(",00", "")} por mês` : x.projeto}</small>}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
            <section className="pl-card pl-s5 pl-l4 pl-u4 e5 pl-entra" style={{ ["--i" as string]: 10 }} aria-labelledby="pe-rec">
              <div className="pl-card-h">
                <h2 id="pe-rec">A receber</h2>
                <div className="pl-r">
                  <span className="pl-chip">{brl(p.freela.total.valor).replace(",00", "")}</span>
                </div>
              </div>
              {p.freela.faturas.length === 0 && <p className="pl-vazio">Nada para receber agora.</p>}
              {p.freela.faturas.map((f) => {
                const tarde = f.vencimento.getTime() < hojeMs;
                return (
                  <div key={f.id} className="pl-row">
                    <div style={{ minWidth: 0 }}>
                      <div className="pl-t truncate">{f.cliente.nome}</div>
                      <div className={`pl-m ${tarde ? "pl-tarde" : ""}`}>
                        {tarde ? "venceu" : "vence"} {dataCurta(f.vencimento)}
                      </div>
                    </div>
                    <div className="pl-r">
                      <b className="pl-vl">{brl(f.valor)}</b>
                    </div>
                  </div>
                );
              })}
              <Link href="/financeiro/receber" className="pl-link" style={{ marginTop: 12 }}>
                {p.freela.total.quantas > 5 ? `Ver as ${p.freela.total.quantas} cobranças` : "Cobrar ou marcar como recebida"}
              </Link>
            </section>
          </>
        )}
      </div>
    </>
  );
}
