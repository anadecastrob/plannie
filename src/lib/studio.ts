import "server-only";

import { ativo, configStudio, type ConfigStudio } from "@/lib/config";
import { competenciaDe, dataCurta, hoje, limitesMes, mesAno, vencimentoNoMes } from "@/lib/datas";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { normalizarNumero } from "@/lib/telefone";

// ------------------------------------------------------------ faturas do mês

let ultimaGeracao = { comp: "", em: 0 };

/**
 * Cria a fatura do mês de cada mensalidade ativa de cliente ativo que já
 * começou e não terminou. Nunca duplica (único por mensalidade + mês).
 * Barato o bastante para rodar ao abrir o financeiro e de hora em hora.
 */
export async function gerarFaturasDoMes(comp = competenciaDe(), forcar = false): Promise<number> {
  if (!forcar && ultimaGeracao.comp === comp && Date.now() - ultimaGeracao.em < 60_000) return 0;
  ultimaGeracao = { comp, em: Date.now() };
  const { inicio, fim } = limitesMes(comp);
  const mensalidades = await db.mensalidade.findMany({
    where: {
      status: "ATIVA",
      cliente: { status: "ATIVO" },
      inicio: { lte: fim },
      OR: [{ fim: null }, { fim: { gte: inicio } }],
      faturas: { none: { competencia: comp } },
    },
  });
  let criadas = 0;
  for (const m of mensalidades) {
    // Mensalidade que começa no meio do mês: a primeira fatura é do mês do início.
    if (competenciaDe(m.inicio) > comp) continue;
    try {
      await db.fatura.create({
        data: {
          clienteId: m.clienteId,
          mensalidadeId: m.id,
          projetoId: m.projetoId,
          tipo: "MENSALIDADE",
          descricao: m.descricao,
          valor: m.valor,
          vencimento: vencimentoNoMes(comp, m.diaVencimento),
          competencia: comp,
        },
      });
      criadas++;
    } catch {
      /* outra chamada criou ao mesmo tempo: o índice único segurou */
    }
  }
  return criadas;
}

// ------------------------------------------------------------ links automáticos

const DIA_MS = 86_400_000;

/**
 * Com "Gerar o link sozinho" ligado em Dados do studio: cada fatura pendente que
 * vence em até 10 dias (ou já venceu) e não tem link no ar ganha um link do
 * checkout ligado. O link vale até 30 dias depois do vencimento. Roda de hora em hora.
 */
export async function linksDasFaturas(limite = 10): Promise<number> {
  const cfg = await configStudio();
  if (!cfg.linkAutomatico) return 0;
  const checkout = await ativo("checkout");
  if (!checkout || checkout.id === "pix_manual") return 0;
  const agora = new Date();
  const faturas = await db.fatura.findMany({
    where: {
      status: "PENDENTE",
      valor: { gte: 100 },
      vencimento: { lte: new Date(hoje().getTime() + 10 * DIA_MS) },
      OR: [{ cobrancaId: null }, { cobranca: { OR: [{ status: { in: ["CANCELADA", "EXPIRADA"] } }, { expiraEm: { lt: agora } }] } }],
    },
    orderBy: { vencimento: "asc" },
    include: { cliente: { select: { nome: true, email: true } } },
    take: limite,
  });
  if (!faturas.length) return 0;
  // Import tardio: o checkout também importa daqui (pagamento recebido).
  const { criarCobranca } = await import("@/lib/checkout");
  let criados = 0;
  let falhas = 0;
  for (const f of faturas) {
    try {
      const validadeDias = Math.max(15, Math.ceil((f.vencimento.getTime() - agora.getTime()) / DIA_MS) + 30);
      const c = await criarCobranca({ titulo: f.descricao, valor: f.valor, nomeCliente: f.cliente.nome, email: f.cliente.email, validadeDias });
      await db.fatura.update({ where: { id: f.id }, data: { cobrancaId: c.id } });
      criados++;
    } catch (e) {
      console.error("[studio] link automático", e);
      if (++falhas >= 3) break;
    }
  }
  return criados;
}

// ------------------------------------------------------------ resumo

/** Receita recorrente: soma das mensalidades ativas de clientes ativos. */
export async function mrr() {
  const r = await db.mensalidade.aggregate({ where: { status: "ATIVA", cliente: { status: "ATIVO" }, OR: [{ fim: null }, { fim: { gte: hoje() } }] }, _sum: { valor: true }, _count: { _all: true } });
  return { valor: r._sum.valor ?? 0, quantas: r._count._all };
}

export async function resumoDoMes(comp = competenciaDe()) {
  const { inicio, fim } = limitesMes(comp);
  const fimDoDia = new Date(fim.getTime() + 12 * 3600_000);
  const inicioDoDia = new Date(inicio.getTime() - 12 * 3600_000);
  const [recorrente, aReceber, recebido, atrasado] = await Promise.all([
    mrr(),
    db.fatura.aggregate({ where: { status: "PENDENTE", vencimento: { gte: inicio, lte: fim } }, _sum: { valor: true }, _count: { _all: true } }),
    db.fatura.aggregate({ where: { status: "PAGA", pagaEm: { gte: inicioDoDia, lt: fimDoDia } }, _sum: { valor: true }, _count: { _all: true } }),
    db.fatura.aggregate({ where: { status: "PENDENTE", vencimento: { lt: hoje() } }, _sum: { valor: true }, _count: { _all: true } }),
  ]);
  const n = (a: { _sum: { valor: number | null }; _count: { _all: number } }) => ({ valor: a._sum.valor ?? 0, quantas: a._count._all });
  return { mrr: recorrente, aReceber: n(aReceber), recebido: n(recebido), atrasado: n(atrasado) };
}

/** Recebido e previsto dos últimos meses (gráfico do financeiro). */
export async function historico(meses = 6, ate = competenciaDe()) {
  const lista: { comp: string; previsto: number; recebido: number }[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    const [a, m] = ate.split("-").map(Number);
    const d = new Date(Date.UTC(a, m - 1 - i, 1));
    const comp = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const { inicio, fim } = limitesMes(comp);
    const [prev, rec] = await Promise.all([
      db.fatura.aggregate({ where: { status: { not: "CANCELADA" }, vencimento: { gte: inicio, lte: fim } }, _sum: { valor: true } }),
      db.fatura.aggregate({ where: { status: "PAGA", pagaEm: { gte: new Date(inicio.getTime() - 12 * 3600_000), lt: new Date(fim.getTime() + 12 * 3600_000) } }, _sum: { valor: true } }),
    ]);
    lista.push({ comp, previsto: prev._sum.valor ?? 0, recebido: rec._sum.valor ?? 0 });
  }
  return lista;
}

// ------------------------------------------------------------ negócio → cliente

/**
 * Cliente a partir de um negócio da esteira (fechou ou pagou). Se já existe,
 * devolve o mesmo. Também cria o projeto do site, quando o negócio não tem um.
 */
export async function clienteDoNegocio(negocioId: string): Promise<{ id: string; novo: boolean } | null> {
  const ja = await db.cliente.findUnique({ where: { negocioId }, select: { id: true } });
  if (ja) return { id: ja.id, novo: false };
  const n = await db.negocio.findUnique({ where: { id: negocioId } });
  if (!n) return null;
  try {
    const c = await db.cliente.create({
      data: {
        nome: n.nome,
        empresa: n.nome,
        whatsapp: n.whatsapp,
        cidade: n.cidade,
        endereco: n.endereco,
        negocioId: n.id,
        observacoes: [n.categoria && `Categoria: ${n.categoria}`, n.instagram && `Instagram: ${n.instagram}`, n.observacoes].filter(Boolean).join("\n") || null,
        notas: { create: { texto: `Veio da esteira de prospecção${n.valorFechado ? `, fechado por ${brl(n.valorFechado)}` : ""}.` } },
        projetos: { create: { nome: `Site ${n.nome}`, tipo: "SITE", status: "EM_ANDAMENTO", url: null, valorImplantacao: n.valorFechado ?? 0, monitorar: false } },
      },
      select: { id: true },
    });
    return { id: c.id, novo: true };
  } catch {
    const outro = await db.cliente.findUnique({ where: { negocioId }, select: { id: true } });
    return outro ? { id: outro.id, novo: false } : null;
  }
}

/**
 * Link de pagamento pago no checkout: marca a fatura dele como paga, ou, se o
 * link era de um negócio, registra a implantação paga no cliente.
 */
export async function pagamentoRecebido(cobrancaId: string) {
  const c = await db.cobranca.findUnique({ where: { id: cobrancaId }, include: { fatura: true } });
  if (!c) return;
  if (c.fatura) {
    await db.fatura.updateMany({ where: { id: c.fatura.id, status: "PENDENTE" }, data: { status: "PAGA", pagaEm: c.pagaEm ?? new Date(), forma: "link" } });
    return;
  }
  if (!c.negocioId) return;
  const cliente = await clienteDoNegocio(c.negocioId);
  if (!cliente) return;
  const projeto = await db.projeto.findFirst({ where: { clienteId: cliente.id }, orderBy: { criadoEm: "asc" }, select: { id: true } });
  await db.fatura.create({
    data: { clienteId: cliente.id, projetoId: projeto?.id ?? null, tipo: "IMPLANTACAO", descricao: c.titulo, valor: c.valor, vencimento: hoje(), status: "PAGA", pagaEm: c.pagaEm ?? new Date(), forma: "link", cobrancaId: c.id },
  }).catch(() => null);
}

// ------------------------------------------------------------ mensagem de cobrança

export const CAMPOS_MODELO = [
  { chave: "{nome}", desc: "primeiro nome do cliente" },
  { chave: "{descricao}", desc: "o que está sendo cobrado" },
  { chave: "{valor}", desc: "valor" },
  { chave: "{vencimento}", desc: "data de vencimento" },
  { chave: "{competencia}", desc: "mês de referência" },
  { chave: "{pix}", desc: "sua chave Pix" },
  { chave: "{link}", desc: "link de pagamento (quando gerado)" },
  { chave: "{empresa}", desc: "nome do studio" },
];

export function preencherModelo(modelo: string, d: { nome: string; descricao: string; valor: number; vencimento: Date; competencia?: string | null; pix: string; empresa: string; link?: string | null }) {
  const mapa: Record<string, string> = {
    "{nome}": d.nome.trim().split(/\s+/)[0] ?? d.nome,
    "{descricao}": d.descricao.charAt(0).toLowerCase() + d.descricao.slice(1),
    "{valor}": brl(d.valor),
    "{vencimento}": dataCurta(d.vencimento),
    "{competencia}": d.competencia ? mesAno(d.competencia).toLowerCase() : mesAno(competenciaDe(d.vencimento)).toLowerCase(),
    "{pix}": d.pix || "(cadastre a chave Pix em Dados do studio)",
    "{link}": d.link || "",
    "{empresa}": d.empresa,
  };
  return modelo.replace(/\{(nome|descricao|valor|vencimento|competencia|pix|link|empresa)\}/g, (m) => mapa[m] ?? m).replace(/\n{3,}/g, "\n\n").trim();
}

export function mensagemFatura(f: { descricao: string; valor: number; vencimento: Date; competencia: string | null }, cliente: { nome: string }, cfg: ConfigStudio, link?: string | null) {
  // Tem link e a mensagem não tem {link}: vai no fim, para o cliente não ficar sem.
  const modelo = link && !cfg.modeloCobranca.includes("{link}") ? `${cfg.modeloCobranca}\n\nPague por aqui (Pix ou cartão): {link}` : cfg.modeloCobranca;
  return preencherModelo(modelo, { nome: cliente.nome, descricao: f.descricao, valor: f.valor, vencimento: f.vencimento, competencia: f.competencia, pix: cfg.pix, empresa: cfg.empresa, link });
}

/** wa.me com a mensagem pronta (abre no seu WhatsApp, não no número da prospecção). */
export function linkWhatsApp(numero: string | null | undefined, texto?: string) {
  const n = normalizarNumero(numero);
  if (!n) return null;
  return `https://wa.me/${n}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}

export { configStudio };
