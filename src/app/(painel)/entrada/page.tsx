import Link from "next/link";

import type { Prisma } from "@/generated/prisma/client";
import { apagarEntrada, mudarEntrada, virarTarefa } from "@/acoes/central";
import { Captura } from "@/components/captura";
import { IconeEntrada, SeloSituacao, subEntrada } from "@/components/central";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Cabecalho, dataHora, Vazio } from "@/components/ui";
import { SEM_ARQUIVO } from "@/lib/central";
import { AREAS, EQUIPE, SITUACOES_ENTRADA } from "@/lib/central-tipos";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Entrada" };
export const dynamic = "force-dynamic";

const ABAS: { id: string; nome: string; onde: Prisma.EntradaWhereInput }[] = [
  { id: "abertas", nome: "Para triar", onde: { situacao: { in: ["NOVA", "EM_TRIAGEM"] } } },
  { id: "feitas", nome: "Já triadas", onde: { situacao: { in: ["VIROU_TAREFA", "VIROU_NOTA"] } } },
  { id: "arquivadas", nome: "Arquivadas", onde: { situacao: "ARQUIVADA" } },
];

export default async function Entrada({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  await exigirUsuario();
  const sp = await searchParams;
  const aba = ABAS.find((a) => a.id === sp.aba) ?? ABAS[0];
  const [itens, contagem] = await Promise.all([
    db.entrada.findMany({ where: aba.onde, orderBy: { criadoEm: "desc" }, take: 100, select: SEM_ARQUIVO }),
    Promise.all(ABAS.map((a) => db.entrada.count({ where: a.onde }))),
  ]);
  return (
    <>
      <Cabecalho
        sobre="Central"
        titulo="Entrada"
        sub="Tudo que você sobe vem para cá: frase, link, foto do caderno ou arquivo. A equipe lê, propõe o que cada item vira e nada vira tarefa sem o seu OK."
      />
      <div className="mb-6">
        <Captura />
      </div>
      <nav className="mb-5 flex flex-wrap gap-2" aria-label="Situação">
        {ABAS.map((a, i) => (
          <Link key={a.id} href={`/entrada?aba=${a.id}`} className={`btn btn-sm ${a.id === aba.id ? "btn-acao" : "btn-linha"}`}>
            {a.nome} <span className="num opacity-80">{contagem[i]}</span>
          </Link>
        ))}
      </nav>
      {itens.length === 0 ? (
        <Vazio titulo="Nada aqui" texto={aba.id === "abertas" ? "Tudo triado. Mande o que anotou pelo campo acima." : "Nenhum item nesta lista."} />
      ) : (
        <ul className="flex flex-col gap-3">
          {itens.map((e) => (
            <li key={e.id} className="caixa p-4 sm:p-5">
              <div className="flex items-start gap-4">
                {e.arquivoNome ? (
                  <a href={`/api/v1/entradas/${e.id}/arquivo`} target="_blank" rel="noreferrer" title="Abrir o arquivo">
                    <IconeEntrada e={e} />
                  </a>
                ) : (
                  <IconeEntrada e={e} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="whitespace-pre-wrap break-words text-[15.5px] font-semibold">
                      {e.texto && /^https?:\/\/\S+$/.test(e.texto) ? (
                        <a href={e.texto} target="_blank" rel="noreferrer" className="text-acao underline">
                          {e.texto}
                        </a>
                      ) : (
                        e.texto || e.arquivoNome
                      )}
                    </p>
                    <SeloSituacao s={e.situacao} />
                  </div>
                  <p className="mt-1 text-[13px] text-tinta-3">
                    {subEntrada(e)} · {e.criadaPor} em {dataHora(e.criadoEm)}
                    {e.triadaPor ? ` · triada por ${e.triadaPor}` : ""}
                  </p>
                  {e.demanda && (
                    <Link href={`/demandas/${e.demanda.id}`} className="mt-2 inline-block text-[13.5px] font-semibold text-acao hover:underline">
                      Abrir a tarefa →
                    </Link>
                  )}
                  {aba.id === "abertas" && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-[13.5px] font-semibold text-acao">Triar</summary>
                      <Form acao={virarTarefa.bind(null, e.id)} className="mt-3 grid gap-2 sm:grid-cols-[1fr_150px_150px_auto]">
                        <input name="titulo" defaultValue={(e.texto ?? e.arquivoNome ?? "").slice(0, 160)} className="campo" aria-label="Título da tarefa" />
                        <select name="area" defaultValue={e.area ?? ""} className="campo" aria-label="Área">
                          <option value="">Sem área</option>
                          {AREAS.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.nome}
                            </option>
                          ))}
                        </select>
                        <select name="responsavel" defaultValue="" className="campo" aria-label="Com quem fica">
                          <option value="">Comigo</option>
                          {EQUIPE.map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                        <Enviar className="btn btn-acao" pendente="…">
                          Virar tarefa
                        </Enviar>
                      </Form>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {SITUACOES_ENTRADA.filter((s) => s.id === "VIROU_NOTA" || s.id === "ARQUIVADA" || (s.id === "EM_TRIAGEM" && e.situacao === "NOVA")).map((s) => (
                          <form key={s.id} action={mudarEntrada.bind(null, e.id, s.id)}>
                            <Enviar className="btn btn-linha btn-sm" pendente="…">
                              {s.id === "VIROU_NOTA" ? "Virou nota" : s.id === "ARQUIVADA" ? "Arquivar" : "Em triagem"}
                            </Enviar>
                          </form>
                        ))}
                        <form action={apagarEntrada.bind(null, e.id)}>
                          <Confirmar>Apagar</Confirmar>
                        </form>
                      </div>
                    </details>
                  )}
                  {aba.id !== "abertas" && (
                    <form action={mudarEntrada.bind(null, e.id, "NOVA")} className="mt-2">
                      <Enviar className="btn btn-fantasma btn-sm" pendente="…">
                        Voltar para a triagem
                      </Enviar>
                    </form>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
