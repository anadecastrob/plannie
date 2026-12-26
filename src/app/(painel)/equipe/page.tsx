import Link from "next/link";

import { AvatarAgente, EquipeAgora } from "@/components/central";
import { Cabecalho, quando } from "@/components/ui";
import { carregarCentral, mesmaPessoa } from "@/lib/central";
import { EQUIPE } from "@/lib/central-tipos";
import { statusDemanda } from "@/lib/rotulos";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Equipe agora" };
export const dynamic = "force-dynamic";

export default async function Equipe() {
  await exigirUsuario();
  const c = await carregarCentral();
  const comFila = EQUIPE.map((nome) => ({ nome, itens: c.abertas.filter((d) => mesmaPessoa(d.responsavel, nome)) })).filter((x) => x.itens.length);
  return (
    <>
      <Cabecalho sobre="Central" titulo="Equipe agora" sub={`O que cada agente está fazendo, esperando ou entregou hoje. ${c.feitasHoje} ${c.feitasHoje === 1 ? "entrega" : "entregas"} hoje.`} />
      <EquipeAgora linhas={c.equipe} />
      <h2 className="mb-3 mt-10 text-[22px] tracking-[-0.035em]">Fila de cada um</h2>
      {comFila.length === 0 ? (
        <p className="text-[14.5px] text-tinta-3">Nenhum agente com demanda aberta.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {comFila.map((x) => (
            <section key={x.nome} className="caixa p-5">
              <header className="mb-2 flex items-center gap-3">
                <AvatarAgente nome={x.nome} />
                <h3 className="text-[17px]">{x.nome}</h3>
                <span className="rotulo-mono ml-auto">{x.itens.length} abertas</span>
              </header>
              <ul>
                {x.itens.slice(0, 8).map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 border-t border-linha py-2.5">
                    <Link href={`/demandas/${d.id}`} className="min-w-0 truncate text-[14.5px] hover:underline">
                      {d.titulo}
                    </Link>
                    <span className="shrink-0 text-[12.5px] text-tinta-3">
                      {statusDemanda(d.status).nome} · {quando(d.atualizadoEm)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
