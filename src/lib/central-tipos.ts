/**
 * Central: áreas, motivos e categorias. Sem "server-only": a tela
 * e o servidor usam as mesmas listas.
 */

/**
 * Áreas da central. Edite aqui para deixar do seu jeito.
 * `empresa`: tem as abas de empresa (painel, projetos, metas e fluxo de caixa).
 * `id` é o valor gravado no banco e usado na API v1: escolha antes de começar
 * a usar e não troque depois. `nome`, `texto` e `cor` são só o que a tela mostra.
 * Para ter mais de uma empresa, copie a linha "Empresa" com outro id e slug,
 * e acrescente o id em FRENTES (abaixo) e, se quiser caixa, em AREAS_COM_CAIXA
 * (src/lib/empresas.ts).
 */
export const AREAS = [
  { id: "Pessoal", nome: "Pessoal", slug: "pessoal", cor: "var(--area-pessoal)", texto: "Sua vida, fora do trabalho.", empresa: false },
  { id: "Empresa", nome: "Minha empresa", slug: "empresa", cor: "var(--area-empresa)", texto: "Área de exemplo: troque o nome e os projetos em src/lib/central-tipos.ts.", empresa: true },
] as const;
export type Area = (typeof AREAS)[number]["id"];
export const IDS_AREA = AREAS.map((a) => a.id) as [Area, ...Area[]];
export const ehArea = (v: unknown): v is Area => IDS_AREA.includes(v as Area);
export const corArea = (a: string | null | undefined) => AREAS.find((x) => x.id === a)?.cor ?? "var(--tinta-4)";
/** Nome na tela. Valor que não é área volta como veio. */
export const nomeArea = (a: string | null | undefined) => AREAS.find((x) => x.id === a)?.nome ?? a ?? "";
export const slugArea = (a: Area) => AREAS.find((x) => x.id === a)!.slug;
export const ehEmpresa = (a: Area) => AREAS.find((x) => x.id === a)!.empresa;

/**
 * Projetos que já nascem dentro de cada área (não são projetos de cliente).
 * Os outros você cria na aba Projetos de cada empresa (tabela ProjetoArea).
 */
export const FRENTES: Record<Area, string[]> = {
  Pessoal: [],
  Empresa: ["Projeto exemplo"],
};

/** Abas de uma empresa. */
export const ABAS_EMPRESA = [
  { id: "painel", nome: "Painel" },
  { id: "tarefas", nome: "Tarefas" },
  { id: "projetos", nome: "Projetos" },
  { id: "metas", nome: "Metas" },
  { id: "caixa", nome: "Fluxo de caixa" },
] as const;
export type AbaEmpresa = (typeof ABAS_EMPRESA)[number]["id"];

export const MOTIVOS = [
  { id: "APROVAR", nome: "Aprovar", texto: "Dar o ok em algo pronto." },
  { id: "LOGIN", nome: "Login", texto: "Entrar numa conta, código ou senha." },
  { id: "RESPONDER", nome: "Responder", texto: "Uma pergunta ou decisão." },
  { id: "FAZER_A_MAO", nome: "Fazer à mão", texto: "Algo que só você consegue fazer." },
] as const;
export type Motivo = (typeof MOTIVOS)[number]["id"];
export const IDS_MOTIVO = MOTIVOS.map((m) => m.id) as [Motivo, ...Motivo[]];
export const nomeMotivo = (id: string | null | undefined) => MOTIVOS.find((m) => m.id === id)?.nome ?? "Fazer à mão";

export const SITUACOES_ENTRADA = [
  { id: "NOVA", nome: "Nova", cor: "selo-info" },
  { id: "EM_TRIAGEM", nome: "Em triagem", cor: "selo-alerta" },
  { id: "VIROU_TAREFA", nome: "Virou tarefa", cor: "selo-ok" },
  { id: "VIROU_NOTA", nome: "Virou nota", cor: "selo-ok" },
  { id: "ARQUIVADA", nome: "Arquivada", cor: "" },
] as const;
export type SituacaoEntrada = (typeof SITUACOES_ENTRADA)[number]["id"];
export const IDS_SITUACAO = SITUACOES_ENTRADA.map((s) => s.id) as [SituacaoEntrada, ...SituacaoEntrada[]];
export const situacaoEntrada = (id: string | null | undefined) => SITUACOES_ENTRADA.find((s) => s.id === id) ?? SITUACOES_ENTRADA[0];

export const CATEGORIAS_PESSOAIS = [
  "Moradia", "Contas da casa", "Mercado", "Saúde", "Transporte", "Educação",
  "Lazer", "Assinaturas", "Cartão", "Impostos", "Salário", "Outras entradas", "Outros",
] as const;

/** A equipe de agentes que aparece em "Equipe agora". */
/**
 * Quem aparece em "Equipe agora" mesmo sem tarefa (pessoas ou agentes de IA).
 * Quem recebe uma tarefa aparece sozinho; aqui é só para fixar nomes.
 */
export const EQUIPE: string[] = [];

export const LIMITE_ARQUIVO_ENTRADA = 15 * 1024 * 1024;
