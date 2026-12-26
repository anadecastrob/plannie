import Link from "next/link";

import { Gaveta } from "@/components/gaveta";
import { FormCliente } from "@/components/studio-forms";
import { Avatar, Cabecalho, Vazio } from "@/components/ui";
import { hoje } from "@/lib/datas";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { statusCliente } from "@/lib/rotulos";
import { lerPausados } from "@/lib/pausados";
import { numeroLegivel } from "@/lib/telefone";

export const metadata = { title: "Clientes" };

const FILTROS = [
  { id: "ATIVO", nome: "Ativos" },
  { id: "PAUSADO", nome: "Pausados" },
  { id: "CANCELADO", nome: "Cancelados" },
  { id: "todos", nome: "Todos" },
];

export default async function Clientes({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const comProspeccao = !(await lerPausados()).prospeccao;
  const { f = "ATIVO", q = "" } = await searchParams;
  const busca = q.trim();
  const clientes = await db.cliente.findMany({
    where: {
      ...(f !== "todos" ? { status: f } : {}),
      ...(busca ? { OR: [{ nome: { contains: busca } }, { empresa: { contains: busca } }, { email: { contains: busca } }, { cidade: { contains: busca } }] } : {}),
    },
    orderBy: { nome: "asc" },
    include: {
      projetos: { select: { id: true, situacao: true, monitorar: true, url: true } },
      mensalidades: { where: { status: "ATIVA" }, select: { valor: true } },
      faturas: { where: { status: "PENDENTE", vencimento: { lt: hoje() } }, select: { valor: true } },
      negocio: { select: { id: true } },
    },
  });
  const contagem = await db.cliente.groupBy({ by: ["status"], _count: { _all: true } });
  const total = (id: string) => (id === "todos" ? contagem.reduce((s, c) => s + c._count._all, 0) : (contagem.find((c) => c.status === id)?._count._all ?? 0));

  return (
    <>
      <Cabecalho
        sobre="Studio"
        titulo="Clientes"
        sub="Quem já fechou com você: projetos, mensalidades, cobranças e anotações num lugar só."
        acoes={
          <Gaveta rotulo="Novo cliente" titulo="Novo cliente" descricao="Depois você liga projetos e mensalidades a ele.">
            <FormCliente />
          </Gaveta>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-1.5" aria-label="Filtrar">
          {FILTROS.map((x) => (
            <Link key={x.id} href={`/clientes?f=${x.id}${busca ? `&q=${encodeURIComponent(busca)}` : ""}`} aria-current={f === x.id ? "page" : undefined} className={`btn btn-sm ${f === x.id ? "btn-acao" : "btn-linha"}`}>
              {x.nome} <span className="num opacity-70">{total(x.id)}</span>
            </Link>
          ))}
        </nav>
        <form className="flex gap-2" action="/clientes">
          <input type="hidden" name="f" value={f} />
          <input name="q" defaultValue={busca} className="campo h-9 w-[220px] text-[14px]" placeholder="Buscar nome, cidade…" aria-label="Buscar cliente" />
        </form>
      </div>

      {clientes.length ? (
        <ul className="caixa escalonado divide-y divide-linha">
          {clientes.map((c) => {
            const mensal = c.mensalidades.reduce((s, m) => s + m.valor, 0);
            const atraso = c.faturas.reduce((s, x) => s + x.valor, 0);
            const fora = c.projetos.filter((p) => p.monitorar && p.url && p.situacao === "FORA").length;
            const st = statusCliente(c.status);
            return (
              <li key={c.id}>
                <Link href={`/clientes/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 hover:bg-rebaixo/50">
                  <Avatar nome={c.nome} tamanho={42} />
                  <span className="min-w-0 flex-1 basis-[200px]">
                    <span className="block truncate text-[15px] font-semibold">{c.nome}</span>
                    <span className="block truncate text-[13px] text-tinta-3">
                      {[c.empresa !== c.nome && c.empresa, c.cidade, c.whatsapp && numeroLegivel(c.whatsapp), comProspeccao && c.negocio && "veio da esteira"].filter(Boolean).join(" · ") || "—"}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="selo">
                      {c.projetos.length} {c.projetos.length === 1 ? "projeto" : "projetos"}
                    </span>
                    {fora > 0 && <span className="selo selo-erro">{fora} fora do ar</span>}
                    {atraso > 0 && <span className="selo selo-erro">{brl(atraso)} atrasado</span>}
                    {c.status !== "ATIVO" && <span className={`selo ${st.cor}`}>{st.nome}</span>}
                  </span>
                  <span className="w-[120px] text-right">
                    <span className="num block text-[16px] font-medium">{mensal ? brl(mensal) : "—"}</span>
                    <span className="text-[12px] text-tinta-3">{mensal ? "por mês" : "sem mensalidade"}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio
          icone="clientes"
          titulo={busca ? "Ninguém com esse nome" : "Nenhum cliente aqui"}
          texto={busca ? "Tente outro termo ou troque o filtro." : comProspeccao ? "Cadastre o primeiro, ou feche um negócio na esteira: ele vira cliente sozinho." : "Cadastre o primeiro cliente."}
          acao={
            !busca && (
              <Gaveta rotulo="Novo cliente" titulo="Novo cliente">
                <FormCliente />
              </Gaveta>
            )
          }
        />
      )}
    </>
  );
}
