/** Nomes e cores dos estados do studio. Compartilhado entre servidor e tela. */
type Rotulo = { nome: string; cor: string };
const mapa = (o: Record<string, Rotulo>) => (id: string | null | undefined): Rotulo => (id && o[id]) || { nome: id ?? "—", cor: "" };

export const TIPOS_PROJETO = [
  { id: "SITE", nome: "Site" },
  { id: "AUTOMACAO", nome: "Automação" },
  { id: "SISTEMA", nome: "Sistema" },
  { id: "OUTRO", nome: "Outro" },
] as const;
export const nomeTipo = (id: string) => TIPOS_PROJETO.find((t) => t.id === id)?.nome ?? id;

export const STATUS_PROJETO = [
  { id: "ORCAMENTO", nome: "Orçamento" },
  { id: "EM_ANDAMENTO", nome: "Em andamento" },
  { id: "ENTREGUE", nome: "Entregue" },
  { id: "PAUSADO", nome: "Pausado" },
  { id: "ENCERRADO", nome: "Encerrado" },
] as const;
export const statusProjeto = mapa({
  ORCAMENTO: { nome: "Orçamento", cor: "" },
  EM_ANDAMENTO: { nome: "Em andamento", cor: "selo-info" },
  ENTREGUE: { nome: "Entregue", cor: "selo-ok" },
  PAUSADO: { nome: "Pausado", cor: "selo-alerta" },
  ENCERRADO: { nome: "Encerrado", cor: "selo-erro" },
});

export const statusCliente = mapa({
  ATIVO: { nome: "Ativo", cor: "selo-ok" },
  PAUSADO: { nome: "Pausado", cor: "selo-alerta" },
  CANCELADO: { nome: "Cancelado", cor: "selo-erro" },
});

export const statusMensalidade = mapa({
  ATIVA: { nome: "Ativa", cor: "selo-ok" },
  PAUSADA: { nome: "Pausada", cor: "selo-alerta" },
  ENCERRADA: { nome: "Encerrada", cor: "selo-erro" },
});

export const TIPOS_FATURA = [
  { id: "AVULSA", nome: "Avulsa" },
  { id: "IMPLANTACAO", nome: "Implantação" },
  { id: "MENSALIDADE", nome: "Mensalidade" },
] as const;
export const nomeTipoFatura = (id: string) => TIPOS_FATURA.find((t) => t.id === id)?.nome ?? id;

export const FORMAS = [
  { id: "pix", nome: "Pix" },
  { id: "cartao", nome: "Cartão" },
  { id: "boleto", nome: "Boleto" },
  { id: "transferencia", nome: "Transferência" },
  { id: "dinheiro", nome: "Dinheiro" },
  { id: "link", nome: "Link de pagamento" },
] as const;
export const nomeForma = (id: string | null | undefined) => FORMAS.find((f) => f.id === id)?.nome ?? "";

/** Estado da fatura para a tela: pendente vencida vira "Atrasada". */
export function estadoFatura(f: { status: string; vencimento: Date | string }, hojeMs: number): Rotulo {
  if (f.status === "PAGA") return { nome: "Paga", cor: "selo-ok" };
  if (f.status === "CANCELADA") return { nome: "Cancelada", cor: "" };
  const v = new Date(f.vencimento).getTime();
  if (v < hojeMs) return { nome: "Atrasada", cor: "selo-erro" };
  if (v - hojeMs <= 3 * 86_400_000) return { nome: "Vence logo", cor: "selo-alerta" };
  return { nome: "A vencer", cor: "selo-info" };
}

export function situacao(p: { monitorar: boolean; url: string | null; situacao: string | null }): Rotulo & { ponto: string } {
  if (!p.url || !p.monitorar) return { nome: "Sem monitoramento", cor: "", ponto: "bg-linha-forte" };
  if (p.situacao === "NO_AR") return { nome: "No ar", cor: "selo-ok", ponto: "bg-ok" };
  if (p.situacao === "FORA") return { nome: "Fora do ar", cor: "selo-erro", ponto: "bg-erro" };
  return { nome: "Aguardando teste", cor: "selo-info", ponto: "bg-info" };
}

// ------------------------------------------------------------ contas a pagar

export const CATEGORIAS_DESPESA = [
  { id: "IMPOSTO", nome: "Impostos", icone: "escudo", exemplo: "DAS, ISS, INSS" },
  { id: "INFRA", nome: "Infraestrutura", icone: "sistema", exemplo: "VPS, hospedagem, domínios" },
  { id: "ASSINATURA", nome: "Assinaturas", icone: "repetir", exemplo: "Claude, Figma, Google Workspace" },
  { id: "LICENCA", nome: "Licenças", icone: "chaves", exemplo: "plugins, temas, fontes" },
  { id: "FREELA", nome: "Freelas", icone: "usuarios", exemplo: "quem trabalha com você" },
  { id: "SERVICOS", nome: "Contador e serviços", icone: "studio", exemplo: "contabilidade, banco, jurídico" },
  { id: "MARKETING", nome: "Marketing", icone: "alvo", exemplo: "anúncios, brindes" },
  { id: "OUTRO", nome: "Outros", icone: "dinheiro", exemplo: "" },
] as const;
export type CategoriaDespesa = (typeof CATEGORIAS_DESPESA)[number]["id"];
export const categoriaDespesa = (id: string | null | undefined) => CATEGORIAS_DESPESA.find((c) => c.id === id) ?? CATEGORIAS_DESPESA[CATEGORIAS_DESPESA.length - 1];

export const FORMAS_PAGAR = [
  { id: "pix", nome: "Pix" },
  { id: "cartao", nome: "Cartão" },
  { id: "boleto", nome: "Boleto" },
  { id: "debito", nome: "Débito automático" },
  { id: "transferencia", nome: "Transferência" },
  { id: "dinheiro", nome: "Dinheiro" },
] as const;
export const nomeFormaPagar = (id: string | null | undefined) => FORMAS_PAGAR.find((f) => f.id === id)?.nome ?? "";

export const nomeMes = (m: number) => new Date(Date.UTC(2026, m - 1, 15)).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");

/** "todo dia 5" ou "todo ano em 12/mar". */
export function quandoVence(f: { frequencia: string; diaVencimento: number; mesVencimento: number | null }) {
  return f.frequencia === "ANUAL" ? `todo ano em ${f.diaVencimento}/${nomeMes(f.mesVencimento ?? 1)}` : `todo dia ${f.diaVencimento}`;
}

/** Estado da conta a pagar (mesmos estados da fatura). */
export function estadoDespesa(d: { status: string; vencimento: Date | string; automatica?: boolean }, hojeMs: number) {
  const e = estadoFatura(d, hojeMs);
  if (d.status === "PENDENTE" && d.automatica && e.nome !== "Atrasada") return { nome: "Automática", cor: "selo-info" };
  return e;
}

// ------------------------------------------------------------ demandas

export const STATUS_DEMANDA = [
  { id: "A_FAZER", nome: "A fazer", cor: "" },
  { id: "FAZENDO", nome: "Fazendo", cor: "selo-info" },
  { id: "AGUARDANDO_CLIENTE", nome: "Aguardando cliente", cor: "selo-alerta" },
  { id: "FEITA", nome: "Feita", cor: "selo-ok" },
  { id: "CANCELADA", nome: "Cancelada", cor: "" },
] as const;
export const statusDemanda = (id: string | null | undefined) => STATUS_DEMANDA.find((s) => s.id === id) ?? STATUS_DEMANDA[0];
export const ABERTAS = ["A_FAZER", "FAZENDO", "AGUARDANDO_CLIENTE"] as const;
/** Abertas que estão com você (não esperando o cliente). */
export const NA_SUA_VEZ = ["A_FAZER", "FAZENDO"] as const;

export const PRIORIDADES = [
  { id: "BAIXA", nome: "Baixa", cor: "", peso: 0 },
  { id: "NORMAL", nome: "Normal", cor: "", peso: 1 },
  { id: "ALTA", nome: "Alta", cor: "selo-alerta", peso: 2 },
  { id: "URGENTE", nome: "Urgente", cor: "selo-erro", peso: 3 },
] as const;
export const prioridade = (id: string | null | undefined) => PRIORIDADES.find((p) => p.id === id) ?? PRIORIDADES[1];

export const FREQUENCIAS = [
  { id: "SEMANAL", nome: "Toda semana" },
  { id: "QUINZENAL", nome: "A cada 15 dias" },
  { id: "MENSAL", nome: "Todo mês" },
] as const;
export const DIAS_SEMANA = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"] as const;

/** "toda sexta", "a cada 15 dias, na segunda", "todo dia 5". */
export function quandoRepete(r: { frequencia: string; diaSemana: number | null; diaMes: number | null }) {
  const dia = DIAS_SEMANA[(r.diaSemana ?? 1) - 1];
  if (r.frequencia === "SEMANAL") return `${dia === "sábado" || dia === "domingo" ? "todo" : "toda"} ${dia}`;
  if (r.frequencia === "QUINZENAL") return `a cada 15 dias, ${dia === "sábado" || dia === "domingo" ? "no" : "na"} ${dia}`;
  return `todo dia ${r.diaMes ?? 1}`;
}

/** Prazo em palavras: "hoje", "amanhã", "atrasada 3 d", "sex, 4 dez". */
export function prazoLegivel(prazo: Date | string | null | undefined, hojeMs: number): { texto: string; cor: string } {
  if (!prazo) return { texto: "sem prazo", cor: "text-tinta-3" };
  const d = new Date(prazo);
  const dias = Math.round((d.getTime() - hojeMs) / 86_400_000);
  if (dias < 0) return { texto: dias === -1 ? "atrasada desde ontem" : `atrasada ${-dias} d`, cor: "text-erro" };
  if (dias === 0) return { texto: "hoje", cor: "text-alerta" };
  if (dias === 1) return { texto: "amanhã", cor: "" };
  const fmt = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("pt-BR", { ...o, timeZone: "UTC" }).replace(/\./g, "");
  return { texto: dias < 7 ? fmt({ weekday: "short", day: "numeric", month: "short" }) : fmt({ day: "numeric", month: "short" }), cor: "" };
}
