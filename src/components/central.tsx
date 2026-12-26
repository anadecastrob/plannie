import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { mudarSituacao } from "@/acoes/demandas";
import { Enviar } from "@/components/cliente";
import { Icone, type NomeIcone } from "@/components/icones";
import { RostoAgente } from "@/components/planner/rosto-agente";
import { quando } from "@/components/ui";
import type { DemandaCentral, LinhaEquipe } from "@/lib/central";
import { AREAS, corArea, MOTIVOS, type Motivo, nomeArea, nomeMotivo, situacaoEntrada } from "@/lib/central-tipos";
import { FUSO } from "@/lib/datas";


export function Ponto({ area, tamanho = 9 }: { area: string | null | undefined; tamanho?: number }) {
  return <span className="ponto-area" style={{ background: corArea(area), width: tamanho, height: tamanho }} aria-hidden />;
}

/** Título de seção no V3: ícone, título pesado e um rótulo mono à direita. */
export function TituloBloco({ icone, titulo, rotulo, acao }: { icone: NomeIcone; titulo: ReactNode; rotulo?: ReactNode; acao?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2.5 text-[22px] leading-none tracking-[-0.035em] sm:text-[24px]">
        <Icone nome={icone} className="h-[22px] w-[22px]" strokeWidth={2} />
        {titulo}
      </h2>
      {acao ?? (rotulo ? <span className="rotulo-mono">{rotulo}</span> : null)}
    </header>
  );
}

export function LinkSeta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-acao hover:underline">
      {children}
      <ArrowRight className="h-4 w-4" />
    </Link>
  );
}

/** Data por extenso no topo: "SÁBADO · 6 DE DEZEMBRO". */
export function DataDeHoje() {
  const agora = new Date();
  const semana = agora.toLocaleDateString("pt-BR", { weekday: "long", timeZone: FUSO });
  const dia = agora.toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: FUSO });
  return (
    <p className="rotulo-mono">
      {semana.replace("-feira", "")} · {dia}
    </p>
  );
}

// ------------------------------------------------------------ precisa de mim

export function BlocoPrecisa({ itens, motivo, base = "/", limite, resumo = true }: { itens: DemandaCentral[]; motivo?: Motivo | null; base?: string; limite?: number; resumo?: boolean }) {
  const lista = motivo ? itens.filter((d) => d.motivo === motivo) : itens;
  const mostrar = limite ? lista.slice(0, limite) : lista;
  const href = (m?: Motivo) => (m ? `${base}?motivo=${m}` : base);
  return (
    <section className="bloco-precisa overflow-hidden">
      <div className="px-5 pb-4 pt-6 sm:px-7">
        <TituloBloco icone="precisa" titulo="Precisa de mim" rotulo={`${itens.length} ${itens.length === 1 ? "coisa esperando" : "coisas esperando"} você`} />
        {resumo && <p className="mt-2 text-[15px] text-tinta-2">Resolvendo cada uma, a equipe continua sozinha.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={href()} className="chip-filtro" aria-current={!motivo}>
            Todas <span className="num text-[12px]">{itens.length}</span>
          </Link>
          {MOTIVOS.map((m) => {
            const n = itens.filter((d) => d.motivo === m.id).length;
            return (
              <Link key={m.id} href={href(m.id)} className="chip-filtro" aria-current={motivo === m.id}>
                {m.nome} <span className="num text-[12px]">{n}</span>
              </Link>
            );
          })}
        </div>
      </div>
      {mostrar.length === 0 ? (
        <p className="border-t border-linha px-5 py-6 text-[15px] text-tinta-2 sm:px-7">Nada esperando você{motivo ? ` em ${nomeMotivo(motivo)}` : ""}. A equipe segue sozinha.</p>
      ) : (
        <ul>
          {mostrar.map((d) => (
            <LinhaPrecisa key={d.id} d={d} />
          ))}
        </ul>
      )}
      {limite && lista.length > limite && (
        <div className="border-t border-linha px-5 py-3.5 sm:px-7">
          <Link href="/precisa" className="text-[14px] font-semibold text-acao hover:underline">
            Ver as {lista.length} →
          </Link>
        </div>
      )}
    </section>
  );
}

function LinhaPrecisa({ d }: { d: DemandaCentral }) {
  const externo = d.linkFinal && /^https?:\/\//.test(d.linkFinal);
  return (
    <li className="flex flex-col gap-3 border-t border-linha px-5 py-4 sm:flex-row sm:items-center sm:gap-5 sm:px-7">
      <span className={`etiqueta-motivo mot-${d.motivo} self-start sm:self-center`}>
        {nomeMotivo(d.motivo)}
      </span>
      <div className="min-w-0 flex-1">
        <Link href={`/demandas/${d.id}`} className="block text-[16px] font-semibold leading-snug hover:underline">
          {d.titulo}
        </Link>
        {d.fazer && <p className="mt-1 text-[14px] text-tinta-2">{d.fazer}</p>}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13.5px] text-tinta-3">
          <span>
            {d.criadaPor} pediu {quando(d.criadoEm)}
          </span>
          {d.areaFinal && (
            <span className="inline-flex items-center gap-1.5">
              <Ponto area={d.areaFinal} tamanho={7} /> {nomeArea(d.areaFinal)}
              {d.frenteFinal ? ` · ${d.frenteFinal}` : ""}
            </span>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <form action={mudarSituacao.bind(null, d.id, "FEITA")}>
          <Enviar className="btn btn-linha btn-sm" pendente="…">
            Feito
          </Enviar>
        </form>
        {externo ? (
          <a href={d.linkFinal!} target="_blank" rel="noreferrer" className="btn btn-acao btn-sm">
            Abrir <ArrowUpRight className="h-4 w-4" />
          </a>
        ) : (
          <Link href={d.linkFinal || `/demandas/${d.id}`} className="btn btn-acao btn-sm">
            Abrir <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </li>
  );
}

// ------------------------------------------------------------------ meu dia

export type ItemDia = { chave: string; hora: string; titulo: string; sub: string; href: string; area: string | null };

export function MeuDia({ itens }: { itens: ItemDia[] }) {
  const d = new Date().toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short", timeZone: FUSO }).replace(/\./g, "").replace(",", " ·");
  return (
    <section className="caixa h-full p-5 sm:p-6">
      <TituloBloco icone="agenda" titulo="Meu dia" rotulo={d} />
      {itens.length === 0 ? (
        <p className="mt-5 text-[14.5px] text-tinta-3">Nada marcado para hoje. Posts agendados e tarefas com prazo aparecem aqui.</p>
      ) : (
        <ol className="relative mt-5 flex flex-col gap-4">
          <span aria-hidden className="absolute bottom-2 left-[71px] top-2 w-px bg-linha" />
          {itens.map((i) => (
            <li key={i.chave} className="grid grid-cols-[58px_14px_1fr] items-start gap-x-2">
              <span className={`num pt-0.5 text-[13.5px] ${i.hora === "Atraso" ? "text-erro" : "text-tinta-2"}`}>{i.hora}</span>
              <span className="relative z-10 mt-[7px] grid place-items-center">
                <span className="ponto-area" style={{ background: i.area ? corArea(i.area) : "var(--mineral)", width: 8, height: 8 }} />
              </span>
              <Link href={i.href} className="min-w-0 hover:underline">
                <span className="block text-[15px] font-semibold leading-snug">{i.titulo}</span>
                <span className="block text-[13.5px] text-tinta-3">{i.sub}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// --------------------------------------------------------------- área (cartão)

const slugDe = (id: string) => AREAS.find((x) => x.id === id)?.slug ?? encodeURIComponent(id.toLowerCase());

export function CartaoArea({ a, extra }: { a: { id: string; nome: string; cor: string; abertas: number; precisa: number; atrasadas: number; proximas: DemandaCentral[] }; extra?: ReactNode }) {
  return (
    <section className="caixa relative flex flex-col p-5 pt-6 sm:p-6 sm:pt-7">
      <span className="trilho-area" style={{ background: a.cor }} aria-hidden />
      <header className="flex items-center justify-between">
        <h2 className="flex items-center gap-2.5 text-[24px] tracking-[-0.035em]">
          <Ponto area={a.id} tamanho={11} />
          {a.nome}
        </h2>
        <LinkSeta href={`/area/${slugDe(a.id)}`}>Abrir</LinkSeta>
      </header>
      <div className="mt-4 flex gap-8">
        <Numero n={a.abertas} rotulo="abertas" />
        <Numero n={a.precisa} rotulo="esperam você" />
        {a.atrasadas > 0 && <Numero n={a.atrasadas} rotulo="atrasadas" cor="text-erro" />}
      </div>
      {extra}
      <ul className="mt-4 flex flex-col">
        {a.proximas.length === 0 ? (
          <li className="border-t border-linha py-3 text-[14px] text-tinta-3">Nada aberto aqui.</li>
        ) : (
          a.proximas.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 border-t border-linha py-2.5">
              <Link href={`/demandas/${d.id}`} className="min-w-0 truncate text-[14.5px] hover:underline">
                {d.titulo}
              </Link>
              <span className="num shrink-0 text-[12.5px] text-tinta-3">{d.prazo ? d.prazo.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" }) : "—"}</span>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

function Numero({ n, rotulo, cor = "" }: { n: number; rotulo: string; cor?: string }) {
  return (
    <div>
      <p className={`text-[44px] font-extrabold leading-none tracking-[-0.045em] tabular-nums ${cor}`}>{n}</p>
      <p className="rotulo-mono mt-2">{rotulo}</p>
    </div>
  );
}

// ------------------------------------------------------------- equipe agora

const SELO_ESTADO: Record<LinhaEquipe["estado"], { nome: string; fundo: string; cor: string }> = {
  fazendo: { nome: "fazendo", fundo: "var(--info-suave)", cor: "var(--acao)" },
  esperando: { nome: "esperando", fundo: "var(--erro-suave)", cor: "var(--erro)" },
  entregou: { nome: "entregou", fundo: "var(--ok-suave)", cor: "var(--ok)" },
  "na fila": { nome: "na fila", fundo: "var(--rebaixo)", cor: "var(--tinta-2)" },
  livre: { nome: "livre", fundo: "var(--rebaixo)", cor: "var(--tinta-3)" },
};

/** Rostinho desenhado de cada agente (identidade Linha). */
export function AvatarAgente({ nome, tamanho = 34 }: { nome: string; tamanho?: number }) {
  return <RostoAgente nome={nome} tamanho={tamanho} />;
}

export function EquipeAgora({ linhas, colunas = 2 }: { linhas: LinhaEquipe[]; colunas?: 1 | 2 }) {
  const trabalhando = linhas.filter((l) => l.estado === "fazendo").length;
  const esperando = linhas.reduce((s, l) => s + l.esperandoAna, 0);
  return (
    <section className="caixa h-full p-5 sm:p-6">
      <TituloBloco icone="usuarios" titulo="Equipe agora" rotulo={`${trabalhando} trabalhando · ${esperando} esperando você`} />
      <ul className={`mt-5 grid gap-x-8 gap-y-4 ${colunas === 2 ? "sm:grid-cols-2" : ""}`}>
        {linhas.map((l) => {
          const s = SELO_ESTADO[l.estado];
          return (
            <li key={l.nome} className="flex items-start gap-3">
              <AvatarAgente nome={l.nome} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15.5px] font-semibold">{l.nome}</span>
                  <span className="num rounded-[6px] px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em]" style={{ background: s.fundo, color: s.cor }}>
                    {s.nome}
                  </span>
                </div>
                <p className="truncate text-[14px] text-tinta-3">{l.item ?? "Livre"}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------ entrada

export type ItemEntrada = {
  id: string;
  texto: string | null;
  area: string | null;
  situacao: string;
  resultado: string | null;
  arquivoNome: string | null;
  arquivoTipo: string | null;
  criadoEm: Date;
  demanda: { id: string; titulo: string } | null;
};

export function IconeEntrada({ e }: { e: ItemEntrada }) {
  if (e.arquivoTipo?.startsWith("image/"))
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/v1/entradas/${e.id}/arquivo`} alt="" className="h-12 w-12 shrink-0 rounded-[10px] border border-linha object-cover" />;
  const nome: NomeIcone = e.arquivoNome ? "anexo" : /^https?:\/\//.test(e.texto ?? "") ? "link" : "mensagem";
  return (
    <span className="icone-chip h-12 w-12">
      <Icone nome={nome} className="h-5 w-5" />
    </span>
  );
}

export function SeloSituacao({ s }: { s: string }) {
  const x = situacaoEntrada(s);
  const cores: Record<string, { fundo: string; cor: string }> = {
    NOVA: { fundo: "var(--rebaixo)", cor: "var(--tinta)" },
    EM_TRIAGEM: { fundo: "var(--info-suave)", cor: "var(--acao)" },
    VIROU_TAREFA: { fundo: "var(--ok-suave)", cor: "var(--ok)" },
    VIROU_NOTA: { fundo: "var(--ok-suave)", cor: "var(--ok)" },
    ARQUIVADA: { fundo: "var(--rebaixo)", cor: "var(--tinta-3)" },
  };
  const c = cores[x.id];
  return (
    <span className="num shrink-0 rounded-[6px] px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em]" style={{ background: c.fundo, color: c.cor }}>
      {x.nome}
    </span>
  );
}

export function subEntrada(e: ItemEntrada) {
  if (e.demanda) return `virou tarefa: ${e.demanda.titulo}`;
  if (e.resultado) return e.resultado;
  return [e.area ? nomeArea(e.area) : "sem área ainda", quando(e.criadoEm)].join(" · ");
}

export function ListaEntrada({ itens, novas }: { itens: ItemEntrada[]; novas: number }) {
  return (
    <section className="caixa h-full p-5 sm:p-6">
      <TituloBloco icone="entrada" titulo="Entrada" acao={<LinkSeta href="/entrada">Ver triagem</LinkSeta>} />
      <p className="mt-2 text-[14.5px] text-tinta-3">
        Nada vira tarefa sem o seu OK. {novas ? `${novas} ${novas === 1 ? "item espera" : "itens esperam"} triagem.` : "Tudo triado."}
      </p>
      <ul className="mt-3">
        {itens.length === 0 ? (
          <li className="border-t border-linha py-4 text-[14px] text-tinta-3">Vazia. Use o campo do topo para mandar uma frase, um link ou a foto do caderno.</li>
        ) : (
          itens.slice(0, 5).map((e) => (
            <li key={e.id} className="flex items-center gap-3 border-t border-linha py-3">
              <IconeEntrada e={e} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{e.texto || e.arquivoNome}</p>
                <p className="truncate text-[13.5px] text-tinta-3">{subEntrada(e)}</p>
              </div>
              <SeloSituacao s={e.situacao} />
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

// ------------------------------------------------------- conteúdo da semana

export function SemanaConteudo({ dias }: { dias: { dia: string; redes: string[] }[] }) {
  return (
    <section className="caixa p-5 sm:p-6">
      <TituloBloco icone="conteudo" titulo="Próximos 7 dias de conteúdo" acao={<LinkSeta href="/conteudo">Calendário</LinkSeta>} />
      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {dias.map((d, i) => {
          const dt = new Date(`${d.dia}T12:00:00Z`);
          const sem = dt.toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");
          return (
            <div key={d.dia} className={`min-h-[86px] rounded-[14px] p-3 ${i === 0 ? "bg-acao text-acao-texto" : "bg-rebaixo"}`}>
              <div className={`num flex justify-between text-[13px] ${i === 0 ? "opacity-85" : "text-tinta-3"}`}>
                <span>{sem}</span>
                <span>{dt.getUTCDate()}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {d.redes.length === 0 ? (
                  <span className={`text-[12px] ${i === 0 ? "opacity-70" : "text-tinta-3"}`}>—</span>
                ) : (
                  d.redes.map((r) => (
                    <span key={r} className={`num rounded-[6px] px-1.5 py-0.5 text-[11.5px] font-semibold ${i === 0 ? "bg-black/15" : "bg-superficie"}`}>
                      {r}
                    </span>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
