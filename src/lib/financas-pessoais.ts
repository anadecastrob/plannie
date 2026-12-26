import "server-only";

import { historicoPessoal, resumoPessoal } from "@/lib/central";
import { competenciaDe, isoDia } from "@/lib/datas";
import { db } from "@/lib/db";
import { agoraSP } from "@/lib/planner-tipos";

/**
 * Finanças pessoais: orçamento e cofrinhos (só a dona, fora da API). Os
 * lançamentos continuam os mesmos, com a mesma rota da API.
 * O saldo do cofrinho é a soma dos movimentos: nunca é gravado à mão.
 * Guardar não é gasto: não entra em "Saiu" nem no orçamento.
 */

const diasDoMes = (comp: string) => new Date(Date.UTC(Number(comp.slice(0, 4)), Number(comp.slice(5, 7)), 0)).getUTCDate();

/** (orçamento − já saiu − contas pendentes do mês) ÷ dias que faltam, contando hoje. */
export function contaPorDia(o: { orcamento: number; saiu: number; aPagar: number; hoje: string }) {
  const comp = o.hoje.slice(0, 7);
  const dias = diasDoMes(comp) - Number(o.hoje.slice(8, 10)) + 1;
  const sobra = o.orcamento - o.saiu - o.aPagar;
  return { dias, sobra, porDia: sobra > 0 ? Math.floor(sobra / dias) : 0, acima: sobra < 0 ? -sobra : 0 };
}

export async function podeGastar() {
  const hoje = agoraSP().iso;
  const [r, orc] = await Promise.all([resumoPessoal(hoje.slice(0, 7)), db.orcamentoPessoal.aggregate({ _sum: { valor: true } })]);
  const orcamento = orc._sum.valor ?? 0;
  return { temOrcamento: orcamento > 0, orcamento, saiu: r.saiu, aPagar: r.aPagar, ...contaPorDia({ orcamento, saiu: r.saiu, aPagar: r.aPagar, hoje }) };
}

export type CofrinhoTela = { id: string; nome: string; tom: string; alvo: number; prazo: string | null; valor: number; porMes: number | null; arquivado: boolean };

export async function lerCofrinhos(): Promise<CofrinhoTela[]> {
  const atual = competenciaDe();
  const [l, somas] = await Promise.all([db.cofrinho.findMany({ orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }] }), db.movimentoCofrinho.groupBy({ by: ["cofrinhoId"], _sum: { valor: true } })]);
  return l.map((c) => {
    const valor = somas.find((s) => s.cofrinhoId === c.id)?._sum.valor ?? 0;
    // meses até o prazo, contando este
    const meses = c.prazo ? (Number(c.prazo.slice(0, 4)) - Number(atual.slice(0, 4))) * 12 + Number(c.prazo.slice(5, 7)) - Number(atual.slice(5, 7)) + 1 : null;
    const falta = Math.max(0, c.alvo - valor);
    return { id: c.id, nome: c.nome, tom: c.tom, alvo: c.alvo, prazo: c.prazo, valor, porMes: meses && meses > 0 && falta ? Math.ceil(falta / meses) : null, arquivado: !!c.arquivadoEm };
  });
}

/** Tudo da página de um mês. */
export async function financasDoMes(comp: string) {
  const hoje = isoDia();
  const atual = hoje.slice(0, 7);
  const ate = comp > atual ? atual : comp;
  const [r, hist, orcamentos, cofrinhos, guardado] = await Promise.all([
    resumoPessoal(comp),
    historicoPessoal(6, ate),
    db.orcamentoPessoal.findMany(),
    lerCofrinhos(),
    db.movimentoCofrinho.aggregate({ where: { dia: { gte: `${comp}-01`, lte: `${comp}-31` } }, _sum: { valor: true } }),
  ]);
  const dias = diasDoMes(comp);
  const gasto = Array.from({ length: dias }, () => 0);
  for (const l of r.lancamentos) if (l.tipo === "SAIDA" && l.pagoEm) gasto[Number(isoDia(l.vencimento).slice(8, 10)) - 1] += l.valor;
  const orcamento = orcamentos.reduce((s, o) => s + o.valor, 0);
  const pagoPor = new Map(r.porCategoriaPago.map((c) => [c.categoria, c.valor]));
  const categorias = [
    ...orcamentos.map((o) => ({ nome: o.categoria, limite: o.valor, gasto: pagoPor.get(o.categoria) ?? 0 })).sort((a, b) => b.limite - a.limite),
    ...r.porCategoriaPago.filter((c) => !orcamentos.some((o) => o.categoria === c.categoria)).map((c) => ({ nome: c.categoria, limite: 0, gasto: c.valor })),
  ];
  // até que dia do mês já passou (conta hoje); mês futuro ainda não tem dia nenhum
  const passados = comp < atual ? dias : comp > atual ? 0 : Number(hoje.slice(8, 10));
  return {
    comp, atual, hoje, r, hist, orcamento, categorias, cofrinhos,
    orcamentos: Object.fromEntries(orcamentos.map((o) => [o.categoria, o.valor])) as Record<string, number>,
    guardado: guardado._sum.valor ?? 0,
    gasto, passados,
    semGastar: gasto.slice(0, passados).filter((v) => !v).length,
    dia: comp === atual ? { temOrcamento: orcamento > 0, ...contaPorDia({ orcamento, saiu: r.saiu, aPagar: r.aPagar, hoje }) } : null,
  };
}
