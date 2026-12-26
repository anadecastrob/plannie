import Link from "next/link";

import { apagarRecorrente, pausarRecorrente } from "@/acoes/demandas";
import { Confirmar, Enviar } from "@/components/cliente";
import { FormRecorrente } from "@/components/demandas";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Cabecalho, Vazio } from "@/components/ui";
import { dataCurta } from "@/lib/datas";
import { db } from "@/lib/db";
import { opcoesDemandas, proximaOcorrencia } from "@/lib/demandas";
import { prioridade, quandoRepete } from "@/lib/rotulos";

export const metadata = { title: "Demandas recorrentes" };

export default async function Recorrentes() {
  const [lista, op] = await Promise.all([
    db.demandaRecorrente.findMany({
      orderBy: [{ ativa: "desc" }, { titulo: "asc" }],
      include: { cliente: { select: { id: true, nome: true } }, projeto: { select: { nome: true } }, _count: { select: { demandas: true } } },
    }),
    opcoesDemandas(),
  ]);
  return (
    <>
      <Cabecalho
        voltar={{ href: "/demandas", texto: "Demandas" }}
        titulo="Recorrentes"
        sub="Entregas que se repetem. A demanda aparece sozinha alguns dias antes do prazo, com o responsável e o cliente."
        acoes={
          <Gaveta rotulo="Nova recorrente" icone="repetir" titulo="Nova demanda recorrente">
            <FormRecorrente op={op} />
          </Gaveta>
        }
      />
      {lista.length ? (
        <ul className="caixa escalonado divide-y divide-linha">
          {lista.map((r) => {
            const pr = prioridade(r.prioridade);
            return (
              <li key={r.id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 ${r.ativa ? "" : "opacity-60"}`}>
                <span className="icone-chip icone-chip-sm">
                  <Icone nome="repetir" className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 basis-[240px]">
                  <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                    {r.titulo}
                    {pr.peso >= 2 && <span className={`selo ${pr.cor}`}>{pr.nome}</span>}
                    {!r.ativa && <span className="selo">pausada</span>}
                  </p>
                  <p className="text-[13px] text-tinta-3">
                    {[quandoRepete(r), r.cliente?.nome ?? "Do studio", r.projeto?.nome, r.responsavel, r.ativa ? `próxima ${dataCurta(proximaOcorrencia(r))}` : null, `${r._count.demandas} criada(s)`].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Gaveta rotulo="Editar" icone={null} botao="btn btn-fantasma btn-sm" titulo="Editar recorrência" descricao="Vale para as próximas; as já criadas não mudam.">
                    <FormRecorrente r={r} op={op} />
                  </Gaveta>
                  <form action={pausarRecorrente.bind(null, r.id, !r.ativa)}>
                    <Enviar className="btn btn-linha btn-sm">{r.ativa ? "Pausar" : "Reativar"}</Enviar>
                  </form>
                  <form action={apagarRecorrente.bind(null, r.id)}>
                    <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Apagar? As já criadas ficam.">
                      Apagar
                    </Confirmar>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio icone="repetir" titulo="Nenhuma recorrente" texto={<>Ex.: &quot;Posts da semana&quot; toda sexta para um cliente de social media, ou &quot;Atualizar plugins&quot; todo dia 10. <Link href="/demandas" className="link">Voltar às demandas</Link></>} />
      )}
    </>
  );
}
