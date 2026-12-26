import Link from "next/link";

import { LinhaPrecisa, TopoPagina } from "@/components/planner/blocos";
import { BotaoFeito } from "@/components/planner/botoes";
import { carregarCentral } from "@/lib/central";
import { IDS_MOTIVO, type Motivo, MOTIVOS } from "@/lib/central-tipos";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Precisa de mim" };
export const dynamic = "force-dynamic";

const COR: Record<Motivo, string> = { APROVAR: "broto", LOGIN: "ceu", RESPONDER: "lavanda", FAZER_A_MAO: "mel" };

/** Precisa de mim (v4): o que a equipe pediu para a dona, agrupado por motivo. */
export default async function Precisa({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  await exigirUsuario();
  const sp = await searchParams;
  const motivo = IDS_MOTIVO.includes(sp.motivo as Motivo) ? (sp.motivo as Motivo) : null;
  const c = await carregarCentral();
  // "de onde veio": demanda ligada a um item da Entrada vem da Entrada
  const daEntrada = new Set(
    (await db.entrada.findMany({ where: { demandaId: { in: c.precisa.map((d) => d.id) } }, select: { demandaId: true } })).map((e) => e.demandaId),
  );
  const itens = c.precisa.map((d) => ({ ...d, entradas: daEntrada.has(d.id) ? [1] : [] }));
  const grupos = MOTIVOS.filter((m) => !motivo || m.id === motivo)
    .map((m) => ({ ...m, itens: itens.filter((d) => d.motivo === m.id) }))
    .filter((g) => g.itens.length);

  return (
    <>
      <TopoPagina
        titulo={
          <>
            Precisa de <em>mim</em>
          </>
        }
        sub="O que a equipe pediu para você: aprovar, entrar numa conta, responder ou fazer à mão. Ao marcar Feito, quem pediu continua."
      />
      <nav className="pl-entra mb-5 flex flex-wrap gap-2" style={{ ["--i" as string]: 1 }} aria-label="Filtrar por motivo">
        <Link href="/precisa" className="chip-filtro" aria-current={!motivo}>
          Todas <span className="pl-num text-[12px]">{itens.length}</span>
        </Link>
        {MOTIVOS.map((m) => (
          <Link key={m.id} href={`/precisa?motivo=${m.id}`} className="chip-filtro" aria-current={motivo === m.id}>
            {m.nome} <span className="pl-num text-[12px]">{itens.filter((d) => d.motivo === m.id).length}</span>
          </Link>
        ))}
      </nav>

      {grupos.length === 0 ? (
        <section className="pl-card pl-entra" style={{ ["--i" as string]: 2 }}>
          <p className="pl-vazio">Nada esperando você{motivo ? ` em ${MOTIVOS.find((m) => m.id === motivo)?.nome}` : ""}. A equipe segue sozinha.</p>
        </section>
      ) : (
        <div className="pl-grid">
          {grupos.map((g, i) => (
            <section key={g.id} className={`pl-card ${grupos.length === 1 ? "pl-s12" : "pl-s6"} pl-entra`} style={{ ["--i" as string]: i + 2 }} aria-labelledby={`pl-mot-${g.id}`}>
              <div className="pl-card-h">
                <span className="pl-ci" style={{ background: `var(--${COR[g.id]}-bg)`, color: `var(--${COR[g.id]}-ink)` }} aria-hidden>
                  <span className="pl-serif" style={{ fontSize: 20 }}>
                    {g.itens.length}
                  </span>
                </span>
                <div>
                  <h2 id={`pl-mot-${g.id}`}>{g.nome}</h2>
                  <div className="pl-muted" style={{ fontSize: 13 }}>
                    {g.texto}
                  </div>
                </div>
              </div>
              {g.itens.map((d) => (
                <LinhaPrecisa key={d.id} d={d} motivo={false} acoes={<BotaoFeito id={d.id} titulo={d.titulo} />} />
              ))}
            </section>
          ))}
        </div>
      )}
      <p className="pl-muted mt-5 text-[13.5px]">Entra aqui toda demanda aberta com você de responsável que um agente criou. As que você mesma criou ficam nas áreas e em Demandas.</p>
    </>
  );
}
