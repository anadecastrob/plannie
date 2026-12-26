import Link from "next/link";

import { acompanharSite } from "@/acoes/marketing";
import { Enviar } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { CartaoCanal, FormCanal } from "@/components/marketing";
import { Cabecalho, Vazio } from "@/components/ui";
import { db } from "@/lib/db";
import { canaisComResumo, coletasDisponiveis, emailContaServico } from "@/lib/marketing";
import { MARCAS } from "@/lib/marketing-tipos";

export const metadata = { title: "Marketing" };

export default async function Marketing({ searchParams }: { searchParams: Promise<{ marca?: string }> }) {
  const { marca: m } = await searchParams;
  const marca = MARCAS.some((x) => x.id === m) ? m! : "STUDIO";
  const [canais, clientes, disp, email, contagem] = await Promise.all([
    canaisComResumo({ marca }),
    db.cliente.findMany({ where: { status: { not: "CANCELADO" } }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    coletasDisponiveis(),
    emailContaServico(),
    db.canal.groupBy({ by: ["marca"], _count: { _all: true } }),
  ]);
  const info = MARCAS.find((x) => x.id === marca)!;
  // Clientes: sites de projetos que ainda não são acompanhados.
  const sugestoes =
    marca === "CLIENTE"
      ? (await db.projeto.findMany({ where: { status: { not: "ENCERRADO" }, url: { not: null } }, select: { id: true, nome: true, url: true, clienteId: true, cliente: { select: { nome: true } } } })).filter(
          (p) => !canais.some((c) => c.tipo === "SITE" && c.clienteId === p.clienteId && c.endereco === p.url),
        )
      : [];
  const porCliente = marca === "CLIENTE" ? [...new Map(canais.map((c) => [c.cliente?.id ?? "", c.cliente?.nome ?? "Sem cliente"])).entries()] : [];
  const faltaGoogle = !disp.pagespeed || !disp.ga4;

  return (
    <>
      <Cabecalho
        sobre="Studio"
        titulo="Marketing"
        sub="Os números do Google, do site e das redes num lugar só: o studio, a sua marca pessoal e cada cliente. Os agentes leem e registram pela API."
        acoes={
          <Gaveta rotulo="Acompanhar canal" titulo="Acompanhar um canal" descricao="Site, Analytics, Search Console, Instagram, TikTok, YouTube…">
            <FormCanal clientes={clientes} marca={marca} />
          </Gaveta>
        }
      />

      <nav aria-label="De quem" className="-mx-1 mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-linha px-1 [scrollbar-width:none]">
        {MARCAS.map((x) => {
          const ativa = x.id === marca;
          const n = contagem.find((c) => c.marca === x.id)?._count._all ?? 0;
          return (
            <Link
              key={x.id}
              href={`/marketing?marca=${x.id}`}
              aria-current={ativa ? "page" : undefined}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 pb-3 pt-1 text-[14px] font-semibold transition-colors ${ativa ? "border-acao text-tinta" : "border-transparent text-tinta-3 hover:text-tinta"}`}
            >
              {x.nome}
              {!!n && <span className="num rounded-full bg-rebaixo px-1.5 text-[11px] leading-[18px] text-tinta-2">{n}</span>}
            </Link>
          );
        })}
      </nav>

      {faltaGoogle && (
        <Link href="/conexoes?g=google" className="caixa caixa-viva mb-6 flex items-center gap-4 border-alerta/40 bg-alerta-suave/50 p-4">
          <span className="icone-chip">
            <Icone nome="conexoes" className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="display block text-[16px]">Ligar o Google para os números entrarem sozinhos</span>
            <span className="block text-[13px] text-tinta-3">
              {!disp.pagespeed && "Falta a chave de API (nota dos sites e YouTube). "}
              {!disp.ga4 && "Falta a conta de serviço (Analytics e Search Console). "}
              Instagram, TikTok e as outras redes por enquanto entram à mão ou pelos agentes.
            </span>
          </span>
          <Icone nome="abrir" className="h-4 w-4 shrink-0 text-tinta-3" />
        </Link>
      )}
      {email && (
        <p className="mb-6 text-[13px] text-tinta-3">
          Para cada Analytics e Search Console (seu ou de cliente), adicione como leitor: <code className="num rounded bg-rebaixo px-1.5 py-0.5 text-tinta">{email}</code>
        </p>
      )}

      {canais.length ? (
        marca === "CLIENTE" ? (
          <div className="flex flex-col gap-8">
            {porCliente.map(([id, nome]) => (
              <section key={id}>
                <h2 className="mb-3 flex items-center gap-3 text-[19px]">
                  {id ? (
                    <Link href={`/clientes/${id}`} className="hover:underline">
                      {nome}
                    </Link>
                  ) : (
                    nome
                  )}
                </h2>
                <ul className="escalonado grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {canais
                    .filter((c) => (c.cliente?.id ?? "") === id)
                    .map((c) => (
                      <CartaoCanal key={c.id} c={c} />
                    ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <ul className="escalonado grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {canais.map((c) => (
              <CartaoCanal key={c.id} c={c} />
            ))}
          </ul>
        )
      ) : (
        <Vazio
          icone="alvo"
          titulo={`Nada acompanhado em ${info.nome}`}
          texto={marca === "PESSOAL" ? "Seu site pessoal, Instagram, TikTok, LinkedIn: cada um vira um cartão com a evolução." : marca === "CLIENTE" ? "Acompanhe o site de cada cliente (nota do Google, SEO) e as redes que você cuida." : "Comece pelo seu site e pelo Instagram do negócio."}
        />
      )}

      {!!sugestoes.length && (
        <section className="mt-10">
          <h2 className="mb-1 text-[19px]">Sites de clientes ainda sem acompanhamento</h2>
          <p className="mb-4 text-[14px] text-tinta-3">Um clique e o painel passa a medir a nota do Google todo dia, com as melhorias sugeridas.</p>
          <ul className="caixa divide-y divide-linha">
            {sugestoes.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <Icone nome="site" className="h-4 w-4 text-tinta-3" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{p.nome}</span>
                  <span className="block truncate text-[12px] text-tinta-3">
                    {p.cliente.nome} · {p.url}
                  </span>
                </span>
                <form action={acompanharSite.bind(null, p.id)}>
                  <Enviar className="btn btn-linha btn-sm">Acompanhar</Enviar>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
