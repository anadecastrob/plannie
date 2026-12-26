import Link from "next/link";

import { Gaveta } from "@/components/gaveta";
import { Icone, type NomeIcone } from "@/components/icones";
import { Atualizar } from "@/components/cliente";
import { FormProjeto } from "@/components/studio-forms";
import { Cabecalho, quando, Vazio } from "@/components/ui";
import { diasAte } from "@/lib/datas";
import { db } from "@/lib/db";
import { nomeTipo, situacao, statusProjeto, TIPOS_PROJETO } from "@/lib/rotulos";

export const metadata = { title: "Projetos" };

const ICONE_TIPO: Record<string, NomeIcone> = { SITE: "site", AUTOMACAO: "automacao", SISTEMA: "sistema", OUTRO: "projetos" };

export default async function Projetos({ searchParams }: { searchParams: Promise<{ tipo?: string; ver?: string }> }) {
  const { tipo, ver } = await searchParams;
  const encerrados = ver === "todos";
  const [projetos, clientes] = await Promise.all([
    db.projeto.findMany({
      where: { ...(tipo ? { tipo } : {}), ...(encerrados ? {} : { status: { not: "ENCERRADO" } }) },
      include: { cliente: { select: { id: true, nome: true } } },
      orderBy: [{ situacao: "asc" }, { nome: "asc" }],
    }),
    db.cliente.findMany({ where: { status: { not: "CANCELADO" } }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
  ]);
  const monitorados = projetos.filter((p) => p.monitorar && p.url);
  const fora = monitorados.filter((p) => p.situacao === "FORA");
  const lentos = monitorados.filter((p) => p.situacao === "NO_AR" && (p.ultimoMs ?? 0) > 3000);
  const dominios = projetos.filter((p) => p.dominioVenceEm && diasAte(p.dominioVenceEm) <= 30);
  // Fora do ar primeiro, depois quem tem domínio vencendo.
  const ordem = (p: (typeof projetos)[number]) => (p.monitorar && p.url && p.situacao === "FORA" ? 0 : p.dominioVenceEm && diasAte(p.dominioVenceEm) <= 30 ? 1 : 2);
  const lista = [...projetos].sort((a, b) => ordem(a) - ordem(b));

  return (
    <>
      <Atualizar segundos={60} />
      <Cabecalho
        sobre="Studio"
        titulo="Projetos"
        sub="Sites, automações e sistemas dos clientes. Os que têm endereço são testados a cada 5 minutos."
        acoes={
          clientes.length ? (
            <Gaveta rotulo="Novo projeto" titulo="Novo projeto">
              <FormProjeto clientes={clientes} />
            </Gaveta>
          ) : (
            <Link href="/clientes" className="btn btn-acao">
              Cadastre um cliente antes
            </Link>
          )
        }
      />

      <section className="escalonado mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="caixa hachura p-5">
          <p className="rotulo">No ar</p>
          <p className="num mt-2 text-[30px] font-medium leading-none text-ok">
            {monitorados.length - fora.length}
            <span className="text-[16px] text-tinta-3">/{monitorados.length}</span>
          </p>
          <p className="mt-2 text-[13px] text-tinta-3">monitorados</p>
        </div>
        <div className={`caixa hachura p-5 ${fora.length ? "border-erro/40" : ""}`}>
          <p className="rotulo">Fora do ar</p>
          <p className={`num mt-2 text-[30px] font-medium leading-none ${fora.length ? "text-erro" : ""}`}>{fora.length}</p>
          <p className="mt-2 truncate text-[13px] text-tinta-3">{fora.map((p) => p.nome).join(", ") || "tudo certo"}</p>
        </div>
        <div className="caixa hachura p-5">
          <p className="rotulo">Lentos</p>
          <p className="num mt-2 text-[30px] font-medium leading-none">{lentos.length}</p>
          <p className="mt-2 text-[13px] text-tinta-3">mais de 3 s para responder</p>
        </div>
        <div className="caixa hachura p-5">
          <p className="rotulo">Domínios</p>
          <p className={`num mt-2 text-[30px] font-medium leading-none ${dominios.length ? "text-alerta" : ""}`}>{dominios.length}</p>
          <p className="mt-2 text-[13px] text-tinta-3">vencem em até 30 dias</p>
        </div>
      </section>

      <nav className="mb-5 flex flex-wrap gap-1.5" aria-label="Filtrar por tipo">
        <Link href={`/projetos${encerrados ? "?ver=todos" : ""}`} aria-current={!tipo ? "page" : undefined} className={`btn btn-sm ${!tipo ? "btn-acao" : "btn-linha"}`}>
          Todos
        </Link>
        {TIPOS_PROJETO.map((t) => (
          <Link key={t.id} href={`/projetos?tipo=${t.id}${encerrados ? "&ver=todos" : ""}`} aria-current={tipo === t.id ? "page" : undefined} className={`btn btn-sm ${tipo === t.id ? "btn-acao" : "btn-linha"}`}>
            {t.nome}
          </Link>
        ))}
        <Link href={`/projetos?${tipo ? `tipo=${tipo}&` : ""}${encerrados ? "" : "ver=todos"}`} className="btn btn-fantasma btn-sm">
          {encerrados ? "Esconder encerrados" : "Mostrar encerrados"}
        </Link>
      </nav>

      {lista.length ? (
        <ul className="escalonado grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((p) => {
            const s = situacao(p);
            const sp = statusProjeto(p.status);
            const dom = p.dominioVenceEm ? diasAte(p.dominioVenceEm) : null;
            return (
              <li key={p.id}>
                <Link href={`/projetos/${p.id}`} className={`caixa caixa-viva flex h-full flex-col gap-3 p-5 ${s.nome === "Fora do ar" ? "border-erro/50" : ""}`}>
                  <span className="flex items-start gap-3">
                    <span className="icone-chip icone-chip-sm">
                      <Icone nome={ICONE_TIPO[p.tipo] ?? "projetos"} className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="display block truncate text-[16px]">{p.nome}</span>
                      <span className="block truncate text-[13px] text-tinta-3">
                        {p.cliente.nome} · {nomeTipo(p.tipo)}
                      </span>
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className={`selo ${s.cor}`}>
                      <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${s.ponto}`} />
                      {s.nome}
                    </span>
                    <span className={`selo ${sp.cor}`}>{sp.nome}</span>
                    {dom !== null && dom <= 30 && <span className={`selo ${dom < 0 ? "selo-erro" : "selo-alerta"}`}>{dom < 0 ? "domínio vencido" : `domínio: ${dom} d`}</span>}
                  </span>
                  <span className="mt-auto flex items-center justify-between gap-3 border-t border-linha pt-3 text-[12px] text-tinta-3">
                    <span className="truncate">{p.url ? p.url.replace(/^https?:\/\//, "") : "sem endereço"}</span>
                    <span className="num shrink-0">{p.monitorar && p.checadoEm ? `${p.ultimoMs ? `${p.ultimoMs} ms · ` : ""}${quando(p.checadoEm)}` : ""}</span>
                  </span>
                  {p.situacao === "FORA" && p.ultimoErro && <span className="text-[13px] text-erro">{p.ultimoErro}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio icone="projetos" titulo="Nenhum projeto" texto="Cadastre os sites, automações e sistemas que você entregou para acompanhar se estão no ar." />
      )}
    </>
  );
}
