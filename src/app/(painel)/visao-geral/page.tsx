import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Miniatura, SeloEstado, SeloRede } from "@/components/conteudo";
import { LinhaDemanda } from "@/components/demandas";
import { Icone, type NomeIcone } from "@/components/icones";
import { Avatar, quando, Vazio } from "@/components/ui";
import { resumoIntegracoes } from "@/lib/config";
import { competenciaDe, diaMes, diasAte, FUSO, hoje, isoDia, mesAno } from "@/lib/datas";
import { db } from "@/lib/db";
import { AGENTES, brl } from "@/lib/etapas";
import { numerosDaSemana } from "@/lib/negocios";
import { lerPausados } from "@/lib/pausados";
import { foraDaTela, marcaPausada } from "@/lib/recursos";
import { exigirUsuario } from "@/lib/sessao";
import { atencaoConteudo, postsEntre, somarDias } from "@/lib/conteudo";
import { horaDe } from "@/lib/conteudo-tipos";
import { contarVisoes, gerarRecorrentes, listarDemandas } from "@/lib/demandas";
import { canaisComResumo } from "@/lib/marketing";
import { corNota, formatarMetrica } from "@/lib/marketing-tipos";
import { prepararMes, resumoSaidas } from "@/lib/financas";
import { resumoDoMes } from "@/lib/studio";

export const metadata = { title: "Visão geral" };

function saudacao() {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: process.env.TZ_NEGOCIO || "America/Sao_Paulo" }).format(new Date()));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

export default async function VisaoGeral() {
  const eu = await exigirUsuario();
  await Promise.all([prepararMes(), gerarRecorrentes()]);
  const pausados = await lerPausados();
  const PROSP = !pausados.prospeccao;
  const agora = hoje();
  const em7 = new Date(agora.getTime() + 7 * 86_400_000);
  const em30 = new Date(agora.getTime() + 30 * 86_400_000);
  const [mes, fora, atrasadas, proximas, dominios, clientes, contasAtrasadas, contasProximas, saidas, paraHoje] = await Promise.all([
    resumoDoMes(),
    db.projeto.findMany({ where: { monitorar: true, situacao: "FORA", status: { not: "ENCERRADO" } }, select: { id: true, nome: true, ultimoErro: true, cliente: { select: { nome: true } } }, take: 5 }),
    db.fatura.findMany({ where: { status: "PENDENTE", vencimento: { lt: agora } }, orderBy: { vencimento: "asc" }, select: { id: true, valor: true, cliente: { select: { id: true, nome: true } } }, take: 50 }),
    db.fatura.findMany({ where: { status: "PENDENTE", vencimento: { gte: agora, lte: em7 } }, orderBy: { vencimento: "asc" }, include: { cliente: { select: { id: true, nome: true } } }, take: 8 }),
    db.projeto.findMany({ where: { status: { not: "ENCERRADO" }, dominioVenceEm: { not: null, lte: em30 } }, orderBy: { dominioVenceEm: "asc" }, select: { id: true, nome: true, dominio: true, dominioVenceEm: true }, take: 5 }),
    db.cliente.count({ where: { status: "ATIVO" } }),
    db.despesa.aggregate({ where: { status: "PENDENTE", vencimento: { lt: agora } }, _sum: { valor: true }, _count: { _all: true } }),
    db.despesa.findMany({ where: { status: "PENDENTE", automatica: false, vencimento: { gte: agora, lte: em7 } }, orderBy: { vencimento: "asc" }, include: { freela: { select: { nome: true } } }, take: 8 }),
    resumoSaidas(),
    listarDemandas({ visao: "hoje", semPausados: true }),
  ]);
  const [n, resumo, responderam, previasParadas, pendentes, feed, total] = await Promise.all([
    numerosDaSemana(),
    resumoIntegracoes(),
    db.negocio.findMany({ where: { etapa: "RESPONDEU", conversaPausada: false }, orderBy: { etapaEm: "desc" }, take: 4, select: { id: true, nome: true, cidade: true, etapaEm: true } }),
    db.negocio.findMany({ where: { etapa: "PREVIA_PRONTA" }, orderBy: { etapaEm: "asc" }, take: 4, select: { id: true, nome: true, cidade: true, etapaEm: true } }),
    db.cobranca.aggregate({ where: { status: { in: ["ABERTA", "PENDENTE"] }, expiraEm: { gt: new Date() } }, _sum: { valor: true }, _count: { _all: true } }),
    db.evento.findMany({ orderBy: { criadoEm: "desc" }, take: 10, include: { negocio: { select: { id: true, nome: true } } } }),
    db.negocio.count(),
  ]);
  const semana7 = new Date(Date.now() - 7 * 86_400_000);
  const [visoes, semana, projetosStatus, monitorados, mensalidadesAtivas, canais, chaves, atividades, ultimaAcao, demandasTodas, conteudo, postsTodos] = await Promise.all([
    contarVisoes({ semPausados: true }),
    listarDemandas({ visao: "semana", limite: 6, semPausados: true }),
    db.projeto.groupBy({ by: ["status"], _count: { _all: true } }),
    db.projeto.count({ where: { monitorar: true, status: { not: "ENCERRADO" } } }),
    db.mensalidade.count({ where: { status: "ATIVA" } }),
    canaisComResumo(),
    db.chaveApi.findMany({ where: { ativa: true }, select: { id: true, nome: true, ultimoUsoEm: true }, orderBy: { ultimoUsoEm: { sort: "desc", nulls: "last" } } }),
    db.atividade.groupBy({ by: ["chaveId", "status"], where: { chaveId: { not: null }, criadoEm: { gte: semana7 } }, _count: { _all: true } }),
    db.atividade.findFirst({ where: { chaveId: { not: null } }, orderBy: { criadoEm: "desc" }, select: { quem: true, criadoEm: true } }),
    db.demanda.findMany({ where: { status: { in: ["A_FAZER", "FAZENDO", "AGUARDANDO_CLIENTE"] } }, select: { responsavel: true, titulo: true, frente: true, descricao: true } }),
    atencaoConteudo(pausados),
    postsEntre(isoDia(), somarDias(isoDia(), 6)),
  ]);
  const demandasAbertas = demandasTodas.filter((d) => !foraDaTela(d, pausados));
  const postsPerto = postsTodos.filter((p) => !marcaPausada(p.marca, pausados));
  const projetosPor = (st: string) => projetosStatus.find((x) => x.status === st)?._count._all ?? 0;
  const canaisMeus = canais.filter((c) => c.marca !== "CLIENTE" && c.ativo);
  const canaisClientes = canais.filter((c) => c.marca === "CLIENTE" && c.ativo);
  const sitesFracos = canaisClientes.filter((c) => c.tipo === "SITE" && (c.metricas[0]?.atual ?? 100) < 50).length;
  const agentes = chaves.slice(0, 4).map((c) => ({
    nome: c.nome,
    uso: c.ultimoUsoEm,
    mudancas: atividades.filter((x) => x.chaveId === c.id && x.status < 400).reduce((a, x) => a + x._count._all, 0),
    demandas: demandasAbertas.filter((d) => d.responsavel === c.nome).length,
  }));
  const barrados = atividades.filter((x) => x.status === 403).reduce((a, x) => a + x._count._all, 0);
  const faltando = (["checkout", "whatsapp", "rastro", "email"] as const).filter((g) => !resumo[g]?.ativo && (PROSP || (g !== "whatsapp" && g !== "rastro")));
  const { atual: a, anterior: b } = n;
  const funil = [
    { nome: "Encontrados", valor: a.encontrados, antes: b.encontrados },
    { nome: "Com prévia", valor: a.previas, antes: b.previas },
    { nome: "Contatados", valor: a.contatados, antes: b.contatados },
    { nome: "Responderam", valor: a.responderam, antes: b.responderam },
    { nome: "Fecharam", valor: a.fechados, antes: b.fechados },
  ];
  const topo = Math.max(1, ...funil.map((f) => f.valor));
  const primeiroNome = eu.nome.split(" ")[0];

  const acoes: { titulo: string; texto: string; href: string; icone: NomeIcone; destaque?: boolean; perigo?: boolean }[] = [];
  if (fora.length) acoes.push({ titulo: `${fora.length} ${fora.length === 1 ? "projeto fora do ar" : "projetos fora do ar"}`, texto: fora.map((p) => `${p.nome} (${p.cliente.nome})`).join(", "), href: fora.length === 1 ? `/projetos/${fora[0].id}` : "/projetos", icone: "alerta", perigo: true });
  if (atrasadas.length) {
    const nomes = [...new Set(atrasadas.map((f) => f.cliente.nome))];
    acoes.push({ titulo: `${brl(atrasadas.reduce((a, f) => a + f.valor, 0))} atrasado`, texto: nomes.slice(0, 4).join(", ") + (nomes.length > 4 ? "…" : ""), href: "/financeiro/receber", icone: "fatura", perigo: true });
  }
  if (contasAtrasadas._count._all) acoes.push({ titulo: `${brl(contasAtrasadas._sum.valor ?? 0)} em contas atrasadas`, texto: `${contasAtrasadas._count._all} conta(s) a pagar já venceram`, href: "/financeiro/pagar", icone: "cartao", perigo: true });
  const atrasadasDem = paraHoje.filter((d) => d.prazo && d.prazo.getTime() < agora.getTime());
  if (atrasadasDem.length)
    acoes.push({
      titulo: `${atrasadasDem.length} ${atrasadasDem.length === 1 ? "demanda atrasada" : "demandas atrasadas"}`,
      texto: atrasadasDem.slice(0, 3).map((d) => d.titulo).join(", ") + (atrasadasDem.length > 3 ? "…" : ""),
      href: "/demandas?visao=atrasadas",
      icone: "demandas",
      perigo: true,
    });
  const naoSaiu = conteudo.semConfirmacao + conteudo.falhou;
  if (naoSaiu) acoes.push({ titulo: `${naoSaiu} ${naoSaiu === 1 ? "post sem confirmação" : "posts sem confirmação"}`, texto: "Passou da hora e ninguém confirmou, ou falhou ao publicar.", href: "/conteudo?vista=etapas", icone: "conteudo", perigo: true });
  if (conteudo.revisar) acoes.push({ titulo: `${conteudo.revisar} ${conteudo.revisar === 1 ? "post" : "posts"} para revisar`, texto: "Esperando a sua aprovação.", href: "/conteudo?vista=etapas", icone: "conteudo", destaque: true });
  if (dominios.length) acoes.push({ titulo: `${dominios.length} ${dominios.length === 1 ? "domínio vencendo" : "domínios vencendo"}`, texto: dominios.map((p) => `${p.dominio ?? p.nome} (${diasAte(p.dominioVenceEm!) < 0 ? "vencido" : `${diasAte(p.dominioVenceEm!)} d`})`).join(", "), href: `/projetos/${dominios[0].id}`, icone: "site" });
  if (PROSP && responderam.length) acoes.push({ titulo: `${responderam.length === 4 ? "4+" : responderam.length} ${responderam.length === 1 ? "pessoa respondeu" : "pessoas responderam"}`, texto: responderam.map((r) => r.nome).join(", "), href: `/conversas?f=responderam&n=${responderam[0].id}`, icone: "mensagem", destaque: true });
  if (PROSP && previasParadas.length) acoes.push({ titulo: `${previasParadas.length} ${previasParadas.length === 1 ? "prévia esperando" : "prévias esperando"} envio`, texto: previasParadas.map((r) => r.nome).join(", "), href: `/negocios/${previasParadas[0].id}`, icone: "previas" });
  if (faltando.length) acoes.push({ titulo: `Falta ligar ${faltando.length === 1 ? "1 conexão" : `${faltando.length} conexões`}`, texto: faltando.map((g) => ({ checkout: "Checkout", whatsapp: "WhatsApp", rastro: "Rastro", email: "E-mail" })[g]).join(", "), href: `/conexoes?g=${faltando[0]}`, icone: "conexoes" });
  if (PROSP && acoes.length < 4) acoes.push({ titulo: "Buscar negócios novos", texto: "Sem site e com nota boa costumam ser o melhor alvo.", href: "/rastro", icone: "rastro" });

  return (
    <>
      <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="sobrelinha mb-2">{new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: FUSO }).format(new Date())}</p>
          <h1 className="text-[34px] leading-[1.02] sm:text-[44px]">
            {saudacao()}, {primeiroNome}.
          </h1>
          <p className="mt-3 text-[16px] text-tinta-3">
            {clientes ? (
              <>
                <b className="font-semibold text-tinta">{clientes}</b> {clientes === 1 ? "cliente ativo" : "clientes ativos"}, <b className="font-semibold text-tinta">{brl(mes.mrr.valor)}</b> por mês
                {PROSP && total ? (
                  <>
                    {" "}
                    e <b className="font-semibold text-tinta">{a.encontrados}</b> negócios novos na esteira esta semana.
                  </>
                ) : (
                  "."
                )}
              </>
            ) : PROSP && total ? (
              <>
                Esta semana entraram <b className="font-semibold text-tinta">{a.encontrados}</b> negócios e {a.fechados ? <b className="font-semibold text-ok">{brl(a.receita)}</b> : "nenhum fechamento ainda"}
                {a.fechados ? " fechados." : "."}
              </>
            ) : (
              PROSP ? "Cadastre o primeiro cliente ou ache os primeiros negócios." : "Cadastre o primeiro cliente."
            )}
          </p>
        </div>
        {PROSP && (
          <Link href="/rastro" className="btn btn-acao btn-lg">
            <Icone nome="rastro" /> Buscar negócios
          </Link>
        )}
      </header>

      <section className="escalonado mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { rotulo: "Recorrente", valor: brl(mes.mrr.valor), texto: "por mês", href: "/financeiro/receber" },
          { rotulo: `Entrou em ${mesAno(competenciaDe()).split(" ")[0].toLowerCase()}`, valor: brl(mes.recebido.valor), texto: mes.aReceber.valor ? `+ ${brl(mes.aReceber.valor)} a receber` : `${mes.recebido.quantas} pagamento(s)`, href: "/financeiro/receber" },
          { rotulo: "Saiu no mês", valor: brl(saidas.pago.valor), texto: saidas.aPagar.valor ? `+ ${brl(saidas.aPagar.valor)} a pagar` : `${saidas.pago.quantas} conta(s)`, href: "/financeiro/pagar" },
          { rotulo: "Sobrou no mês", valor: `${mes.recebido.valor - saidas.pago.valor < 0 ? "−" : ""}${brl(Math.abs(mes.recebido.valor - saidas.pago.valor))}`, texto: "entrou menos saiu", href: "/financeiro", cor: mes.recebido.valor - saidas.pago.valor < 0 ? "text-erro" : "" },
        ].map((x) => (
          <Link key={x.rotulo} href={x.href} className="caixa caixa-viva hachura p-5">
            <p className="rotulo">{x.rotulo}</p>
            <p className={`num mt-2 text-[26px] font-medium leading-none ${x.cor ?? ""}`}>{x.valor}</p>
            <p className="mt-2 text-[13px] text-tinta-3">{x.texto}</p>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section>
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 className="text-[19px]">Demandas da semana</h2>
            <Link href="/demandas" className="text-[13px] font-semibold text-tinta-3 hover:text-tinta">
              {visoes.abertas} {visoes.abertas === 1 ? "aberta" : "abertas"} →
            </Link>
          </div>
          <div className="caixa overflow-hidden">
            <div className="grid grid-cols-2 gap-px border-b border-linha bg-linha sm:grid-cols-4">
              {[
                { rotulo: "Hoje", n: visoes.hoje, href: "/demandas?visao=hoje" },
                { rotulo: "Atrasadas", n: visoes.atrasadas, href: "/demandas?visao=atrasadas", cor: visoes.atrasadas ? "text-erro" : "" },
                { rotulo: "Na semana", n: visoes.semana, href: "/demandas?visao=semana" },
                { rotulo: "Com o cliente", n: visoes.aguardando, href: "/demandas?visao=aguardando" },
              ].map((x) => (
                <Link key={x.rotulo} href={x.href} className="bg-superficie px-4 py-3.5 hover:bg-rebaixo">
                  <p className="truncate text-[12px] text-tinta-3">{x.rotulo}</p>
                  <p className={`num mt-1 text-[22px] font-medium leading-none ${x.cor ?? ""}`}>{x.n}</p>
                </Link>
              ))}
            </div>
            {semana.length ? (
              <ul className="divide-y divide-linha">
                {semana.slice(0, 6).map((d) => (
                  <LinhaDemanda key={d.id} d={d} hojeMs={agora.getTime()} />
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-[14px] text-tinta-3">Nada vencendo nesta semana. {visoes.abertas ? <Link href="/demandas?visao=abertas" className="link">Ver as abertas</Link> : <Link href="/demandas" className="link">Criar a primeira demanda</Link>}</p>
            )}
          </div>
        </section>

        <section>
          <h2 className="mb-4 text-[19px]">O que fazer agora</h2>
          <ul className="escalonado flex flex-col gap-3">
            {acoes.map((x) => (
              <li key={x.titulo}>
                <Link href={x.href} className={`caixa caixa-viva hachura flex items-center gap-4 p-4 ${x.perigo ? "border-erro/40 bg-erro-suave/60" : x.destaque ? "border-acao/40 bg-acao-suave/50" : ""}`}>
                  <span className={`icone-chip ${x.perigo ? "bg-erro text-white" : x.destaque ? "bg-acao text-acao-texto" : ""}`}>
                    <Icone nome={x.icone} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="display block text-[16px]">{x.titulo}</span>
                    <span className="block truncate text-[13px] text-tinta-3">{x.texto}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-tinta-3" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-6">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="text-[19px]">Conteúdo dos próximos 7 dias</h2>
          <Link href="/conteudo" className="text-[13px] font-semibold text-tinta-3 hover:text-tinta">
            Abrir o calendário →
          </Link>
        </div>
        {postsPerto.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {postsPerto.slice(0, 4).map((p) => (
              <li key={p.id}>
                <Link href={`/conteudo/posts/${p.id}`} className="caixa caixa-viva flex gap-3 p-3">
                  <Miniatura midias={p.midias} className="aspect-[4/5] w-[68px] shrink-0 rounded-[10px]" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <SeloRede id={p.rede} />
                      <span className="num text-[12.5px] text-tinta-2">
                        {isoDia(p.publicarEm!) === isoDia() ? "hoje" : diaMes(p.publicarEm)} {horaDe(p.publicarEm)}
                      </span>
                    </span>
                    <span className="mt-1 line-clamp-2 block text-[13.5px] font-semibold leading-snug">{p.titulo}</span>
                    <span className="mt-1.5 block">
                      <SeloEstado p={p} agoraMs={Date.now()} />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="caixa p-5 text-[14px] text-tinta-3">Nenhum post marcado para os próximos 7 dias.</p>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Link href="/projetos" className="caixa caixa-viva flex flex-col gap-4 p-5">
          <span className="flex items-center gap-3">
            <span className="icone-chip icone-chip-sm">
              <Icone nome="projetos" className="h-4 w-4" />
            </span>
            <span className="display flex-1 text-[17px]">Clientes e projetos</span>
            <ArrowRight className="h-4 w-4 text-tinta-3" />
          </span>
          <dl className="grid grid-cols-3 gap-3">
            {[
              { rotulo: "Clientes ativos", valor: clientes },
              { rotulo: "Em andamento", valor: projetosPor("EM_ANDAMENTO") },
              { rotulo: "Orçamentos", valor: projetosPor("ORCAMENTO") },
            ].map((x) => (
              <div key={x.rotulo}>
                <dt className="text-[12px] text-tinta-3">{x.rotulo}</dt>
                <dd className="num mt-1 text-[22px] font-medium leading-none">{x.valor}</dd>
              </div>
            ))}
          </dl>
          <ul className="flex flex-col gap-2 border-t border-linha pt-3 text-[13px]">
            <li className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${fora.length ? "bg-erro" : monitorados ? "bg-ok" : "bg-linha-forte"}`} aria-hidden />
              {monitorados ? (fora.length ? `${fora.length} de ${monitorados} sites fora do ar` : `${monitorados} ${monitorados === 1 ? "site no ar" : "sites no ar"}, monitorados a cada 5 min`) : "Nenhum site monitorado ainda"}
            </li>
            <li className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${dominios.length ? "bg-alerta" : "bg-linha-forte"}`} aria-hidden />
              {dominios.length ? `${dominios.length} ${dominios.length === 1 ? "domínio vence" : "domínios vencem"} em 30 dias` : "Nenhum domínio vencendo em 30 dias"}
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-linha-forte" aria-hidden />
              {projetosPor("ENTREGUE")} {projetosPor("ENTREGUE") === 1 ? "projeto entregue" : "projetos entregues"}, {mensalidadesAtivas} {mensalidadesAtivas === 1 ? "mensalidade ativa" : "mensalidades ativas"}
            </li>
          </ul>
        </Link>

        {!pausados.marca && (
        <section className="caixa flex flex-col">
          <Link href="/marketing" className="flex items-center gap-3 px-5 pt-5">
            <span className="icone-chip icone-chip-sm">
              <Icone nome="alvo" className="h-4 w-4" />
            </span>
            <span className="display flex-1 text-[17px]">Marketing</span>
            <ArrowRight className="h-4 w-4 text-tinta-3" />
          </Link>
          {canaisMeus.length ? (
            <ul className="mt-3 flex flex-col">
              {canaisMeus.slice(0, 5).map((c) => {
                const m = c.metricas.find((x) => x.atual !== null) ?? c.metricas[0];
                return (
                  <li key={c.id}>
                    <Link href={`/marketing/${c.id}`} className="flex items-center gap-3 px-5 py-2 hover:bg-rebaixo/50">
                      <Icone nome={c.icone as NomeIcone} className="h-4 w-4 shrink-0 text-tinta-3" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium">{c.nome}</span>
                        <span className="block truncate text-[12px] text-tinta-3">
                          {c.marca === "PESSOAL" ? "Pessoal" : "Studio"} · {m.nome}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className={`num block text-[15px] font-medium ${m.formato === "nota" ? corNota(m.atual) : ""}`}>{formatarMetrica(m.atual, m.formato)}</span>
                        {m.variacao && <span className={`num block text-[11px] font-semibold ${m.variacao.bom ? "text-ok" : "text-erro"}`}>{m.variacao.texto}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-5 pt-3 text-[14px] text-tinta-3">Acompanhe o site e as redes do studio e as suas para ver a evolução aqui.</p>
          )}
          <Link href="/marketing?marca=CLIENTE" className="mt-auto flex items-center gap-2 border-t border-linha px-5 py-3 text-[13px] text-tinta-3 hover:text-tinta">
            <span className="min-w-0 flex-1 truncate">
              {canaisClientes.length ? `${canaisClientes.length} ${canaisClientes.length === 1 ? "canal" : "canais"} de clientes` : "Nenhum canal de cliente"}
              {sitesFracos ? ` · ${sitesFracos} ${sitesFracos === 1 ? "site com nota baixa" : "sites com nota baixa"}` : ""}
            </span>
            {sitesFracos > 0 && <span className="selo selo-alerta">melhorar</span>}
          </Link>
        </section>
        )}

        <section className="caixa flex flex-col lg:col-span-2 xl:col-span-1">
          <Link href="/chaves" className="flex items-center gap-3 px-5 pt-5">
            <span className="icone-chip icone-chip-sm">
              <Icone nome="robo" className="h-4 w-4" />
            </span>
            <span className="display flex-1 text-[17px]">Agentes</span>
            <ArrowRight className="h-4 w-4 text-tinta-3" />
          </Link>
          {agentes.length ? (
            <>
              <ul className="mt-3 flex flex-col gap-2.5 px-5">
                {agentes.map((ag) => (
                  <li key={ag.nome} className="flex items-center gap-3">
                    <Avatar nome={ag.nome} tamanho={28} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{ag.nome}</span>
                      <span className="block truncate text-[12px] text-tinta-3">
                        {ag.uso ? `usado ${quando(ag.uso)}` : "nunca usado"} · {ag.mudancas} {ag.mudancas === 1 ? "mudança" : "mudanças"} em 7 d
                      </span>
                    </span>
                    <Link href={`/demandas?visao=abertas&resp=${encodeURIComponent(ag.nome)}`} className="shrink-0 whitespace-nowrap text-right" title="Demandas abertas com este agente">
                      <span className="num block text-[15px] font-medium">{ag.demandas}</span>
                      <span className="block text-[11px] text-tinta-3">demandas</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {!!barrados && (
                <p className="mx-5 mt-3 flex items-center gap-2 rounded-[10px] bg-alerta-suave px-3 py-2 text-[12px] text-alerta">
                  <Icone nome="escudo" className="h-3.5 w-3.5" /> {barrados} {barrados === 1 ? "tentativa barrada" : "tentativas barradas"} pela permissão em 7 dias
                </p>
              )}
            </>
          ) : (
            <p className="px-5 pt-3 text-[14px] text-tinta-3">Nenhum agente conectado. Crie uma chave para cada um, só com o que ele precisa.</p>
          )}
          <p className="mt-auto border-t border-linha px-5 py-3 text-[12px] text-tinta-3">{ultimaAcao ? `Última mudança: ${ultimaAcao.quem} ${quando(ultimaAcao.criadoEm)}` : "Nenhuma mudança pela API ainda."}</p>
        </section>
      </div>

      <div className={`mt-10 grid gap-6 ${PROSP ? "xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" : ""}`}>
        {PROSP && (
        <section className="caixa hachura p-6 sm:p-7">
          <div className="mb-6 flex items-baseline justify-between gap-4">
            <h2 className="text-[19px]">Prospecção da semana</h2>
            <span className="text-[13px] text-tinta-3">últimos 7 dias</span>
          </div>
          <ol className="flex flex-col gap-4">
            {funil.map((f, i) => {
              const dif = f.valor - f.antes;
              const taxa = i > 0 && funil[i - 1].valor ? Math.round((f.valor / funil[i - 1].valor) * 100) : null;
              return (
                <li key={f.nome} className="grid grid-cols-[110px_minmax(0,1fr)_64px] items-center gap-4 sm:grid-cols-[130px_minmax(0,1fr)_88px]">
                  <span className="text-[14px] font-medium text-tinta-2">{f.nome}</span>
                  <span className="relative h-9 overflow-hidden rounded-[10px] bg-rebaixo">
                    <span className="absolute inset-y-0 left-0 rounded-[10px] bg-acao transition-[width] duration-700" style={{ width: `${Math.max(f.valor ? 6 : 0, (f.valor / topo) * 100)}%`, opacity: 1 - i * 0.13 }} />
                    <span className="num absolute inset-y-0 left-3 flex items-center text-[15px] font-medium" style={{ color: f.valor / topo > 0.18 ? "var(--acao-texto)" : "var(--tinta)" }}>
                      {f.valor}
                    </span>
                  </span>
                  <span className="text-right text-[12px] leading-tight">
                    {taxa !== null && <span className="num block text-tinta-2">{taxa}%</span>}
                    <span className={dif > 0 ? "text-ok" : dif < 0 ? "text-erro" : "text-tinta-3"}>{dif === 0 ? "=" : `${dif > 0 ? "+" : "−"}${Math.abs(dif)}`}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="mt-7 grid grid-cols-2 gap-4 border-t border-linha pt-5">
            <div>
              <p className="rotulo">Faturado na semana</p>
              <p className="num mt-1 text-[24px] font-medium">{brl(a.receita)}</p>
            </div>
            <div>
              <p className="rotulo">Cobranças em aberto</p>
              <p className="num mt-1 text-[24px] font-medium">{brl(pendentes._sum.valor ?? 0)}</p>
              <p className="text-[12px] text-tinta-3">{pendentes._count._all} {pendentes._count._all === 1 ? "link" : "links"}</p>
            </div>
          </div>
        </section>
        )}
        {proximas.length || contasProximas.length ? (
          <section>
            <h2 className="mb-4 text-[19px]">Vence nos próximos 7 dias</h2>
            <ul className="caixa escalonado divide-y divide-linha">
              {[
                ...proximas.map((f) => ({ id: f.id, tipo: "receber" as const, nome: f.cliente.nome, descricao: f.descricao, vencimento: f.vencimento, valor: f.valor, href: `/clientes/${f.cliente.id}` })),
                ...contasProximas.map((d) => ({ id: d.id, tipo: "pagar" as const, nome: d.descricao, descricao: d.freela?.nome ?? d.fornecedor ?? "Conta a pagar", vencimento: d.vencimento, valor: d.valor, href: "/financeiro/pagar" })),
              ]
                .sort((x, y) => x.vencimento.getTime() - y.vencimento.getTime())
                .map((x) => (
                  <li key={x.id}>
                    <Link href={x.href} className="flex items-center gap-4 px-5 py-3.5 hover:bg-rebaixo/50">
                      {x.tipo === "receber" ? (
                        <Avatar nome={x.nome} tamanho={36} />
                      ) : (
                        <span className="icone-chip h-9 w-9">
                          <Icone nome="cartao" className="h-4 w-4" />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-3">
                          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{x.nome}</span>
                          <span className={`num shrink-0 text-[15px] font-medium ${x.tipo === "receber" ? "text-ok" : ""}`}>
                            {x.tipo === "pagar" ? "−" : "+"}
                            {brl(x.valor)}
                          </span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-2 text-[12px] text-tinta-3">
                          <span className="min-w-0 flex-1 truncate">
                            {x.descricao} · {diaMes(x.vencimento)}
                          </span>
                          <span className={`selo ${x.tipo === "receber" ? "selo-ok" : ""}`}>{x.tipo === "receber" ? "A receber" : "A pagar"}</span>
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ) : (
          <section>
            <h2 className="mb-4 text-[19px]">Vence nos próximos 7 dias</h2>
            <p className="caixa p-5 text-[14px] text-tinta-3">Nada a receber nem a pagar nos próximos 7 dias.</p>
          </section>
        )}
      </div>

      {PROSP && (
      <section className="mt-10">
        <h2 className="mb-4 text-[19px]">Acontecendo na prospecção</h2>
        {feed.length ? (
          <ol className="caixa escalonado divide-y divide-linha">
            {feed.map((e) => (
              <li key={e.id}>
                <Link href={`/negocios/${e.negocio.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-rebaixo/50">
                  <Avatar nome={e.negocio.nome} tamanho={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px]">
                      <b className="font-semibold">{e.negocio.nome}</b> <span className="text-tinta-2">· {e.texto}</span>
                    </span>
                    <span className="text-[12px] text-tinta-3">{e.agenteNome ?? AGENTES[e.agente] ?? e.agente}</span>
                  </span>
                  <span className="shrink-0 text-[12px] text-tinta-3">{quando(e.criadoEm)}</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <Vazio icone="atividade" titulo="Nada aconteceu ainda" texto="Tudo que você ou um agente fizer aparece aqui, em tempo real." acao={<Link href="/rastro" className="btn btn-acao">Abrir o Rastro</Link>} />
        )}
      </section>
      )}
    </>
  );
}
