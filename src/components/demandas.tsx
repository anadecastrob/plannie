import Link from "next/link";

import { apagarDemanda, editarDemanda, mudarSituacao, novaDemanda, novaRecorrente, salvarRecorrente } from "@/acoes/demandas";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Campo } from "@/components/ui";
import { AREAS, FRENTES, MOTIVOS, nomeArea } from "@/lib/central-tipos";
import { isoDia } from "@/lib/datas";
import { DIAS_SEMANA, FREQUENCIAS, prazoLegivel, PRIORIDADES, prioridade, STATUS_DEMANDA, statusDemanda } from "@/lib/rotulos";

export type Opcao = { id: string; nome: string };
export type Responsavel = { nome: string; tipo: string };
export type Opcoes = { clientes: Opcao[]; projetos: Opcao[]; responsaveis: Responsavel[]; frentes?: Record<string, string[]> };

export type DemandaLinha = {
  id: string;
  titulo: string;
  descricao: string | null;
  responsavel: string;
  prazo: Date | null;
  prioridade: string;
  status: string;
  clienteId: string | null;
  projetoId: string | null;
  recorrenteId: string | null;
  concluidaEm: Date | null;
  cliente: { id: string; nome: string } | null;
  projeto: { id: string; nome: string } | null;
  area?: string | null;
  frente?: string | null;
  motivoDona?: string | null;
  oQueFazer?: string | null;
  link?: string | null;
};

const ABERTA = (s: string) => s === "A_FAZER" || s === "FAZENDO" || s === "AGUARDANDO_CLIENTE";

// ------------------------------------------------------------ linha

/** Uma demanda na lista: concluir com um clique, o resto na página dela. */
export function LinhaDemanda({ d, hojeMs, mostrarCliente = true }: { d: DemandaLinha; hojeMs: number; mostrarCliente?: boolean }) {
  const st = statusDemanda(d.status);
  const pr = prioridade(d.prioridade);
  const prazo = prazoLegivel(d.prazo, hojeMs);
  const aberta = ABERTA(d.status);
  return (
    <li className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
      {aberta ? (
        <form action={mudarSituacao.bind(null, d.id, "FEITA")} className="pt-0.5">
          <button type="submit" className="group grid h-[22px] w-[22px] place-items-center rounded-full border-2 border-linha-forte transition-colors hover:border-acao hover:bg-acao-suave" title="Marcar como feita" aria-label={`Marcar "${d.titulo}" como feita`}>
            <Icone nome="feito" className="h-3.5 w-3.5 text-acao opacity-0 group-hover:opacity-100" />
          </button>
        </form>
      ) : (
        <span className={`mt-0.5 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full ${d.status === "FEITA" ? "bg-acao text-white" : "bg-rebaixo text-tinta-3"}`} aria-hidden>
          <Icone nome="feito" className="h-3.5 w-3.5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link href={`/demandas/${d.id}`} className={`text-[15px] font-semibold hover:underline ${d.status === "FEITA" || d.status === "CANCELADA" ? "text-tinta-3 line-through decoration-1" : ""}`}>
            {d.titulo}
          </Link>
          {d.recorrenteId && <Icone nome="repetir" className="h-3.5 w-3.5 text-tinta-3" />}
          {pr.peso >= 2 && aberta && <span className={`selo ${pr.cor}`}>{pr.nome}</span>}
          {d.status !== "A_FAZER" && <span className={`selo ${st.cor}`}>{st.nome}</span>}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-[13px] text-tinta-3">
          {aberta && <span className={`font-medium ${prazo.cor}`}>{prazo.texto}</span>}
          {d.status === "FEITA" && d.concluidaEm && <span>feita {d.concluidaEm.toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" }).replace(".", "")}</span>}
          {mostrarCliente && d.cliente && (
            <>
              <span aria-hidden>·</span>
              <Link href={`/clientes/${d.cliente.id}`} className="hover:underline">
                {d.cliente.nome}
              </Link>
            </>
          )}
          {d.projeto && (
            <>
              <span aria-hidden>·</span>
              <span>{d.projeto.nome}</span>
            </>
          )}
          <span aria-hidden>·</span>
          <span>{d.responsavel}</span>
        </p>
      </div>
    </li>
  );
}

// ------------------------------------------------------------ formulários

function CamposVinculo({ op, clienteId, projetoId, responsavel }: { op: Opcoes; clienteId?: string | null; projetoId?: string | null; responsavel?: string | null }) {
  const listaId = "responsaveis-demanda";
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Cliente">
          <select name="clienteId" className="campo" defaultValue={clienteId ?? ""}>
            <option value="">Do studio (sem cliente)</option>
            {op.clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Projeto (opcional)" dica="Escolher o projeto já preenche o cliente.">
          <select name="projetoId" className="campo" defaultValue={projetoId ?? ""}>
            <option value="">Nenhum</option>
            {op.projetos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </Campo>
      </div>
      <Campo rotulo="Responsável" dica="Você, um agente (nome da chave) ou um freela.">
        <input name="responsavel" list={listaId} className="campo" defaultValue={responsavel ?? op.responsaveis[0]?.nome ?? ""} maxLength={60} autoComplete="off" />
        <datalist id={listaId}>
          {op.responsaveis.map((r) => (
            <option key={r.nome} value={r.nome}>
              {r.tipo}
            </option>
          ))}
        </datalist>
      </Campo>
    </>
  );
}

function SeletorPrioridade({ valor }: { valor?: string }) {
  return (
    <Campo rotulo="Prioridade">
      <select name="prioridade" className="campo" defaultValue={valor ?? "NORMAL"}>
        {PRIORIDADES.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
          </option>
        ))}
      </select>
    </Campo>
  );
}

export function FormDemanda({ d, op, clienteId, projetoId }: { d?: DemandaLinha; op: Opcoes; clienteId?: string; projetoId?: string }) {
  return (
    <Form acao={d ? editarDemanda.bind(null, d.id) : novaDemanda} fecharAoSalvar limparAoSalvar={!d} className="flex flex-col gap-4">
      <Campo rotulo="O que precisa ser feito">
        <input name="titulo" className="campo" defaultValue={d?.titulo} placeholder="Trocar o banner da home, enviar relatório…" required maxLength={160} />
      </Campo>
      <CamposVinculo op={op} clienteId={d?.clienteId ?? clienteId} projetoId={d?.projetoId ?? projetoId} responsavel={d?.responsavel} />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Prazo">
          <input name="prazo" type="date" className="campo num" defaultValue={d?.prazo ? isoDia(d.prazo) : ""} />
        </Campo>
        <SeletorPrioridade valor={d?.prioridade} />
      </div>
      {d && (
        <Campo rotulo="Situação">
          <select name="status" className="campo" defaultValue={d.status}>
            {STATUS_DEMANDA.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>
        </Campo>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Área" dica="Com cliente ou projeto, vai para a área Empresa sozinha.">
          <select name="area" className="campo" defaultValue={d?.area ?? ""}>
            <option value="">Automática</option>
            {AREAS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Projeto" dica="Projeto dentro da área (ex.: Projeto exemplo).">
          <select name="frente" className="campo" defaultValue={d?.frente ?? ""}>
            <option value="">Nenhum</option>
            {Object.entries(op.frentes ?? FRENTES)
              .filter(([, lista]) => lista.length)
              .map(([a, lista]) => (
                <optgroup key={a} label={nomeArea(a)}>
                  {lista.map((f) => (
                    <option key={`${a}/${f}`} value={f}>
                      {f}
                    </option>
                  ))}
                </optgroup>
              ))}
            {d?.frente && !Object.values(op.frentes ?? FRENTES).flat().includes(d.frente) && <option value={d.frente}>{d.frente}</option>}
          </select>
        </Campo>
      </div>
      <Campo rotulo="Detalhes" dica="Links, combinados, o que o cliente pediu.">
        <textarea name="descricao" rows={4} className="campo" defaultValue={d?.descricao ?? ""} />
      </Campo>
      <details open={!!(d?.motivoDona || d?.oQueFazer || d?.link)} className="rounded-[12px] border border-linha p-3">
        <summary className="cursor-pointer text-[14px] font-semibold">Pedido para você (Precisa de mim)</summary>
        <div className="mt-3 flex flex-col gap-3">
          <Campo rotulo="Motivo">
            <select name="motivoDona" className="campo" defaultValue={d?.motivoDona ?? ""}>
              <option value="">Automático (pelo texto)</option>
              {MOTIVOS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="O que ela precisa fazer">
            <input name="oQueFazer" className="campo" defaultValue={d?.oQueFazer ?? ""} maxLength={500} placeholder="Entrar no site X com o código do e-mail" />
          </Campo>
          <Campo rotulo="Link direto">
            <input name="link" type="url" className="campo" defaultValue={d?.link ?? ""} maxLength={1000} placeholder="https://…" />
          </Campo>
        </div>
      </details>
      <Enviar className="btn btn-acao btn-lg">{d ? "Salvar" : "Criar demanda"}</Enviar>
    </Form>
  );
}

export type RecorrenteForm = {
  id: string;
  titulo: string;
  descricao: string | null;
  clienteId: string | null;
  projetoId: string | null;
  responsavel: string;
  prioridade: string;
  frequencia: string;
  diaSemana: number | null;
  diaMes: number | null;
  antecedencia: number;
  inicio: Date;
};

export function FormRecorrente({ r, op, clienteId }: { r?: RecorrenteForm; op: Opcoes; clienteId?: string }) {
  return (
    <Form
      acao={r ? salvarRecorrente.bind(null, r.id) : novaRecorrente}
      fecharAoSalvar
      className="flex flex-col gap-4 [&:has(option[value=MENSAL]:checked)_.so-mensal]:block [&:has(option[value=MENSAL]:checked)_.so-semana]:hidden"
    >
      <Campo rotulo="O que se repete" dica="Na demanda entra o dia ou o mês junto (ex.: Posts da semana · 04/12).">
        <input name="titulo" className="campo" defaultValue={r?.titulo} placeholder="Posts da semana, relatório mensal, atualizar plugins…" required maxLength={140} />
      </Campo>
      <CamposVinculo op={op} clienteId={r?.clienteId ?? clienteId} projetoId={r?.projetoId} responsavel={r?.responsavel} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Frequência">
          <select name="frequencia" className="campo" defaultValue={r?.frequencia ?? "SEMANAL"}>
            {FREQUENCIAS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
          </select>
        </Campo>
        <div className="so-semana">
          <Campo rotulo="Dia da entrega">
            <select name="diaSemana" className="campo" defaultValue={String(r?.diaSemana ?? 5)}>
              {DIAS_SEMANA.map((d, i) => (
                <option key={d} value={i + 1}>
                  {d}
                </option>
              ))}
            </select>
          </Campo>
        </div>
        <div className="so-mensal hidden">
          <Campo rotulo="Dia do mês da entrega">
            <input name="diaMes" type="number" min={1} max={31} className="campo num" defaultValue={r?.diaMes ?? 5} />
          </Campo>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Aparece antes" dica="Dias antes do prazo.">
          <input name="antecedencia" type="number" min={0} max={27} className="campo num" defaultValue={r?.antecedencia ?? 3} />
        </Campo>
        <Campo rotulo="Começa em">
          <input name="inicio" type="date" className="campo num" defaultValue={isoDia(r?.inicio ?? new Date())} />
        </Campo>
        <SeletorPrioridade valor={r?.prioridade} />
      </div>
      <Campo rotulo="Detalhes (vão em cada demanda)">
        <textarea name="descricao" rows={3} className="campo" defaultValue={r?.descricao ?? ""} placeholder="O que a mensalidade inclui: 3 posts, 1 relatório…" />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">{r ? "Salvar" : "Criar recorrência"}</Enviar>
    </Form>
  );
}

// ------------------------------------------------------------ ações da página

export function BotoesSituacao({ d }: { d: DemandaLinha }) {
  const botoes: { status: string; rotulo: string; classe: string }[] = ABERTA(d.status)
    ? [
        { status: "FEITA", rotulo: "Feita", classe: "btn btn-acao btn-sm" },
        ...(d.status !== "FAZENDO" ? [{ status: "FAZENDO", rotulo: "Comecei", classe: "btn btn-linha btn-sm" }] : []),
        ...(d.status !== "AGUARDANDO_CLIENTE" ? [{ status: "AGUARDANDO_CLIENTE", rotulo: "Aguardando cliente", classe: "btn btn-linha btn-sm" }] : []),
        ...(d.status !== "A_FAZER" ? [{ status: "A_FAZER", rotulo: "Voltar para a fazer", classe: "btn btn-fantasma btn-sm" }] : []),
      ]
    : [{ status: "A_FAZER", rotulo: "Reabrir", classe: "btn btn-linha btn-sm" }];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {botoes.map((b) => (
        <form key={b.status} action={mudarSituacao.bind(null, d.id, b.status)}>
          <Enviar className={b.classe}>
            {b.status === "FEITA" && <Icone nome="feito" />} {b.rotulo}
          </Enviar>
        </form>
      ))}
    </div>
  );
}

export function EditarDemanda({ d, op }: { d: DemandaLinha; op: Opcoes }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Gaveta rotulo="Editar" icone={null} botao="btn btn-linha btn-sm" titulo="Editar demanda">
        <FormDemanda d={d} op={op} />
      </Gaveta>
      <form action={apagarDemanda.bind(null, d.id)}>
        <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto={d.recorrenteId ? "Cancelar esta?" : "Apagar mesmo?"}>
          {d.recorrenteId ? "Cancelar" : "Apagar"}
        </Confirmar>
      </form>
    </div>
  );
}
