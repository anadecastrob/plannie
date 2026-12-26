import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { type GrupoMenu, Moldura } from "@/components/planner/moldura";
import { PlannerProvider } from "@/components/planner/interface";
import { contagensCentral } from "@/lib/central";
import { AREAS } from "@/lib/central-tipos";
import { atencaoConteudo } from "@/lib/conteudo";
import { hoje } from "@/lib/datas";
import { db } from "@/lib/db";
import { demandasAtrasadas } from "@/lib/demandas";
import { idDaDona } from "@/lib/dona";
import { frentesTodas } from "@/lib/empresas";
import { lerPausados } from "@/lib/pausados";
import { exigirUsuario, fecharSessao } from "@/lib/sessao";

export const dynamic = "force-dynamic";
/** Dentro do painel a aba do navegador diz Central. As páginas que o cliente vê usam o nome do negócio (Ajustes › Dados do negócio). */
export const metadata: Metadata = { title: { default: "Central", template: "%s · Central" }, icons: { icon: "/icone.svg", apple: "/icone.svg" } };

async function sair() {
  "use server";
  await fecharSessao();
  redirect("/entrar");
}

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  const pausados = await lerPausados();
  const [naoLidas, foraDoAr, faturasAtrasadas, contasAtrasadas, demandasAtr, conteudo, central, frentes, idDona] = await Promise.all([
    pausados.prospeccao ? 0 : db.negocio.count({ where: { etapa: "RESPONDEU", conversaPausada: false } }),
    db.projeto.count({ where: { monitorar: true, situacao: "FORA", status: { not: "ENCERRADO" } } }),
    db.fatura.count({ where: { status: "PENDENTE", vencimento: { lt: hoje() } } }),
    db.despesa.count({ where: { status: "PENDENTE", vencimento: { lt: hoje() } } }),
    demandasAtrasadas(),
    atencaoConteudo(pausados),
    contagensCentral(),
    frentesTodas(),
    idDaDona(),
  ]);
  const dona = usuario.id === idDona;

  // Menu. O que é só da dona não aparece para outra conta.
  const grupos: GrupoMenu[] = [
    {
      itens: [
        { href: "/", nome: "Hoje", icone: "hoje" },
        { href: "/calendario", nome: "Calendário", icone: "calendario" },
        { href: "/planos", nome: "Planos", icone: "planos" },
        ...(dona ? [{ href: "/notas", nome: "Notas", icone: "notas" } as const] : []),
      ],
    },
    ...(dona
      ? [
          {
            nome: "Minha vida",
            itens: [
              { href: "/dinheiro", nome: "Finanças pessoais", icone: "financas", tambem: ["/financeiro/pessoal"] },
              { href: "/pixels", nome: "Meu ano", icone: "pixels", tambem: ["/biblioteca"] },
              { href: "/saude", nome: "Saúde", icone: "saude" },
              { href: "/quadro", nome: "Quadro de visão", icone: "quadro" },
            ],
          } satisfies GrupoMenu,
        ]
      : []),
    {
      // Só as empresas no menu. As tarefas pessoais ficam no Hoje e em /area/pessoal.
      nome: "Empresas",
      itens: AREAS.filter((a) => a.id !== "Pessoal").map((a) => ({
        href: `/area/${a.slug}`,
        nome: a.nome,
        cor: a.cor,
        conta: central.porArea[a.id],
      })),
    },
    {
      nome: "Clientes",
      itens: [
        { href: "/clientes", nome: "Clientes", icone: "equipe" },
        { href: "/projetos", nome: "Projetos de clientes", icone: "planos", conta: foraDoAr },
        { href: "/financeiro", nome: "Financeiro", icone: "financas", conta: faturasAtrasadas + contasAtrasadas, menos: ["/financeiro/pessoal"] },
        { href: "/contratos", nome: "Contratos", icone: "notas", tambem: ["/cobrancas"] },
      ],
    },
    {
      nome: "Central",
      itens: [
        { href: "/precisa", nome: "Precisa de mim", icone: "precisa", conta: central.precisa, quente: true },
        { href: "/entrada", nome: "Entrada", icone: "entrada", conta: central.entradas },
        { href: "/equipe", nome: "Equipe", icone: "equipe", conta: central.trabalhando },
      ],
    },
    // Só aparece quando a Prospecção é reativada em Ajustes.
    ...(pausados.prospeccao
      ? []
      : [
          {
            nome: "Prospecção",
            itens: [
              { href: "/esteira", nome: "Esteira", icone: "ferramenta" },
              { href: "/rastro", nome: "Rastro", icone: "ferramenta" },
              { href: "/conversas", nome: "Conversas", icone: "ferramenta", conta: naoLidas },
              { href: "/previas", nome: "Prévias e modelos", icone: "ferramenta" },
              { href: "/lista-negra", nome: "Lista negra", icone: "ferramenta" },
            ],
          } satisfies GrupoMenu,
        ]),
    {
      separado: true,
      itens: [
        { href: "/conteudo", nome: "Conteúdo", icone: "conteudo", conta: conteudo.total },
        ...(pausados.marca ? [] : [{ href: "/marketing", nome: "Marketing", icone: "marketing" } as const]),
        { href: "/ajustes", nome: "Ajustes", icone: "ajustes", tambem: ["/skills", "/studio", "/conexoes", "/chaves", "/conta"] },
      ],
    },
  ];

  // ⌘K: tudo que está no menu, as páginas de Clientes e de Ajustes, e os projetos.
  const freela = "Clientes";
  const paginas = [
    ...grupos.flatMap((g) => g.itens.map((i) => ({ href: i.href, nome: i.nome, grupo: g.nome ?? "Central" }))),
    { href: "/clientes", nome: "Clientes", grupo: freela },
    { href: "/projetos", nome: "Projetos de clientes", grupo: freela },
    { href: "/financeiro", nome: "Financeiro", grupo: freela },
    { href: "/contratos", nome: "Contratos", grupo: freela },
    { href: "/cobrancas", nome: "Links de pagamento", grupo: freela },
    { href: "/visao-geral", nome: "Visão geral", grupo: freela },
    { href: "/demandas", nome: "Todas as tarefas", grupo: "Central" },
    { href: "/area/pessoal", nome: "Pessoal (tarefas)", grupo: "Central" },
    // Meu ano é só da dona: outra conta não vê esses atalhos no ⌘K
    ...(dona
      ? [
          { href: "/pixels#ano", nome: "Ano em pixels", grupo: "Meu ano" },
          { href: "/pixels#biblioteca", nome: "Biblioteca", grupo: "Meu ano" },
        ]
      : []),
    { href: "/conteudo/ideias", nome: "Banco de ideias", grupo: "Conteúdo" },
    { href: "/conteudo/desempenho", nome: "Desempenho", grupo: "Conteúdo" },
    { href: "/skills", nome: "Skills dos agentes", grupo: "Ajustes" },
    { href: "/studio", nome: "Dados do negócio", grupo: "Ajustes" },
    { href: "/conexoes", nome: "Conexões", grupo: "Ajustes" },
    { href: "/chaves", nome: "API e chaves", grupo: "Ajustes" },
    { href: "/conta", nome: "Conta e sistema", grupo: "Ajustes" },
    ...AREAS.flatMap((a) => frentes[a.id].map((f) => ({ href: `/area/${a.slug}/${encodeURIComponent(f)}`, nome: `${a.nome} · ${f}`, grupo: "Projeto" }))),
  ].filter((x, i, l) => l.findIndex((y) => y.href === x.href) === i);

  return (
    <PlannerProvider paginas={paginas} dona={dona}>
      <div className="pl-linha min-h-[100svh]">
        <Moldura usuario={usuario.nome} grupos={grupos} sair={sair} />
        <div className="conteudo-painel">
          <main id="conteudo" tabIndex={-1} className="pl-pagina outline-none">
            {children}
          </main>
        </div>
      </div>
    </PlannerProvider>
  );
}
