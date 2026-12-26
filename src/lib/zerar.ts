import "server-only";

import Database from "better-sqlite3";

import { mesmaPessoa } from "@/lib/central";
import { db } from "@/lib/db";
import { responsavelPadrao } from "@/lib/demandas";
import { pausaDaDemanda } from "@/lib/recursos";

/**
 * "Recomeçar do zero": apaga um grupo de dados para
 * ela reorganizar tudo. Só a dona usa (acoes/zerar.ts), sempre depois de uma
 * cópia do banco inteiro, conferida; sem cópia, nada é apagado. Clientes,
 * projetos, contratos, mensalidades, links de pagamento, metas, hábitos,
 * livros, notas e conteúdo não entram em nenhum grupo.
 *
 * as tarefas viraram 3 caixas (suas, dos agentes e dos
 * projetos pausados) para a dona escolher cada uma.
 */
export const GRUPOS_ZERAR = [
  {
    id: "tarefas",
    nome: "Suas tarefas",
    texto: "As tarefas que você criou e as que se repetem (recorrentes), com o histórico delas. Saem do Hoje, do Calendário e das telas das empresas.",
    unidade: ["tarefa", "tarefas"],
  },
  {
    id: "pedidos",
    nome: "Pedidos e tarefas dos agentes",
    texto: "Tudo o que os agentes criaram: os pedidos para você (a lista Precisa de mim) e as tarefas deles na Equipe.",
    unidade: ["tarefa", "tarefas"],
  },
  {
    id: "pausadas",
    nome: "Tarefas dos projetos pausados",
    texto: "Tarefas de projetos pausados, que não aparecem nas telas.",
    unidade: ["tarefa", "tarefas"],
  },
  {
    id: "pessoal",
    nome: "Finanças pessoais",
    texto: "Lançamentos e contas pessoais e o orçamento do mês. Os cofrinhos ficam.",
    unidade: ["registro", "registros"],
  },
  {
    id: "cofrinhos",
    nome: "Cofrinhos",
    texto: "Os cofrinhos e o que entrou e saiu deles.",
    unidade: ["registro", "registros"],
  },
  {
    id: "empresas",
    nome: "Fluxo de caixa das empresas",
    texto: "Entradas e saídas lançadas no fluxo de caixa de cada empresa.",
    unidade: ["registro", "registros"],
  },
  {
    id: "freela",
    nome: "Financeiro (clientes)",
    texto:
      "Faturas, despesas e despesas fixas. Clientes, contratos, mensalidades e links de pagamento ficam. Atenção: a fatura do mês volta sozinha logo depois, porque as mensalidades ativas continuam.",
    unidade: ["registro", "registros"],
  },
] as const;

export type GrupoZerar = (typeof GRUPOS_ZERAR)[number]["id"];
export const ehGrupoZerar = (x: unknown): x is GrupoZerar => GRUPOS_ZERAR.some((g) => g.id === x);

type DemandaTipo = { id: string; titulo: string; frente: string | null; descricao: string | null; criadaPor: string | null };

/** De qual caixa é a tarefa: pausada vem antes; depois, quem criou. */
function tipoDaTarefa(d: DemandaTipo, titular: string): "tarefas" | "pedidos" | "pausadas" {
  if (pausaDaDemanda(d)) return "pausadas";
  if (!d.criadaPor || mesmaPessoa(d.criadaPor, titular)) return "tarefas";
  return "pedidos";
}

const CAMPOS_TIPO = { id: true, titulo: true, frente: true, descricao: true, criadaPor: true } as const;

/** Quantos registros cada grupo apagaria agora. */
export async function contarZerar(): Promise<Record<GrupoZerar, number>> {
  const [titular, dems, rec, pes, orc, cof, mov, area, fat, desp, fixa] = await Promise.all([
    responsavelPadrao(),
    db.demanda.findMany({ select: CAMPOS_TIPO }),
    db.demandaRecorrente.count(),
    db.lancamentoPessoal.count(),
    db.orcamentoPessoal.count(),
    db.cofrinho.count(),
    db.movimentoCofrinho.count(),
    db.lancamentoArea.count(),
    db.fatura.count(),
    db.despesa.count(),
    db.despesaFixa.count(),
  ]);
  const n = { tarefas: rec, pedidos: 0, pausadas: 0 };
  for (const d of dems) n[tipoDaTarefa(d, titular)]++;
  return { ...n, pessoal: pes + orc, cofrinhos: cof + mov, empresas: area, freela: fat + desp + fixa };
}

/** O que cada grupo apaga: tabela → chaves. */
type Alvo = Record<string, string[]>;

/** Coluna-chave de cada tabela (quase todas usam id). */
const CHAVE: Record<string, string> = { OrcamentoPessoal: "categoria" };

/** Abre a cópia só para leitura e confere: íntegra, e com todos os registros que vão sair. */
function conferirCopia(arquivo: string, alvo: Alvo) {
  const c = new Database(arquivo, { readonly: true, fileMustExist: true });
  try {
    const ok = c.pragma("integrity_check", { simple: true });
    if (ok !== "ok") throw new Error(`cópia com problema: ${String(ok)}`);
    for (const [tabela, ids] of Object.entries(alvo)) {
      for (let i = 0; i < ids.length; i += 500) {
        const parte = ids.slice(i, i + 500);
        const tem = c.prepare(`SELECT count(*) AS n FROM "${tabela}" WHERE "${CHAVE[tabela] ?? "id"}" IN (${parte.map(() => "?").join(",")})`).get(...parte) as { n: number };
        if (tem.n !== parte.length) throw new Error(`a cópia não tem ${parte.length - tem.n} registro(s) de ${tabela}`);
      }
    }
  } finally {
    c.close();
  }
}

/**
 * Apaga os grupos escolhidos numa transação só (tudo ou nada). Antes de apagar,
 * confere que a cópia está íntegra e tem cada registro que vai sair; se não
 * tiver, nada é apagado. Devolve quanto saiu de cada tabela.
 */
export async function apagarGrupos(grupos: GrupoZerar[], arquivoCopia: string | null) {
  const quer = new Set(grupos);
  const titular = await responsavelPadrao();
  const feito: Record<string, number> = {};
  await db.$transaction(
    async (tx) => {
      const alvo: Alvo = {};
      const juntar = (tabela: string, ids: string[]) => {
        if (ids.length) alvo[tabela] = [...(alvo[tabela] ?? []), ...ids];
      };
      const ids = (l: { id: string }[]) => l.map((x) => x.id);

      const tiposTarefa = (["tarefas", "pedidos", "pausadas"] as const).filter((g) => quer.has(g));
      let demandas: string[] = [];
      if (tiposTarefa.length) {
        const todas = await tx.demanda.findMany({ select: CAMPOS_TIPO });
        demandas = todas.filter((d) => tiposTarefa.includes(tipoDaTarefa(d, titular))).map((d) => d.id);
        juntar("Demanda", demandas);
        if (demandas.length) juntar("DemandaEvento", ids(await tx.demandaEvento.findMany({ where: { demandaId: { in: demandas } }, select: { id: true } })));
      }
      const recorrentes = quer.has("tarefas") ? ids(await tx.demandaRecorrente.findMany({ select: { id: true } })) : [];
      juntar("DemandaRecorrente", recorrentes);
      const pegar = async (g: GrupoZerar, tabela: string, busca: () => Promise<{ id: string }[]>) => {
        if (!quer.has(g)) return [];
        const l = ids(await busca());
        juntar(tabela, l);
        return l;
      };
      const pessoais = await pegar("pessoal", "LancamentoPessoal", () => tx.lancamentoPessoal.findMany({ select: { id: true } }));
      const orcamentos = await pegar("pessoal", "OrcamentoPessoal", async () =>
        (await tx.orcamentoPessoal.findMany({ select: { categoria: true } })).map((o) => ({ id: o.categoria })),
      );
      const movimentos = await pegar("cofrinhos", "MovimentoCofrinho", () => tx.movimentoCofrinho.findMany({ select: { id: true } }));
      const cofrinhos = await pegar("cofrinhos", "Cofrinho", () => tx.cofrinho.findMany({ select: { id: true } }));
      const caixa = await pegar("empresas", "LancamentoArea", () => tx.lancamentoArea.findMany({ select: { id: true } }));
      const faturas = await pegar("freela", "Fatura", () => tx.fatura.findMany({ select: { id: true } }));
      const despesas = await pegar("freela", "Despesa", () => tx.despesa.findMany({ select: { id: true } }));
      const fixas = await pegar("freela", "DespesaFixa", () => tx.despesaFixa.findMany({ select: { id: true } }));

      // a rede de proteção: tudo o que vai sair tem que estar na cópia
      if (arquivoCopia) conferirCopia(arquivoCopia, alvo);

      if (demandas.length) {
        // o histórico (DemandaEvento) sai junto em cascata; blocos do dia e entradas só perdem o vínculo
        feito.tarefas = (await tx.demanda.deleteMany({ where: { id: { in: demandas } } })).count;
        // etapas de meta e notas guardam o id da tarefa sem chave estrangeira: soltar o vínculo
        // (a próxima etapa de cada meta volta para o Hoje como tarefa nova)
        await tx.etapaMeta.updateMany({ where: { demandaId: { in: demandas } }, data: { demandaId: null } });
        await tx.nota.updateMany({ where: { demandaId: { in: demandas } }, data: { demandaId: null } });
      }
      if (recorrentes.length) feito.recorrentes = (await tx.demandaRecorrente.deleteMany({ where: { id: { in: recorrentes } } })).count;
      if (pessoais.length) feito.lancamentosPessoais = (await tx.lancamentoPessoal.deleteMany({ where: { id: { in: pessoais } } })).count;
      if (orcamentos.length) feito.orcamentos = (await tx.orcamentoPessoal.deleteMany({ where: { categoria: { in: orcamentos } } })).count;
      if (movimentos.length) feito.movimentosCofrinho = (await tx.movimentoCofrinho.deleteMany({ where: { id: { in: movimentos } } })).count;
      if (cofrinhos.length) feito.cofrinhos = (await tx.cofrinho.deleteMany({ where: { id: { in: cofrinhos } } })).count;
      if (caixa.length) feito.caixaEmpresas = (await tx.lancamentoArea.deleteMany({ where: { id: { in: caixa } } })).count;
      if (faturas.length) feito.faturas = (await tx.fatura.deleteMany({ where: { id: { in: faturas } } })).count;
      if (despesas.length) feito.despesas = (await tx.despesa.deleteMany({ where: { id: { in: despesas } } })).count;
      if (fixas.length) feito.despesasFixas = (await tx.despesaFixa.deleteMany({ where: { id: { in: fixas } } })).count;
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
  return feito;
}
