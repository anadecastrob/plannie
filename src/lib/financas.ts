import "server-only";

import { configStudio } from "@/lib/config";
import { competenciaDe, hoje, limitesMes, mesAno, somarMeses, vencimentoNoMes } from "@/lib/datas";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { CATEGORIAS_DESPESA } from "@/lib/rotulos";
import { gerarFaturasDoMes } from "@/lib/studio";

/** Janela do mês para datas de pagamento (pagaEm guarda hora; vencimento guarda meio-dia UTC). */
function janela(comp: string) {
  const { inicio, fim } = limitesMes(comp);
  return { inicio, fim, de: new Date(inicio.getTime() - 12 * 3600_000), ate: new Date(fim.getTime() + 12 * 3600_000) };
}

const soma = (a: { _sum: { valor: number | null }; _count: { _all: number } }) => ({ valor: a._sum.valor ?? 0, quantas: a._count._all });

// ------------------------------------------------------------ geração

let ultima = { comp: "", em: 0 };

/**
 * Cria as contas do mês a partir das contas fixas (anual só no mês dela),
 * marca como pagas as automáticas que já venceram e recalcula o imposto
 * estimado do mês passado. Nunca duplica. Roda de hora em hora e ao abrir
 * o financeiro.
 */
export async function gerarContasDoMes(comp = competenciaDe(), forcar = false): Promise<number> {
  if (!forcar && ultima.comp === comp && Date.now() - ultima.em < 60_000) return 0;
  ultima = { comp, em: Date.now() };
  const { inicio, fim } = limitesMes(comp);
  const mes = Number(comp.slice(5, 7));
  const fixas = await db.despesaFixa.findMany({
    where: { status: "ATIVA", inicio: { lte: fim }, OR: [{ fim: null }, { fim: { gte: inicio } }], despesas: { none: { competencia: comp } } },
  });
  let criadas = 0;
  for (const f of fixas) {
    if (competenciaDe(f.inicio) > comp) continue;
    if (f.frequencia === "ANUAL" && f.mesVencimento !== mes) continue;
    try {
      await db.despesa.create({
        data: {
          descricao: f.descricao,
          categoria: f.categoria,
          fornecedor: f.fornecedor,
          valor: f.valor,
          vencimento: vencimentoNoMes(comp, f.diaVencimento),
          competencia: comp,
          automatica: f.automatica,
          forma: f.forma,
          despesaFixaId: f.id,
          freelaId: f.freelaId,
          projetoId: f.projetoId,
        },
      });
      criadas++;
    } catch {
      /* outra chamada criou ao mesmo tempo: o índice único segurou */
    }
  }
  // Automáticas que já venceram: caíram no cartão/débito.
  const vencidas = await db.despesa.findMany({ where: { status: "PENDENTE", automatica: true, vencimento: { lte: hoje() } }, select: { id: true, vencimento: true, forma: true } });
  for (const d of vencidas) await db.despesa.update({ where: { id: d.id }, data: { status: "PAGA", pagaEm: d.vencimento, forma: d.forma ?? "cartao" } });
  await impostoDoMes(somarMeses(competenciaDe(), -1));
  return criadas;
}

/**
 * Imposto estimado do faturamento de um mês: percentual sobre o que entrou,
 * vencendo no mês seguinte. Fica pendente e se ajusta sozinho enquanto ninguém
 * mexer no valor (quando chegar a guia de verdade, edite o valor).
 */
export async function impostoDoMes(comp: string) {
  const cfg = await configStudio();
  const ja = await db.despesa.findUnique({ where: { impostoDe: comp } });
  if (!cfg.impostoPercentual) return ja;
  if (ja && (ja.status !== "PENDENTE" || ja.ajustada)) return ja;
  const base = await recebidoNoMes(comp);
  const valor = Math.round((base * cfg.impostoPercentual) / 100);
  const dados = {
    descricao: `${cfg.impostoNome || "Imposto"} de ${mesAno(comp).toLowerCase()}`,
    valor,
    vencimento: vencimentoNoMes(somarMeses(comp, 1), cfg.impostoDia || 20),
    observacoes: `Estimado: ${String(cfg.impostoPercentual).replace(".", ",")}% sobre ${brl(base)} recebidos. Confira com a guia da contabilidade.`,
  };
  if (ja) return ja.valor === valor && ja.vencimento.getTime() === dados.vencimento.getTime() ? ja : db.despesa.update({ where: { id: ja.id }, data: dados });
  if (!valor) return null;
  return db.despesa.create({ data: { ...dados, categoria: "IMPOSTO", impostoDe: comp } }).catch(() => null);
}

async function recebidoNoMes(comp: string) {
  const { de, ate } = janela(comp);
  const r = await db.fatura.aggregate({ where: { status: "PAGA", pagaEm: { gte: de, lt: ate } }, _sum: { valor: true } });
  return r._sum.valor ?? 0;
}

/** Faturas e contas do mês em dia (as duas gerações). */
export async function prepararMes(comp = competenciaDe()) {
  await Promise.all([gerarFaturasDoMes(comp), gerarContasDoMes(comp)]);
}

// ------------------------------------------------------------ resumo

/** Saídas do mês: pago (pela data do pagamento), a pagar (vence no mês) e atrasado (total). */
export async function resumoSaidas(comp = competenciaDe()) {
  const { inicio, fim, de, ate } = janela(comp);
  const [pago, aPagar, atrasado] = await Promise.all([
    db.despesa.aggregate({ where: { status: "PAGA", pagaEm: { gte: de, lt: ate } }, _sum: { valor: true }, _count: { _all: true } }),
    db.despesa.aggregate({ where: { status: "PENDENTE", vencimento: { gte: inicio, lte: fim } }, _sum: { valor: true }, _count: { _all: true } }),
    db.despesa.aggregate({ where: { status: "PENDENTE", vencimento: { lt: hoje() } }, _sum: { valor: true }, _count: { _all: true } }),
  ]);
  return { pago: soma(pago), aPagar: soma(aPagar), atrasado: soma(atrasado) };
}

/** Quanto guardar de imposto sobre o que entrou neste mês (só estimativa). */
export async function impostoAGuardar(comp = competenciaDe()) {
  const cfg = await configStudio();
  if (!cfg.impostoPercentual) return null;
  const base = await recebidoNoMes(comp);
  return { nome: cfg.impostoNome || "Imposto", percentual: cfg.impostoPercentual, base, valor: Math.round((base * cfg.impostoPercentual) / 100) };
}

/** Entrou e saiu (pela data do pagamento) nos últimos meses. */
export async function historicoCaixa(meses = 6, ate = competenciaDe()) {
  const lista: { comp: string; entrou: number; saiu: number }[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    const comp = somarMeses(ate, -i);
    const { de, ate: fimJ } = janela(comp);
    const [e, s] = await Promise.all([
      db.fatura.aggregate({ where: { status: "PAGA", pagaEm: { gte: de, lt: fimJ } }, _sum: { valor: true } }),
      db.despesa.aggregate({ where: { status: "PAGA", pagaEm: { gte: de, lt: fimJ } }, _sum: { valor: true } }),
    ]);
    lista.push({ comp, entrou: e._sum.valor ?? 0, saiu: s._sum.valor ?? 0 });
  }
  return lista;
}

/** Para onde vai o dinheiro no mês: contas do mês (pagas ou não) por categoria. */
/**
 * Despesas do mês por categoria. Com `soPagas`, só o que já foi pago no mês (pela data do
 * pagamento), para bater com o "Saiu" do Dinheiro; sem, tudo que vence no mês (tela do Financeiro).
 */
export async function porCategoria(comp = competenciaDe(), o: { soPagas?: boolean } = {}) {
  const { inicio, fim, de, ate } = janela(comp);
  const where = o.soPagas ? { status: "PAGA" as const, pagaEm: { gte: de, lt: ate } } : { status: { not: "CANCELADA" as const }, vencimento: { gte: inicio, lte: fim } };
  const g = await db.despesa.groupBy({ by: ["categoria"], where, _sum: { valor: true }, _count: { _all: true } });
  return CATEGORIAS_DESPESA.map((c) => {
    const x = g.find((y) => y.categoria === c.id);
    return { ...c, valor: x?._sum.valor ?? 0, quantas: x?._count._all ?? 0 };
  })
    .filter((c) => c.valor > 0)
    .sort((a, b) => b.valor - a.valor);
}

/**
 * Margem por projeto (desde o começo): recebido do cliente menos o que saiu
 * para o projeto (freelas, licenças, domínio...). Pendentes entram à parte.
 */
export async function margemProjetos(ids?: string[]) {
  const onde = ids ? { projetoId: { in: ids } } : { projetoId: { not: null } };
  const [rec, aRec, custo, aPagar] = await Promise.all([
    db.fatura.groupBy({ by: ["projetoId"], where: { ...onde, status: "PAGA" }, _sum: { valor: true } }),
    db.fatura.groupBy({ by: ["projetoId"], where: { ...onde, status: "PENDENTE" }, _sum: { valor: true } }),
    db.despesa.groupBy({ by: ["projetoId"], where: { ...onde, status: "PAGA" }, _sum: { valor: true } }),
    db.despesa.groupBy({ by: ["projetoId"], where: { ...onde, status: "PENDENTE" }, _sum: { valor: true } }),
  ]);
  const todos = new Set([...rec, ...aRec, ...custo, ...aPagar].map((x) => x.projetoId).filter((x): x is string => !!x));
  const v = (l: { projetoId: string | null; _sum: { valor: number | null } }[], id: string) => l.find((x) => x.projetoId === id)?._sum.valor ?? 0;
  return [...todos].map((id) => {
    const recebido = v(rec, id);
    const custos = v(custo, id);
    return { projetoId: id, recebido, aReceber: v(aRec, id), custos, aPagar: v(aPagar, id), margem: recebido - custos, pct: recebido ? Math.round(((recebido - custos) / recebido) * 100) : null };
  });
}

/** Opções dos seletores (freelas ativos e projetos abertos). */
export async function opcoesContas() {
  const [freelas, projetos] = await Promise.all([
    db.freela.findMany({ where: { ativo: true }, orderBy: { nome: "asc" }, select: { id: true, nome: true, funcao: true } }),
    db.projeto.findMany({ where: { status: { not: "ENCERRADO" } }, orderBy: [{ cliente: { nome: "asc" } }, { nome: "asc" }], select: { id: true, nome: true, cliente: { select: { nome: true } } } }),
  ]);
  return {
    freelas: freelas.map((f) => ({ id: f.id, nome: f.funcao ? `${f.nome} (${f.funcao})` : f.nome })),
    projetos: projetos.map((p) => ({ id: p.id, nome: `${p.nome} · ${p.cliente.nome}` })),
  };
}

/** Atrasados dos dois lados (para os números nas abas e no menu). */
export async function atrasados() {
  const [receber, pagar] = await Promise.all([db.fatura.count({ where: { status: "PENDENTE", vencimento: { lt: hoje() } } }), db.despesa.count({ where: { status: "PENDENTE", vencimento: { lt: hoje() } } })]);
  return { receber, pagar };
}

export const INCLUI_DESPESA = { freela: { select: { id: true, nome: true, pix: true } }, projeto: { select: { id: true, nome: true } } } as const;
