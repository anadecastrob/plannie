import Link from "next/link";

import { Calendario } from "@/components/planner/calendario";
import { TopoPagina } from "@/components/planner/blocos";
import { IDS_AREA, nomeArea } from "@/lib/central-tipos";
import { competenciaDe, ehCompetencia, isoDia, mesAno, somarMeses } from "@/lib/datas";
import { eventosEntre, semData } from "@/lib/planner";
import { somarDiasIso } from "@/lib/planner-tipos";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Calendário" };
export const dynamic = "force-dynamic";

const AREAS = IDS_AREA;
const ehIso = (v?: string): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
/** Domingo da semana do dia (a semana começa no domingo, como no desenho). */
const domingo = (iso: string) => somarDiasIso(iso, -new Date(`${iso}T12:00:00Z`).getUTCDay());
const curtoDia = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");

/** Calendário (v4): prazos, posts e contas no mês ou na semana; tarefas mudam de dia arrastando. */
export default async function PaginaCalendario({ searchParams }: { searchParams: Promise<{ mes?: string; semana?: string; area?: string }> }) {
  await exigirUsuario();
  const sp = await searchParams;
  const hoje = isoDia();
  const area = AREAS.find((a) => a === sp.area) ?? null;
  const ehSemana = sp.semana !== undefined;
  const qa = area ? `&area=${area}` : "";

  let dias: { iso: string; n: number; fora: boolean }[];
  let titulo: string;
  let ant: string;
  let prox: string;
  let agora: string;
  let outroModo: string;

  if (ehSemana) {
    const ini = domingo(ehIso(sp.semana) ? sp.semana : hoje);
    dias = Array.from({ length: 7 }, (_, i) => {
      const iso = somarDiasIso(ini, i);
      return { iso, n: Number(iso.slice(8)), fora: false };
    });
    const fim = dias[6].iso;
    titulo = `${curtoDia(ini)} a ${curtoDia(fim)}`;
    ant = `/calendario?semana=${somarDiasIso(ini, -7)}${qa}`;
    prox = `/calendario?semana=${somarDiasIso(ini, 7)}${qa}`;
    agora = `/calendario?semana=${hoje}${qa}`;
    outroModo = `/calendario?mes=${ini.slice(0, 7)}${qa}`;
  } else {
    const comp = ehCompetencia(sp.mes) ? sp.mes : competenciaDe();
    const primeiro = `${comp}-01`;
    const ini = domingo(primeiro);
    const proxMes = `${somarMeses(comp, 1)}-01`;
    const total = Math.ceil(((Date.parse(`${proxMes}T12:00:00Z`) - Date.parse(`${ini}T12:00:00Z`)) / 86400000) / 7) * 7;
    dias = Array.from({ length: total }, (_, i) => {
      const iso = somarDiasIso(ini, i);
      return { iso, n: Number(iso.slice(8)), fora: iso.slice(0, 7) !== comp };
    });
    titulo = mesAno(comp);
    ant = `/calendario?mes=${somarMeses(comp, -1)}${qa}`;
    prox = `/calendario?mes=${somarMeses(comp, 1)}${qa}`;
    agora = `/calendario${area ? `?area=${area}` : ""}`;
    const semanaRef = comp === competenciaDe() ? hoje : primeiro;
    outroModo = `/calendario?semana=${semanaRef}${qa}`;
  }

  const [todos, soltas] = await Promise.all([eventosEntre(dias[0].iso, dias[dias.length - 1].iso), semData(area)]);
  const eventos = [...(area ? todos.filter((e) => e.area === area) : todos), ...soltas];
  const abertas = eventos.filter((e) => e.tipo === "tarefa" && !e.feito && e.dia).length;
  const atrasadas = eventos.filter((e) => e.atrasado).length;
  const base = ehSemana ? `/calendario?semana=${dias[0].iso}` : `/calendario?mes=${dias.find((d) => !d.fora)!.iso.slice(0, 7)}`;

  return (
    <>
      <TopoPagina
        titulo={
          <>
            Calen<em>dário</em>
          </>
        }
        sub={`${abertas} ${abertas === 1 ? "tarefa aberta" : "tarefas abertas"}${atrasadas ? ` · ${atrasadas} atrasada(s)` : ""}. Arraste uma tarefa para outro dia para mudar o prazo.`}
        direita={
          <>
            <div className="pl-seg" role="group" aria-label="Ver por">
              <Link href={ehSemana ? outroModo : base + qa} aria-current={!ehSemana ? "page" : undefined}>
                Mês
              </Link>
              <Link href={ehSemana ? base + qa : outroModo} aria-current={ehSemana ? "page" : undefined}>
                Semana
              </Link>
            </div>
            <div className="flex items-center gap-1.5">
              <Link href={ant} className="pl-go" aria-label={ehSemana ? "Semana anterior" : "Mês anterior"}>
                ←
              </Link>
              <span className="min-w-[150px] text-center text-[14px] font-semibold">{titulo}</span>
              <Link href={prox} className="pl-go" aria-label={ehSemana ? "Próxima semana" : "Próximo mês"}>
                →
              </Link>
              <Link href={agora} className="btn btn-fantasma btn-sm">
                Hoje
              </Link>
            </div>
          </>
        }
      />
      <div className="pl-entra mb-4 flex flex-wrap items-center justify-between gap-3" style={{ ["--i" as string]: 1 }}>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Área">
          <Link href={base} className="chip-filtro" aria-current={!area ? "true" : undefined}>
            Tudo
          </Link>
          {AREAS.map((a) => (
            <Link key={a} href={`${base}&area=${a}`} className="chip-filtro" aria-current={area === a ? "true" : undefined}>
              {nomeArea(a)}
            </Link>
          ))}
        </div>
        <div className="pl-legend">
          <span>
            <i style={{ background: "var(--lavanda-bg)" }} />
            Tarefa
          </span>
          <span>
            <i style={{ background: "var(--ceu-bg)" }} />
            Post
          </span>
          <span>
            <i style={{ background: "var(--mel-bg)" }} />
            Conta
          </span>
          <span>
            <i style={{ background: "var(--coral-bg)" }} />
            Atrasado
          </span>
        </div>
      </div>
      <Calendario key={`${dias[0].iso}-${area ?? ""}`} dias={dias} eventos={eventos} hoje={hoje} semana={ehSemana} />
    </>
  );
}
