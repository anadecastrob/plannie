import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { apagarLancamentoCaixa, arquivarProjetoArea, criarProjetoArea, lancarCaixa, marcarRealizadoCaixa } from "@/acoes/empresas";
import { Captura } from "@/components/captura";
import { Ponto } from "@/components/central";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { TopoPagina } from "@/components/planner/blocos";
import { BotaoTarefa } from "@/components/planner/botoes";
import { PainelEmpresa } from "@/components/planner/painel-empresa";
import { Caixa, Campo, Vazio } from "@/components/ui";
import { areaDoSlug, carregarCentral, type DemandaCentral, mesmaPessoa } from "@/lib/central";
import { ABAS_EMPRESA, type AbaEmpresa, type Area, AREAS, ehEmpresa, nomeArea, nomeMotivo, slugArea } from "@/lib/central-tipos";
import { competenciaDe, dataCurta, ehCompetencia, hoje, isoDia, mesAno, somarMeses } from "@/lib/datas";
import { ehDona } from "@/lib/dona";
import { caixaDaArea, chaveNome, frentesTodas, projetosDaArea, temCaixa } from "@/lib/empresas";
import { brl } from "@/lib/etapas";
import { carregarMetas } from "@/lib/metas";
import { painelDaArea } from "@/lib/painel-empresa";
import { prazoLegivel, statusDemanda } from "@/lib/rotulos";
import { exigirUsuario } from "@/lib/sessao";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ area: string }> }) {
  const a = areaDoSlug((await params).area);
  return { title: a ? nomeArea(a) : "Área" };
}

/** "−R$ 10,00" com o sinal de menos; zero nunca vira "-R$ 0,00". */
const sinal = (n: number) => (n < 0 ? `−${brl(-n)}` : brl(n || 0));

/**
 * Uma área da Central. Abre no Painel; as outras abas são Tarefas, Projetos,
 * Metas e Fluxo de caixa (só para a dona do painel).
 */
export default async function PaginaArea({ params, searchParams }: { params: Promise<{ area: string; frente?: string[] }>; searchParams: Promise<{ aba?: string; mes?: string }> }) {
  await exigirUsuario();
  const [p, sp] = await Promise.all([params, searchParams]);
  const area = areaDoSlug(p.area);
  if (!area) notFound();
  const slug = slugArea(area);
  if (p.area !== slug) {
    const q = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string")).toString();
    redirect(`/area/${slug}${(p.frente ?? []).map((f) => `/${encodeURIComponent(decodeURIComponent(f))}`).join("")}${q ? `?${q}` : ""}`);
  }
  const nome = nomeArea(area);
  const frentes = await frentesTodas();
  // O projeto do endereço vale sem diferença de maiúscula, acento ou espaço.
  const pedido = p.frente?.[0] ? decodeURIComponent(p.frente[0]) : null;
  const frente = pedido ? (frentes[area].find((f) => chaveNome(f) === chaveNome(pedido)) ?? null) : null;
  if (pedido && !frente) notFound();
  const empresa = ehEmpresa(area);
  const dona = await ehDona();
  const abas = ABAS_EMPRESA.filter((a) => a.id !== "caixa" || (empresa && dona));
  const aba: AbaEmpresa = abas.find((a) => a.id === sp.aba)?.id ?? "painel";
  const base = `/area/${slug}${frente ? `/${encodeURIComponent(frente)}` : ""}`;
  const comAba = (a: AbaEmpresa) => (a === "painel" ? base : `${base}?aba=${a}`);
  const linkFrente = (f: string | null) => `/area/${slug}${f ? `/${encodeURIComponent(f)}` : ""}${aba !== "painel" ? `?aba=${aba}` : ""}`;

  const c = await carregarCentral();
  const daArea = c.abertas.filter((d) => d.areaFinal === area && (!frente || d.frenteFinal === frente));
  const info = AREAS.find((a) => a.id === area)!;

  return (
    <>
      <TopoPagina
        titulo={
          <span className="flex items-center gap-3.5">
            <Ponto area={area} tamanho={16} />
            {frente ? `${nome} · ${frente}` : nome}
          </span>
        }
        sub={frente ? `Projeto ${frente}, dentro de ${nome}.` : info.texto}
        direita={<BotaoTarefa />}
      />

      <div className="pl-emp-nav">
        <nav className="pl-abas" aria-label={`Abas de ${nome}`}>
          <div className="pl-seg pl-seg-abas">
            {abas.map((a) => (
              <Link key={a.id} href={comAba(a.id)} aria-current={aba === a.id ? "page" : undefined}>
                {a.nome}
              </Link>
            ))}
          </div>
        </nav>
        {frentes[area].length > 0 && (
          <nav className="pl-fil" aria-label={`Projetos de ${nome}`}>
            <Link href={linkFrente(null)} className="pl-fl" aria-current={!frente ? "page" : undefined}>
              Todos os projetos
            </Link>
            {frentes[area].map((f) => (
              <Link key={f} href={linkFrente(f)} className="pl-fl" aria-current={frente === f ? "page" : undefined}>
                {f}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {aba === "painel" && <PainelEmpresa area={area} base={base} frente={frente} hojeMs={hoje().getTime()} p={await painelDaArea(area, frente, c, dona)} />}
      {aba === "tarefas" && <AbaTarefas area={area} frente={frente} daArea={daArea} c={c} />}
      {aba === "projetos" && <AbaProjetos area={area} slug={slug} frente={frente} c={c} />}
      {aba === "metas" && <AbaMetas area={area} />}
      {aba === "caixa" && dona && <AbaCaixa area={area} frente={frente} frentes={frentes[area]} mes={sp.mes} base={base} />}
    </>
  );
}

type Central = Awaited<ReturnType<typeof carregarCentral>>;

function AbaTarefas({ area, frente, daArea, c }: { area: Area; frente: string | null; daArea: DemandaCentral[]; c: Central }) {
  const hojeMs = hoje().getTime();
  const grupos = [
    { nome: "Esperando você", itens: daArea.filter((d) => c.precisa.includes(d)) },
    { nome: "Suas tarefas", itens: daArea.filter((d) => c.minhas.includes(d)) },
    { nome: "Com a equipe", itens: daArea.filter((d) => !mesmaPessoa(d.responsavel, c.titular)) },
  ];
  return (
    <>
      <div className="mb-8">
        <Captura area={area} />
      </div>
      {daArea.length === 0 ? (
        <Vazio titulo="Nada aberto aqui" texto={`Tarefas com a área ${nomeArea(area)}${frente ? ` e o projeto ${frente}` : ""} aparecem aqui. Um agente pode marcar a área ao criar a demanda.`} />
      ) : (
        <div className="flex flex-col gap-6">
          {grupos
            .filter((g) => g.itens.length)
            .map((g) => (
              <section key={g.nome} className="caixa p-5 sm:p-6">
                <header className="mb-2 flex items-center justify-between">
                  <h2 className="text-[20px] tracking-[-0.035em]">{g.nome}</h2>
                  <span className="rotulo-mono">{g.itens.length}</span>
                </header>
                <ul>
                  {g.itens.map((d) => {
                    const pz = prazoLegivel(d.prazo, hojeMs);
                    return (
                      <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-linha py-3">
                        <Link href={`/demandas/${d.id}`} className="min-w-0 flex-1 text-[15px] font-medium hover:underline">
                          {d.titulo}
                          {d.frenteFinal && !frente ? <span className="ml-2 text-[13px] text-tinta-3">{d.frenteFinal}</span> : null}
                        </Link>
                        <span className="text-[13px] text-tinta-3">
                          {d.responsavel}
                          {c.precisa.includes(d) ? ` · ${nomeMotivo(d.motivo)}` : ""} · {statusDemanda(d.status).nome}
                        </span>
                        <span className={`num w-[120px] text-right text-[12.5px] ${pz.cor || "text-tinta-3"}`}>{pz.texto}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
        </div>
      )}
    </>
  );
}

async function AbaProjetos({ area, slug, frente, c }: { area: Area; slug: string; frente: string | null; c: Central }) {
  const projetos = await projetosDaArea(area);
  const abertas = c.abertas.filter((d) => d.areaFinal === area);
  const semProjeto = abertas.filter((d) => !d.frenteFinal || !projetos.some((p) => p.nome === d.frenteFinal)).length;
  return (
    <div className="flex flex-col gap-6">
      {projetos.length === 0 ? (
        <Vazio titulo="Nenhum projeto ainda" texto="Crie o primeiro abaixo. Cada projeto ganha a sua página, com as tarefas e o caixa só dele." icone="projetos" />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projetos.map((p) => {
            const doProjeto = abertas.filter((d) => d.frenteFinal === p.nome);
            const esperando = doProjeto.filter((d) => c.precisa.includes(d)).length;
            return (
              <li key={p.nome} className={`caixa flex flex-col gap-3 p-5 ${frente === p.nome ? "ring-2 ring-[var(--accent)]" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-[20px] tracking-[-0.035em]">{p.nome}</h2>
                  {p.id && (
                    <form action={arquivarProjetoArea.bind(null, p.id)}>
                      <Confirmar className="btn btn-fantasma btn-sm" texto="Arquivar?">
                        Arquivar
                      </Confirmar>
                    </form>
                  )}
                </div>
                {p.descricao && <p className="text-[14px] text-tinta-3">{p.descricao}</p>}
                <p className="text-[13.5px] text-tinta-2">
                  <b className="num">{doProjeto.length}</b> aberta{doProjeto.length === 1 ? "" : "s"}
                  {esperando ? ` · ${esperando} esperando você` : ""}
                </p>
                <div className="mt-auto">
                  <Link href={`/area/${slug}/${encodeURIComponent(p.nome)}`} className="btn btn-linha btn-sm">
                    Abrir projeto
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {semProjeto > 0 && (
        <p className="text-[13.5px] text-tinta-3">
          {semProjeto} tarefa{semProjeto === 1 ? "" : "s"} de {nomeArea(area)} sem projeto. Para pôr num projeto, abra a tarefa e escolha em Projeto.
        </p>
      )}
      <Caixa titulo="Novo projeto" sub={`Fica dentro de ${nomeArea(area)}, com página própria.`} icone="mais">
        <Form acao={criarProjetoArea} limparAoSalvar className="grid items-end gap-3 sm:grid-cols-[1fr_1.6fr_auto]">
          <input type="hidden" name="area" value={area} />
          <Campo rotulo="Nome">
            <input name="nome" className="campo" required maxLength={60} placeholder="Ex.: Site novo" />
          </Campo>
          <Campo rotulo="Descrição (opcional)">
            <input name="descricao" className="campo" maxLength={200} placeholder="Uma linha sobre o projeto" />
          </Campo>
          <div className="pb-0.5">
            <Enviar pendente="Criando…">Criar projeto</Enviar>
          </div>
        </Form>
      </Caixa>
    </div>
  );
}

async function AbaMetas({ area }: { area: Area }) {
  const metas = (await carregarMetas()).filter((m) => m.area === area);
  if (!metas.length)
    return (
      <Vazio
        titulo="Nenhuma meta aqui"
        texto={`Crie em Planos e escolha a área ${nomeArea(area)}. A próxima etapa de cada meta vira tarefa do Hoje.`}
        icone="alvo"
        acao={
          <Link href="/planos" className="btn btn-acao btn-sm">
            Ir para Planos
          </Link>
        }
      />
    );
  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-4 sm:grid-cols-2">
        {metas.map((m) => {
          const proxima = m.etapas.find((e) => !e.feita && !e.dias.length);
          const semanais = m.etapas.filter((e) => e.dias.length);
          return (
            <li key={m.id} className="caixa flex flex-col gap-3 p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[19px] tracking-[-0.03em]">{m.nome}</h2>
                <span className="num text-[14px] font-semibold">{m.pct}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]" role="progressbar" aria-valuenow={m.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Progresso de ${m.nome}`}>
                <i className="block h-full rounded-full" style={{ width: `${m.pct}%`, background: `var(--${m.tom}-bar)` }} />
              </div>
              <p className="text-[13.5px] text-tinta-3">
                {m.medida === "numero"
                  ? `${m.atual.toLocaleString("pt-BR")} de ${(m.alvo ?? 0).toLocaleString("pt-BR")}${m.unidade ? ` ${m.unidade}` : ""}`
                  : proxima
                    ? `Próxima etapa: ${proxima.texto}`
                    : semanais.length
                      ? `Nesta semana: ${semanais.reduce((a, e) => a + Math.min(e.naSemana, e.dias.length), 0)} de ${semanais.reduce((a, e) => a + e.dias.length, 0)}`
                      : "Todas as etapas feitas."}
                {m.prazo ? ` · até ${mesAno(m.prazo).toLowerCase()}` : ""}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="text-[13.5px] text-tinta-3">
        Para criar ou mudar metas, use{" "}
        <Link href="/planos" className="link">
          Planos
        </Link>
        .
      </p>
    </div>
  );
}

async function AbaCaixa({ area, frente, frentes, mes, base }: { area: Area; frente: string | null; frentes: string[]; mes?: string; base: string }) {
  if (!temCaixa(area)) return null;
  const atual = competenciaDe();
  const comp = ehCompetencia(mes) ? mes : atual;
  const r = await caixaDaArea(area, comp, frente);
  const url = (c: string) => `${base}?aba=caixa${c !== atual ? `&mes=${c}` : ""}`;
  const topo = Math.max(1, ...r.historico.flatMap((h) => [h.entrou, h.saiu]));
  const hojeIso = isoDia();
  const numeros: { rotulo: string; valor: number; cor?: string; forte?: boolean; texto?: string; normal?: boolean }[] = [
    { rotulo: "Vinha do mês anterior", valor: r.saldoAntes },
    { rotulo: "Entrou", valor: r.entrou, cor: "text-ok" },
    { rotulo: "Saiu", valor: r.saiu ? -r.saiu : 0, normal: true },
    { rotulo: "Saldo no fim do mês", valor: r.saldoFim, forte: true },
    { rotulo: "Com o previsto", valor: r.previstoFim, texto: r.aEntrar || r.aSair ? `+${brl(r.aEntrar)} a entrar, ${sinal(-r.aSair)} a sair` : "Nada previsto" },
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13.5px] text-tinta-3">
          Só você vê este caixa{frente ? `, filtrado pelo projeto ${frente}` : ""}. Fica fora da API dos agentes.
        </p>
        <div className="flex items-center gap-1.5">
          <Link href={url(somarMeses(comp, -1))} className="btn btn-linha btn-sm" aria-label="Mês anterior">
            ←
          </Link>
          <span className="min-w-[140px] text-center text-[14px] font-semibold">{mesAno(comp)}</span>
          <Link href={url(somarMeses(comp, 1))} className="btn btn-linha btn-sm" aria-label="Próximo mês">
            →
          </Link>
        </div>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {numeros.map((n) => (
          <li key={n.rotulo} className="caixa p-4">
            <p className="text-[12.5px] text-tinta-3">{n.rotulo}</p>
            <p className={`num mt-1 text-[22px] ${n.forte ? "font-semibold" : ""} ${n.valor < 0 && !n.normal ? "text-erro" : (n.cor ?? "")}`}>{sinal(n.valor)}</p>
            {n.texto && <p className="mt-1 text-[12px] text-tinta-3">{n.texto}</p>}
          </li>
        ))}
      </ul>

      <Caixa titulo="Lançar" sub="Dinheiro que entrou, saiu ou ainda vai entrar ou sair." icone="mais">
        <Form acao={lancarCaixa} limparAoSalvar className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[110px_1.4fr_1fr_120px_150px_auto]">
          <input type="hidden" name="area" value={area} />
          <Campo rotulo="Tipo">
            <select name="tipo" className="campo" defaultValue="SAIDA">
              <option value="SAIDA">Saída</option>
              <option value="ENTRADA">Entrada</option>
            </select>
          </Campo>
          <Campo rotulo="Descrição">
            <input name="descricao" className="campo" placeholder="Ex.: Mensalidade do servidor" required maxLength={120} />
          </Campo>
          <Campo rotulo="Projeto">
            <select name="frente" className="campo" defaultValue={frente ?? ""}>
              <option value="">Sem projeto</option>
              {frentes.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Valor (R$)">
            <input name="valor" className="campo" inputMode="decimal" placeholder="150,00" required />
          </Campo>
          <Campo rotulo="Dia">
            <input name="dia" type="date" className="campo" defaultValue={comp === atual ? hojeIso : `${comp}-10`} required />
          </Campo>
          <div className="flex items-center gap-3 pb-1">
            <label className="flex items-center gap-1.5 text-[13.5px]">
              <input type="checkbox" name="realizado" className="h-4 w-4" /> já aconteceu
            </label>
            <Enviar pendente="Salvando…">Lançar</Enviar>
          </div>
        </Form>
      </Caixa>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Caixa titulo={`Lançamentos de ${mesAno(comp).toLowerCase()}`} icone="lista">
          {r.lancamentos.length === 0 ? (
            <p className="text-[14px] text-tinta-3">Nada lançado neste mês.</p>
          ) : (
            <ul>
              {r.lancamentos.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-linha py-2.5 first:border-t-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-medium">{l.descricao}</p>
                    <p className="text-[12.5px] text-tinta-3">
                      {[dataCurta(l.dia), l.frente, l.realizado ? (l.tipo === "ENTRADA" ? "entrou" : "saiu") : "previsto"].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <span className={`num text-[14px] ${l.tipo === "ENTRADA" ? "text-ok" : ""} ${l.realizado ? "" : "opacity-60"}`}>
                    {l.tipo === "ENTRADA" ? "+" : "−"}
                    {brl(l.valor)}
                  </span>
                  <Form
                    acao={async () => {
                      "use server";
                      return marcarRealizadoCaixa(l.id, !l.realizado);
                    }}
                  >
                    <Enviar className="btn btn-fantasma btn-sm" pendente="…">
                      {l.realizado ? "Desfazer" : l.tipo === "ENTRADA" ? "Entrou" : "Saiu"}
                    </Enviar>
                  </Form>
                  <Form
                    acao={async () => {
                      "use server";
                      return apagarLancamentoCaixa(l.id);
                    }}
                  >
                    <Confirmar texto="Apagar?">Apagar</Confirmar>
                  </Form>
                </li>
              ))}
            </ul>
          )}
        </Caixa>

        <div className="flex flex-col gap-6">
          <Caixa titulo="Últimos 6 meses" sub="Só o que já entrou ou saiu." icone="financeiro">
            {r.historico.every((h) => !h.entrou && !h.saiu) ? (
              <p className="text-[14px] text-tinta-3">Nada entrou nem saiu nesses meses.</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {r.historico.map((h) => (
                  <li key={h.comp}>
                    <Link href={url(h.comp)} className="flex justify-between text-[13px] hover:underline">
                      <span className={h.comp === comp ? "font-semibold" : ""}>{mesAno(h.comp)}</span>
                      <span className="num">{sinal(h.entrou - h.saiu)}</span>
                    </Link>
                    <div className="mt-1 flex flex-col gap-0.5" aria-hidden>
                      <i className="block h-1.5 rounded-full" style={{ width: `${(h.entrou / topo) * 100}%`, background: "var(--broto-bar)" }} />
                      <i className="block h-1.5 rounded-full" style={{ width: `${(h.saiu / topo) * 100}%`, background: "var(--accent)" }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Caixa>
          {!frente && r.porFrente.length > 0 && (
            <Caixa titulo="Por projeto" sub={`O que já entrou e saiu em ${mesAno(comp).toLowerCase()}.`} icone="projetos">
              <ul>
                {r.porFrente.map((p) => (
                  <li key={p.nome} className="flex justify-between gap-3 border-t border-linha py-2 text-[13.5px] first:border-t-0">
                    <span>{p.nome}</span>
                    <span className="num text-tinta-2">
                      +{brl(p.entrou)} · {sinal(-p.saiu)}
                    </span>
                  </li>
                ))}
              </ul>
            </Caixa>
          )}
        </div>
      </div>
    </div>
  );
}
