import { editarCliente, editarMensalidade, editarProjeto, novaFatura, novaMensalidade, novoCliente, novoProjeto, pagarFatura } from "@/acoes/studio";
import { Enviar, Form } from "@/components/cliente";
import { Campo } from "@/components/ui";
import { isoDia, reaisParaCampo } from "@/lib/datas";
import { numeroLegivel } from "@/lib/telefone";
import { FORMAS, STATUS_PROJETO, TIPOS_FATURA, TIPOS_PROJETO } from "@/lib/rotulos";

/** Formulários do studio (servidor): usados dentro de Gaveta ou Expansivel. */

type ClienteForm = { id: string; nome: string; empresa: string | null; whatsapp: string | null; email: string | null; documento: string | null; endereco: string | null; cidade: string | null; observacoes: string | null; status: string };
type Opcao = { id: string; nome: string };

const dataCampo = (d: Date | null | undefined) => (d ? isoDia(d) : "");

export function FormCliente({ c }: { c?: ClienteForm }) {
  return (
    <Form acao={c ? editarCliente.bind(null, c.id) : novoCliente} fecharAoSalvar className="flex flex-col gap-4">
      <Campo rotulo="Nome (pessoa ou negócio)">
        <input name="nome" className="campo" defaultValue={c?.nome} required maxLength={120} />
      </Campo>
      <Campo rotulo="Empresa ou razão social">
        <input name="empresa" className="campo" defaultValue={c?.empresa ?? ""} maxLength={120} />
      </Campo>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="WhatsApp" dica="DDD + número">
          <input name="whatsapp" className="campo num" inputMode="tel" defaultValue={c?.whatsapp ? numeroLegivel(c.whatsapp) : ""} />
        </Campo>
        <Campo rotulo="E-mail">
          <input name="email" type="email" className="campo" defaultValue={c?.email ?? ""} />
        </Campo>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="CPF ou CNPJ">
          <input name="documento" className="campo num" defaultValue={c?.documento ?? ""} maxLength={30} />
        </Campo>
        <Campo rotulo="Cidade">
          <input name="cidade" className="campo" defaultValue={c?.cidade ?? ""} />
        </Campo>
      </div>
      <Campo rotulo="Endereço">
        <input name="endereco" className="campo" defaultValue={c?.endereco ?? ""} />
      </Campo>
      {c && (
        <Campo rotulo="Situação">
          <select name="status" className="campo" defaultValue={c.status}>
            <option value="ATIVO">Ativo</option>
            <option value="PAUSADO">Pausado (não gera mensalidade)</option>
            <option value="CANCELADO">Cancelado</option>
          </select>
        </Campo>
      )}
      <Campo rotulo="Observações">
        <textarea name="observacoes" rows={3} className="campo" defaultValue={c?.observacoes ?? ""} />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">{c ? "Salvar" : "Criar cliente"}</Enviar>
    </Form>
  );
}

type ProjetoForm = {
  id: string;
  nome: string;
  tipo: string;
  status: string;
  url: string | null;
  plataforma: string | null;
  dominio: string | null;
  dominioVenceEm: Date | null;
  prazo: Date | null;
  entregueEm: Date | null;
  valorImplantacao: number;
  observacoes: string | null;
  monitorar: boolean;
};

export function FormProjeto({ p, clienteId, clientes }: { p?: ProjetoForm; clienteId?: string; clientes?: Opcao[] }) {
  return (
    <Form acao={p ? editarProjeto.bind(null, p.id) : novoProjeto} fecharAoSalvar className="flex flex-col gap-4">
      {!p &&
        (clienteId ? (
          <input type="hidden" name="clienteId" value={clienteId} />
        ) : (
          <Campo rotulo="Cliente">
            <select name="clienteId" className="campo" required defaultValue="">
              <option value="" disabled>
                Escolha…
              </option>
              {clientes?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </Campo>
        ))}
      <Campo rotulo="Nome do projeto">
        <input name="nome" className="campo" defaultValue={p?.nome} placeholder="Site institucional, Automação de agenda…" required maxLength={120} />
      </Campo>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Tipo">
          <select name="tipo" className="campo" defaultValue={p?.tipo ?? "SITE"}>
            {TIPOS_PROJETO.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Situação">
          <select name="status" className="campo" defaultValue={p?.status ?? "EM_ANDAMENTO"}>
            {STATUS_PROJETO.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>
        </Campo>
      </div>
      <Campo rotulo="Endereço para monitorar" dica="O site, o sistema ou um endereço de saúde da automação (ex.: o webhook de teste do n8n).">
        <input name="url" className="campo" defaultValue={p?.url ?? ""} placeholder="https://" inputMode="url" />
      </Campo>
      <label className="flex items-start gap-2.5 text-[14px]">
        <input type="checkbox" name="monitorar" defaultChecked={p?.monitorar ?? true} className="mt-1 accent-[var(--acao)]" />
        <span>
          Testar a cada 5 minutos
          <span className="block text-[13px] text-tinta-3">Avisa no Discord quando cair (configure em Dados do studio).</span>
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Plataforma ou hospedagem">
          <input name="plataforma" className="campo" defaultValue={p?.plataforma ?? ""} placeholder="Hostinger, WordPress, n8n…" />
        </Campo>
        <Campo rotulo="Valor da implantação (R$)">
          <input name="valorImplantacao" className="campo num" inputMode="decimal" defaultValue={reaisParaCampo(p?.valorImplantacao)} placeholder="0,00" />
        </Campo>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Domínio">
          <input name="dominio" className="campo" defaultValue={p?.dominio ?? ""} placeholder="cliente.com.br" />
        </Campo>
        <Campo rotulo="Domínio vence em">
          <input name="dominioVenceEm" type="date" className="campo num" defaultValue={dataCampo(p?.dominioVenceEm)} />
        </Campo>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Prazo de entrega">
          <input name="prazo" type="date" className="campo num" defaultValue={dataCampo(p?.prazo)} />
        </Campo>
        <Campo rotulo="Entregue em">
          <input name="entregueEm" type="date" className="campo num" defaultValue={dataCampo(p?.entregueEm)} />
        </Campo>
      </div>
      <Campo rotulo="Observações" dica="Acessos ficam fora daqui: não guarde senhas no sistema.">
        <textarea name="observacoes" rows={3} className="campo" defaultValue={p?.observacoes ?? ""} />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">{p ? "Salvar" : "Criar projeto"}</Enviar>
    </Form>
  );
}

export function FormMensalidade({ clienteId, clientes, projetos, m }: { clienteId?: string; clientes?: Opcao[]; projetos?: Opcao[]; m?: { id: string; descricao: string; valor: number; diaVencimento: number; fim: Date | null } }) {
  return (
    <Form acao={m ? editarMensalidade.bind(null, m.id) : novaMensalidade} fecharAoSalvar className="flex flex-col gap-4">
      {!m && <SeletorCliente clienteId={clienteId} clientes={clientes} />}
      <Campo rotulo="Descrição">
        <input name="descricao" className="campo" defaultValue={m?.descricao ?? "Mensalidade"} placeholder="Manutenção e hospedagem" maxLength={120} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Valor por mês (R$)">
          <input name="valor" className="campo num" inputMode="decimal" defaultValue={reaisParaCampo(m?.valor)} placeholder="149,90" required />
        </Campo>
        <Campo rotulo="Vence todo dia">
          <input name="diaVencimento" type="number" min={1} max={31} className="campo num" defaultValue={m?.diaVencimento ?? 10} required />
        </Campo>
      </div>
      {!m && !!projetos?.length && (
        <Campo rotulo="Projeto (opcional)">
          <select name="projetoId" className="campo" defaultValue="">
            <option value="">Nenhum</option>
            {projetos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </Campo>
      )}
      <div className="grid grid-cols-2 gap-3">
        {!m && (
          <Campo rotulo="Começa em">
            <input name="inicio" type="date" className="campo num" defaultValue={isoDia()} />
          </Campo>
        )}
        <Campo rotulo="Termina em (opcional)">
          <input name="fim" type="date" className="campo num" defaultValue={dataCampo(m?.fim)} />
        </Campo>
      </div>
      <Enviar className="btn btn-acao btn-lg">{m ? "Salvar" : "Criar mensalidade"}</Enviar>
    </Form>
  );
}

export function FormFatura({ clienteId, clientes, projetos }: { clienteId?: string; clientes?: Opcao[]; projetos?: Opcao[] }) {
  return (
    <Form acao={novaFatura} fecharAoSalvar className="flex flex-col gap-4">
      <SeletorCliente clienteId={clienteId} clientes={clientes} />
      <Campo rotulo="O que está cobrando">
        <input name="descricao" className="campo" placeholder="Implantação do site, ajuste extra…" required maxLength={120} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Valor (R$)">
          <input name="valor" className="campo num" inputMode="decimal" placeholder="497,00" required />
        </Campo>
        <Campo rotulo="Vencimento">
          <input name="vencimento" type="date" className="campo num" defaultValue={isoDia()} required />
        </Campo>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Tipo">
          <select name="tipo" className="campo" defaultValue="AVULSA">
            {TIPOS_FATURA.filter((t) => t.id !== "MENSALIDADE").map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>
        </Campo>
        {!!projetos?.length && (
          <Campo rotulo="Projeto">
            <select name="projetoId" className="campo" defaultValue="">
              <option value="">Nenhum</option>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </Campo>
        )}
      </div>
      <Campo rotulo="Observações">
        <textarea name="observacoes" rows={2} className="campo" />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">Criar cobrança</Enviar>
    </Form>
  );
}

export function FormPagar({ id }: { id: string }) {
  return (
    <Form acao={pagarFatura.bind(null, id)} fecharAoSalvar className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Pago em">
          <input name="pagaEm" type="date" className="campo num" defaultValue={isoDia()} required />
        </Campo>
        <Campo rotulo="Forma">
          <select name="forma" className="campo" defaultValue="pix">
            {FORMAS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
          </select>
        </Campo>
      </div>
      <Enviar className="btn btn-acao btn-lg">Confirmar pagamento</Enviar>
    </Form>
  );
}

function SeletorCliente({ clienteId, clientes }: { clienteId?: string; clientes?: Opcao[] }) {
  if (clienteId) return <input type="hidden" name="clienteId" value={clienteId} />;
  return (
    <Campo rotulo="Cliente">
      <select name="clienteId" className="campo" required defaultValue="">
        <option value="" disabled>
          Escolha…
        </option>
        {clientes?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </select>
    </Campo>
  );
}
