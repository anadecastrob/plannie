import Link from "next/link";

import { coletarAgora, editarCanal, novoCanal, registrarNumeros } from "@/acoes/marketing";
import { Enviar, Form } from "@/components/cliente";
import { Icone, type NomeIcone } from "@/components/icones";
import { Campo, quando } from "@/components/ui";
import { isoDia } from "@/lib/datas";
import { corNota, type DefMetrica, formatarMetrica, MARCAS, TIPOS_CANAL, tipoCanal } from "@/lib/marketing-tipos";

type Serie = { dia: string; valor: number }[];
export type MetricaResumo = DefMetrica & { atual: number | null; antes: number | null; desde: Date | null; variacao: { texto: string; bom: boolean } | null; serie: Serie };
export type CanalCartao = {
  id: string;
  tipo: string;
  tipoNome: string;
  icone: string;
  nome: string;
  endereco: string | null;
  marca: string;
  ativo: boolean;
  coleta: string | null;
  ultimaColetaEm: Date | null;
  ultimoErro: string | null;
  ultimoRegistro: Date | null;
  cliente: { id: string; nome: string } | null;
  metricas: MetricaResumo[];
  detalhes: { oportunidades?: { titulo: string; economia?: string }[] } | null;
};
type Opcao = { id: string; nome: string };
/** Sem _ nos seletores: no Tailwind o _ vira espaço (por isso value$=ANALYTICS). */
const CLASSE_EXTERNO: Record<string, string> = { GOOGLE_ANALYTICS: "so-ga", SEARCH_CONSOLE: "so-gsc", YOUTUBE: "so-yt" };

const dataSerie = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" }).replace(".", "");

// ------------------------------------------------------------ gráficos

/** Linha fina de uma métrica (uma série só: sem legenda; o título do cartão diz o que é). */
export function Linha({ serie, def, altura = 44, rotulo }: { serie: Serie; def: DefMetrica; altura?: number; rotulo: string }) {
  if (serie.length < 2) return <div style={{ height: altura }} className="flex items-end text-[12px] text-tinta-3">{serie.length ? "Mais um dia de dados e o gráfico aparece." : ""}</div>;
  const L = 300;
  const vals = serie.map((p) => p.valor);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const faixa = max - min || 1;
  const x = (i: number) => (i / (serie.length - 1)) * L;
  const y = (v: number) => 4 + (1 - (v - min) / faixa) * (altura - 8);
  const d = serie.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${L} ${altura}`} preserveAspectRatio="none" className="block w-full overflow-visible" style={{ height: altura }} role="img" aria-label={`${rotulo}: de ${formatarMetrica(vals[0], def.formato)} a ${formatarMetrica(vals[vals.length - 1], def.formato)}`}>
      <path d={d} fill="none" stroke="var(--serie-entrou)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {serie.map((p, i) => (
        <rect key={p.dia} x={x(i) - L / serie.length / 2} y={0} width={L / serie.length} height={altura} fill="transparent">
          <title>{`${dataSerie(p.dia)}: ${formatarMetrica(p.valor, def.formato)}`}</title>
        </rect>
      ))}
    </svg>
  );
}

function Valor({ m, grande = false }: { m: MetricaResumo; grande?: boolean }) {
  return (
    <span className={`num font-medium leading-none ${grande ? "text-[28px]" : "text-[17px]"} ${m.formato === "nota" ? corNota(m.atual) : ""}`}>
      {formatarMetrica(m.atual, m.formato)}
    </span>
  );
}

function Variacao({ m }: { m: MetricaResumo }) {
  if (!m.variacao) return null;
  return (
    <span className={`num text-[12px] font-semibold ${m.variacao.bom ? "text-ok" : "text-erro"}`} title={m.desde ? `Comparado com ${m.desde.toLocaleDateString("pt-BR", { timeZone: "UTC" })}` : undefined}>
      {m.variacao.bom ? "▲" : "▼"} {m.variacao.texto}
    </span>
  );
}

const periodoDe = (m: DefMetrica) => (m.modo === "estoque" ? "" : m.modo === "media" ? " · média 28 d" : " · 28 dias");

// ------------------------------------------------------------ cartão

export function CartaoCanal({ c, mostrarCliente = false }: { c: CanalCartao; mostrarCliente?: boolean }) {
  const comDado = c.metricas.filter((m) => m.atual !== null);
  const principal = comDado[0] ?? c.metricas[0];
  const outras = c.metricas.filter((m) => m !== principal && m.atual !== null).slice(0, 3);
  const melhorias = c.detalhes?.oportunidades?.length ?? 0;
  const situacao = c.ultimoErro
    ? { texto: "Erro na coleta", cor: "text-erro" }
    : c.coleta
      ? { texto: c.ultimaColetaEm ? `Automático · ${quando(c.ultimaColetaEm)}` : "Automático · aguardando", cor: "text-tinta-3" }
      : { texto: c.ultimoRegistro ? `Manual · último registro ${c.ultimoRegistro.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" })}` : "Manual · sem números ainda", cor: "text-tinta-3" };
  return (
    <li className={`caixa caixa-viva flex flex-col ${c.ativo ? "" : "opacity-60"}`}>
      <Link href={`/marketing/${c.id}`} className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className="icone-chip icone-chip-sm">
            <Icone nome={c.icone as NomeIcone} className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{c.nome}</p>
            <p className="truncate text-[12px] text-tinta-3">{[c.tipoNome, mostrarCliente && c.cliente?.nome].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        {principal && (
          <div>
            <p className="rotulo">
              {principal.nome}
              {periodoDe(principal)}
            </p>
            <p className="mt-1.5 flex items-baseline gap-2">
              <Valor m={principal} grande /> <Variacao m={principal} />
            </p>
            <div className="mt-3">
              <Linha serie={principal.serie} def={principal} rotulo={principal.nome} />
            </div>
          </div>
        )}
        {!!outras.length && (
          <dl className="grid grid-cols-3 gap-3 border-t border-linha pt-3">
            {outras.map((m) => (
              <div key={m.id} className="min-w-0">
                <dt className="truncate text-[11px] text-tinta-3" title={m.nome}>
                  {m.nome}
                </dt>
                <dd className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                  <Valor m={m} />
                  <Variacao m={m} />
                </dd>
              </div>
            ))}
          </dl>
        )}
      </Link>
      <p className={`flex items-center gap-2 border-t border-linha px-5 py-2.5 text-[12px] ${situacao.cor}`}>
        {c.ultimoErro && <Icone nome="alerta" className="h-3.5 w-3.5" />}
        <span className="min-w-0 flex-1 truncate">{situacao.texto}</span>
        {melhorias > 0 && <span className="selo selo-alerta">{melhorias} melhorias</span>}
      </p>
    </li>
  );
}

// ------------------------------------------------------------ detalhe

export function GradeMetricas({ metricas }: { metricas: MetricaResumo[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {metricas.map((m) => (
        <li key={m.id} className="caixa p-5">
          <p className="rotulo">
            {m.nome}
            {periodoDe(m)}
          </p>
          <p className="mt-1.5 flex items-baseline gap-2">
            <Valor m={m} grande /> <Variacao m={m} />
          </p>
          <div className="mt-3">
            <Linha serie={m.serie} def={m} altura={56} rotulo={m.nome} />
          </div>
          {m.serie.length > 1 && (
            <p className="mt-1 flex justify-between text-[11px] text-tinta-3">
              <span>{dataSerie(m.serie[0].dia)}</span>
              <span>{dataSerie(m.serie[m.serie.length - 1].dia)}</span>
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function BotaoColetar({ id }: { id: string }) {
  return (
    <Form acao={coletarAgora.bind(null, id)} className="flex flex-col items-end gap-1">
      <Enviar className="btn btn-linha btn-sm" pendente="Buscando… (até 1 min)">
        <Icone nome="recarregar" /> Atualizar agora
      </Enviar>
    </Form>
  );
}

// ------------------------------------------------------------ formulários

export function FormCanal({ c, clientes, marca, clienteId }: { c?: { id: string; tipo: string; marca: string; clienteId: string | null; nome: string; endereco: string | null; externoId: string | null; observacoes: string | null; ativo: boolean }; clientes: Opcao[]; marca?: string; clienteId?: string }) {
  const comExterno = TIPOS_CANAL.filter((x) => x.externo);
  return (
    <Form
      acao={c ? editarCanal.bind(null, c.id) : novoCanal}
      fecharAoSalvar
      // Classes escritas por extenso: o Tailwind só gera o que encontra no código.
      className="flex flex-col gap-4 [&:has(option[value=CLIENTE]:checked)_.so-cliente]:block [&:has(option[value$=ANALYTICS]:checked)_.so-ga]:block [&:has(option[value$=CONSOLE]:checked)_.so-gsc]:block [&:has(option[value=YOUTUBE]:checked)_.so-yt]:block"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="De quem">
          <select name="marca" className="campo" defaultValue={c?.marca ?? marca ?? "STUDIO"}>
            {MARCAS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id === "CLIENTE" ? "Um cliente" : m.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="O que é">
          <select name="tipo" className="campo" defaultValue={c?.tipo ?? "SITE"}>
            {TIPOS_CANAL.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
              </option>
            ))}
          </select>
        </Campo>
      </div>
      <div className="so-cliente hidden">
        <Campo rotulo="Cliente">
          <select name="clienteId" className="campo" defaultValue={c?.clienteId ?? clienteId ?? ""}>
            <option value="">Escolha…</option>
            {clientes.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
              </option>
            ))}
          </select>
        </Campo>
      </div>
      <Campo rotulo="Endereço" dica="O link do site ou do perfil.">
        <input name="endereco" className="campo" defaultValue={c?.endereco ?? ""} placeholder="https://…" maxLength={300} />
      </Campo>
      <Campo rotulo="Nome" dica="Como aparece no painel. Vazio = o endereço.">
        <input name="nome" className="campo" defaultValue={c?.nome ?? ""} placeholder="@suamarca" maxLength={120} />
      </Campo>
      {comExterno.map((x) => (
        <div key={x.id} className={`${CLASSE_EXTERNO[x.id]} hidden`}>
          <Campo rotulo={`${x.externo!.rotulo} (${x.nome})`} dica={x.externo!.dica}>
            <input name={`externoId_${x.id}`} className="campo num" defaultValue={c?.tipo === x.id ? (c.externoId ?? "") : ""} placeholder={x.externo!.exemplo} maxLength={200} />
          </Campo>
        </div>
      ))}
      {c && (
        <Campo rotulo="Situação">
          <select name="ativo" className="campo" defaultValue={c.ativo ? "on" : "off"}>
            <option value="on">Acompanhando</option>
            <option value="off">Parado (não coleta)</option>
          </select>
        </Campo>
      )}
      <Campo rotulo="Observações">
        <textarea name="observacoes" rows={2} className="campo" defaultValue={c?.observacoes ?? ""} placeholder="Meta do mês, o que está sendo testado…" />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">{c ? "Salvar" : "Acompanhar"}</Enviar>
    </Form>
  );
}

export function FormNumeros({ id, tipo }: { id: string; tipo: string }) {
  const t = tipoCanal(tipo);
  return (
    <Form acao={registrarNumeros.bind(null, id)} fecharAoSalvar className="flex flex-col gap-4">
      <Campo rotulo="Dia" dica="Os números de hoje, ou de outro dia que você anotou.">
        <input name="dia" type="date" className="campo num" defaultValue={isoDia()} />
      </Campo>
      <div className="grid gap-3 sm:grid-cols-2">
        {t.metricas.map((m) => (
          <Campo key={m.id} rotulo={m.nome}>
            <input name={`m_${m.id}`} className="campo num" inputMode="decimal" placeholder={m.formato === "pct" ? "ex.: 3,5" : m.formato === "dec" ? "ex.: 4,8" : "ex.: 1250"} />
          </Campo>
        ))}
      </div>
      <p className="text-[13px] text-tinta-3">Deixe vazio o que não souber. Os agentes também podem registrar pela API.</p>
      <Enviar className="btn btn-acao btn-lg">Registrar</Enviar>
    </Form>
  );
}
