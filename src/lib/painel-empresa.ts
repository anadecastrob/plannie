import "server-only";

import { type carregarCentral, frenteDe, areaDe } from "@/lib/central";
import type { Area } from "@/lib/central-tipos";
import { competenciaDe, hoje, isoDia } from "@/lib/datas";
import { db } from "@/lib/db";
import { caixaDaArea, chaveNome, projetosDaArea, temCaixa } from "@/lib/empresas";
import { carregarMetas } from "@/lib/metas";
import { lerPausados } from "@/lib/pausados";
import { TONS } from "@/lib/planner-tipos";
import { foraDaTela } from "@/lib/recursos";

/**
 * Painel de uma área (a primeira aba). Só junta o que o banco já tem: demandas,
 * projetos, metas e o caixa. Caixa, clientes e a receber só saem com `dona`.
 */

type Central = Awaited<ReturnType<typeof carregarCentral>>;
const DIA = 86_400_000;

export async function painelDaArea(area: Area, frente: string | null, c: Central, dona: boolean) {
  const hojeMs = hoje().getTime();
  const abertas = c.abertas.filter((d) => d.areaFinal === area && (!frente || d.frenteFinal === frente));
  const espera = new Set(c.precisa.map((d) => d.id));
  const [pausados, historia, metas, projetosArea] = await Promise.all([
    lerPausados(),
    // todas as da área que não foram canceladas, para "x de y feitas" e as feitas da semana
    db.demanda.findMany({ where: { status: { not: "CANCELADA" } }, select: { id: true, titulo: true, descricao: true, status: true, concluidaEm: true, area: true, frente: true, clienteId: true, projetoId: true, motivoDona: true, oQueFazer: true, link: true }, orderBy: { criadoEm: "desc" }, take: 5000 }),
    carregarMetas(),
    projetosDaArea(area),
  ]);
  const doPainel = historia.filter((d) => areaDe(d) === area && !foraDaTela(d, pausados));
  const daVista = doPainel.filter((d) => !frente || frenteDe(d) === frente);
  const agora = Date.now();
  const feitasEm = (de: number, ate: number) => daVista.filter((d) => d.status === "FEITA" && d.concluidaEm && d.concluidaEm.getTime() > agora - de * DIA && d.concluidaEm.getTime() <= agora - ate * DIA).length;

  const conta = (ds: { status: string }[]) => ({ feitas: ds.filter((d) => d.status === "FEITA").length, total: ds.length });
  const projetos = projetosArea
    .filter((p) => !frente || p.nome === frente)
    .map((p) => ({ chave: p.id ?? p.nome, nome: p.nome, texto: p.descricao, selo: null as string | null, href: null as string | null, ...conta(doPainel.filter((d) => frenteDe(d) && chaveNome(frenteDe(d)!) === chaveNome(p.nome))) }));

  // caixa: só a dona, com os lançamentos da área.
  const comp = competenciaDe();
  let caixa: { hist: { comp: string; entrou: number; saiu: number }[]; entrou: number; saiu: number } | null = null;
  let freela: Awaited<ReturnType<typeof dadosFreela>> | null = null;
  if (dona && temCaixa(area)) {
    const r = await caixaDaArea(area, comp, frente);
    caixa = { hist: r.historico, entrou: r.entrou, saiu: r.saiu };
  }
  // clientes e a receber (páginas Clientes e Financeiro): no painel geral de cada empresa, só para a dona
  if (dona && !frente) freela = await dadosFreela();

  // próximos 7 dias (hoje e mais 6)
  const base = isoDia();
  const semana = Array.from({ length: 7 }, (_, i) => {
    const ms = Date.parse(`${base}T12:00:00Z`) + i * DIA;
    const iso = new Date(ms).toISOString().slice(0, 10);
    const nome = new Date(ms).toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");
    return { iso, nome, rotulo: i ? `${nome} ${iso.slice(8, 10)}` : "hoje", itens: abertas.filter((d) => d.prazo && isoDia(d.prazo) === iso).map((d) => ({ id: d.id, titulo: d.titulo })) };
  });

  const prazoDe = (d: (typeof abertas)[number]) => d.prazo?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return {
    comp,
    paraHoje: abertas.filter((d) => d.prazo && d.prazo.getTime() === hojeMs),
    atrasadas: abertas.filter((d) => d.prazo && d.prazo.getTime() < hojeMs),
    esperando: abertas.filter((d) => espera.has(d.id)),
    fazer: [...abertas].sort((a, b) => Number(espera.has(b.id)) - Number(espera.has(a.id)) || prazoDe(a) - prazoDe(b)).slice(0, 5).map((d) => ({ id: d.id, titulo: d.titulo, prazo: d.prazo, motivo: espera.has(d.id) ? d.motivo : null, quem: d.responsavel })),
    abertas: abertas.length,
    feitasSemana: feitasEm(7, 0),
    feitasAntes: feitasEm(14, 7),
    metas: metas.filter((m) => m.area === area),
    projetos: projetos.map((p, i) => ({ ...p, tom: TONS[i % TONS.length] })),
    semana,
    caixa,
    freela,
  };
}

/** Clientes e o que falta receber. Só entra no Painel da dona. */
async function dadosFreela() {
  const [clientes, faturas, total] = await Promise.all([
    db.cliente.findMany({
      where: { status: { in: ["ATIVO", "PAUSADO"] } },
      orderBy: [{ status: "asc" }, { atualizadoEm: "desc" }],
      take: 6,
      select: { id: true, nome: true, empresa: true, status: true, mensalidades: { where: { status: "ATIVA" }, select: { valor: true } }, projetos: { where: { status: { in: ["ORCAMENTO", "EM_ANDAMENTO"] } }, take: 2, select: { nome: true } } },
    }),
    db.fatura.findMany({ where: { status: "PENDENTE" }, orderBy: { vencimento: "asc" }, take: 5, select: { id: true, descricao: true, valor: true, vencimento: true, cliente: { select: { nome: true } } } }),
    db.fatura.aggregate({ where: { status: "PENDENTE" }, _sum: { valor: true }, _count: { _all: true } }),
  ]);
  return { clientes: clientes.map((c) => ({ id: c.id, nome: c.empresa || c.nome, pausado: c.status === "PAUSADO", porMes: c.mensalidades.reduce((s, m) => s + m.valor, 0), projeto: c.projetos.map((p) => p.nome).join(", ") || null })), faturas, total: { valor: total._sum.valor ?? 0, quantas: total._count._all } };
}
