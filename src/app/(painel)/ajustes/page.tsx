import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { BotaoPausa, EditarRotinas, RecomecarDoZero } from "@/components/planner/ajustes";
import { TopoPagina } from "@/components/planner/blocos";
import { dataCurta } from "@/lib/datas";
import { db } from "@/lib/db";
import { ehDona } from "@/lib/dona";
import { lerPausados } from "@/lib/pausados";
import { marcaPausada, PAUSADOS_PADRAO, PAUSAVEIS, pausaDaDemanda } from "@/lib/recursos";
import { ABERTAS } from "@/lib/rotulos";
import { exigirUsuario } from "@/lib/sessao";
import { contarZerar, GRUPOS_ZERAR } from "@/lib/zerar";

export const metadata = { title: "Ajustes" };
export const dynamic = "force-dynamic";

const Ir = ({ href, nome, sub }: { href: string; nome: string; sub?: string }) => (
  <Link href={href} className="pl-row pl-row-ir">
    <span className="min-w-0">
      <span className="pl-t block">{nome}</span>
      {sub && <span className="pl-m block">{sub}</span>}
    </span>
    <ChevronRight size={16} strokeWidth={1.8} className="pl-r pl-muted" aria-hidden />
  </Link>
);

/** O que não é do dia a dia: o que está pausado, o seu painel e o sistema. */
export default async function Ajustes() {
  await exigirUsuario();
  const [dona, pausados, abertas, posts] = await Promise.all([
    ehDona(),
    lerPausados(),
    db.demanda.findMany({ where: { status: { in: [...ABERTAS] } }, select: { id: true, titulo: true, frente: true, descricao: true, prazo: true }, orderBy: { criadoEm: "desc" } }),
    db.post.groupBy({ by: ["marca"], where: { status: { notIn: ["CANCELADO"] } }, _count: { _all: true } }),
  ]);
  const tarefas = (id: string) => abertas.filter((d) => pausaDaDemanda(d) === id);
  const nPosts = (id: "marca") => posts.filter((p) => marcaPausada(p.marca, { ...PAUSADOS_PADRAO, marca: id === "marca" })).reduce((s, p) => s + p._count._all, 0);
  const conta = (id: string) => {
    const t = tarefas(id).length;
    const p = id === "marca" ? nPosts(id) : 0;
    return [t ? `${t} ${t === 1 ? "tarefa aberta" : "tarefas abertas"}` : null, p ? `${p} ${p === 1 ? "post" : "posts"}` : null].filter(Boolean).join(" · ");
  };

  return (
    <>
      <TopoPagina titulo="Ajustes" sub="O que não é do dia a dia fica aqui." />
      <div className="pl-grid">
        {dona && (
          <section className="pl-card pl-s6 pl-l4 pl-entra" style={{ ["--i" as string]: 1 }} aria-labelledby="aj-pausados">
            <div className="pl-card-h">
              <h2 id="aj-pausados">Pausados</h2>
            </div>
            <p className="pl-muted" style={{ fontSize: 14, margin: "-6px 0 10px" }}>
              Saíram das telas, mas nada foi apagado. Reativar traz tudo de volta.
            </p>
            {PAUSAVEIS.map((p) => {
              const lista = tarefas(p.id);
              return (
                <div key={p.id} className="pl-pausa">
                  <div className="pl-row">
                    <div className="min-w-0">
                      <div className="pl-t">{p.nome}</div>
                      <div className="pl-m">
                        {pausados[p.id] ? conta(p.id) || p.texto : `Nas telas · ${conta(p.id) || p.texto}`}
                      </div>
                    </div>
                    <div className="pl-r">
                      <BotaoPausa id={p.id} nome={p.nome} pausado={pausados[p.id]} />
                    </div>
                  </div>
                  {pausados[p.id] && lista.length > 0 && (
                    <details className="pl-pausa-l">
                      <summary>Ver as tarefas</summary>
                      <ul>
                        {lista.map((d) => (
                          <li key={d.id}>
                            <Link href={`/demandas/${d.id}`} className="hover:underline">
                              {d.titulo}
                            </Link>
                            {d.prazo && <span className="pl-muted"> · {dataCurta(d.prazo)}</span>}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              );
            })}
          </section>
        )}
        <section className="pl-card pl-s6 pl-l4 pl-entra" style={{ ["--i" as string]: 2 }} aria-labelledby="aj-painel">
          <div className="pl-card-h">
            <h2 id="aj-painel">Seu painel</h2>
          </div>
          <EditarRotinas />
          {dona && <Ir href="/dinheiro?orcamento=1" nome="Orçamento do mês" />}
          {dona && <Ir href="/pixels?livros=ajustes#biblioteca" nome="Biblioteca" sub="Meta do ano e hábito de leitura" />}
          <Ir href="/demandas" nome="Todas as tarefas" sub="Lista completa, com as recorrentes" />
        </section>
        <section className="pl-card pl-s12 pl-l4 pl-entra" style={{ ["--i" as string]: 3 }} aria-labelledby="aj-sistema">
          <div className="pl-card-h">
            <h2 id="aj-sistema">Sistema</h2>
          </div>
          <Ir href="/skills" nome="Skills dos agentes" />
          <Ir href="/studio" nome="Dados do studio" sub="Nome e dados que o cliente vê nos contratos e cobranças" />
          <Ir href="/conexoes" nome="Conexões" />
          <Ir href="/chaves" nome="API e chaves" />
          <Ir href="/conta" nome="Conta e sistema" />
        </section>
        {dona && (
          <section className="pl-card pl-s12 pl-l8 pl-entra" style={{ ["--i" as string]: 4 }} aria-labelledby="aj-zerar">
            <div className="pl-card-h">
              <h2 id="aj-zerar">Recomeçar do zero</h2>
            </div>
            <p className="pl-muted" style={{ fontSize: 14, margin: "-6px 0 12px" }}>
              Para reorganizar do começo. Marque só o que quer apagar; cada caixa diz o que sai e quanto. Clientes, projetos, contratos, mensalidades, links de pagamento, metas, hábitos, livros, notas e conteúdo nunca saem.
            </p>
            <RecomecarDoZero grupos={GRUPOS_ZERAR} contagem={await contarZerar()} />
          </section>
        )}
      </div>
    </>
  );
}
