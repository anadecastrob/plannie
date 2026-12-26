/**
 * Permissões das chaves de API. Cada chave só faz o que foi liberado; o
 * painel (sessão da dona) faz tudo. A regra fica num lugar só: o método e o
 * caminho da rota dizem qual permissão ela pede.
 */
export const PERMISSOES = [
  { id: "ler", nome: "Consultar", texto: "Ler tudo (rotas GET)." },
  {
    id: "demandas",
    nome: "Demandas e anotações",
    texto: "Criar e atualizar demandas, fazer a triagem da Entrada; anotar em clientes.",
  },
  {
    id: "cadastro",
    nome: "Clientes e projetos",
    texto: "Cadastrar e editar clientes e projetos.",
  },
  {
    id: "marketing",
    nome: "Marketing",
    texto: "Cadastrar canais, registrar números e atualizar as métricas.",
  },
  {
    id: "conteudo",
    nome: "Conteúdo",
    texto: "Banco de ideias, posts, arquivos e números dos posts.",
  },
  {
    id: "financeiro",
    nome: "Financeiro",
    texto: "Contas a pagar, freelas, faturas e links de pagamento.",
  },
  {
    id: "sistema",
    nome: "Sistema",
    texto: "Conexões, skills e senha.",
  },
  {
    id: "pessoal",
    nome: "Finanças pessoais",
    texto: "Ler e lançar o financeiro pessoal da dona. Só para quem cuida dele.",
  },
  {
    id: "apagar",
    nome: "Apagar",
    texto: "Apagar registros (junto com a permissão da área).",
  },
] as const;

export type Permissao = (typeof PERMISSOES)[number]["id"];
const IDS = PERMISSOES.map((p) => p.id) as readonly string[];

/** Pacotes prontos para a tela de nova chave. */
export const PACOTES: {
  nome: string;
  texto: string;
  permissoes: Permissao[];
}[] = [
  {
    nome: "Só consulta",
    texto: "Lê tudo, não muda nada.",
    permissoes: ["ler"],
  },
  {
    nome: "Demandas",
    texto: "Consulta tudo e cuida das próprias demandas e anotações.",
    permissoes: ["ler", "demandas"],
  },
  {
    nome: "Operação do dia a dia",
    texto:
      "Demandas, anotações, cadastro e marketing. Sem apagar, cobrança ou sistema.",
    permissoes: ["ler", "demandas", "cadastro", "marketing"],
  },
  {
    nome: "Conteúdo",
    texto: "Ideias, posts e arquivos, mais demandas.",
    permissoes: ["ler", "demandas", "conteudo"],
  },
  {
    nome: "Marketing",
    texto: "Canais e métricas, mais demandas.",
    permissoes: ["ler", "demandas", "marketing"],
  },
  {
    nome: "Financeiro",
    texto: "Contas, freelas e faturas, mais demandas.",
    permissoes: ["ler", "demandas", "financeiro"],
  },
  {
    nome: "Financeiro + pessoal",
    texto: "Tudo do Financeiro e também as contas pessoais da dona.",
    permissoes: ["ler", "demandas", "financeiro", "pessoal"],
  },
];

export const lerPermissoes = (csv: string | null | undefined): Permissao[] =>
  String(csv ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is Permissao => IDS.includes(s));

export const gravarPermissoes = (lista: unknown[]): string => {
  const ok = [...new Set(lista.map(String).filter((s) => IDS.includes(s)))];
  if (!ok.includes("ler")) ok.unshift("ler");
  return ok.join(",");
};

export const nomePermissao = (id: string) =>
  PERMISSOES.find((p) => p.id === id)?.nome ?? id;

/** Qual permissão a rota pede (todas as da lista). */
export function permissoesDaRota(metodo: string, caminho: string): Permissao[] {
  const p = caminho.replace(/^\/api\/v1/, "").replace(/\/$/, "") || "/";
  // Financeiro pessoal: nem a leitura vale sem a permissão própria.
  if (/^\/pessoal(\/|$)/.test(p))
    return metodo === "DELETE" ? ["pessoal", "apagar"] : ["pessoal"];
  if (metodo === "GET" || metodo === "HEAD") return ["ler"];
  let area: Permissao;
  if (
    p.startsWith("/demandas") ||
    p.startsWith("/entradas") ||
    (/\/notas$/.test(p) && !p.startsWith("/conteudo")) ||
    (metodo === "POST" && /^\/clientes\/[^/]+$/.test(p))
  )
    area = "demandas";
  else if (/^\/(clientes|projetos|mensalidades|contratos)(\/|$)/.test(p))
    area = "cadastro";
  else if (/^\/marketing(\/|$)/.test(p)) area = "marketing";
  else if (/^\/conteudo(\/|$)/.test(p)) area = "conteudo";
  else if (
    /^\/(despesas|freelas|faturas|cobrancas|contas-fixas|financeiro)(\/|$)/.test(
      p,
    )
  )
    area = "financeiro";
  else area = "sistema";
  return metodo === "DELETE" ? [area, "apagar"] : [area];
}
