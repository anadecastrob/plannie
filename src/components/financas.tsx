import Link from "next/link";

import { desfazerDespesa, editarDespesa, editarFixa, editarFreela, novaDespesa, novaFixa, novoFreela, pagarDespesa, tirarDespesa } from "@/acoes/financas";
import { Confirmar, Copiar, Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone, type NomeIcone } from "@/components/icones";
import { Campo } from "@/components/ui";
import { dataCurta, diaMes, isoDia, mesAno, reaisParaCampo, somarMeses } from "@/lib/datas";
import { brl } from "@/lib/etapas";
import { CATEGORIAS_DESPESA, categoriaDespesa, estadoDespesa, FORMAS_PAGAR, nomeFormaPagar, nomeMes } from "@/lib/rotulos";
import { numeroLegivel } from "@/lib/telefone";

export type Opcao = { id: string; nome: string };
const dataCampo = (d: Date | null | undefined) => (d ? isoDia(d) : "");

// ------------------------------------------------------------ navegação

const ABAS = [
  { href: "/financeiro", nome: "Resumo", icone: "visao" },
  { href: "/financeiro/receber", nome: "A receber", icone: "fatura" },
  { href: "/financeiro/pagar", nome: "A pagar", icone: "cartao" },
  { href: "/financeiro/freelas", nome: "Freelas", icone: "usuarios" },
] as const;

/** Abas do financeiro + o mês (as abas levam o mês junto). */
export function TopoFinanceiro({ aba, comp, atual, contas }: { aba: (typeof ABAS)[number]["href"]; comp?: string; atual?: string; contas?: Partial<Record<(typeof ABAS)[number]["href"], number>> }) {
  const q = comp && comp !== atual ? `?mes=${comp}` : "";
  return (
    <div className="mb-7 flex flex-col gap-5">
      <nav aria-label="Financeiro" className="-mx-1 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-linha px-1 [scrollbar-width:none]">
        {ABAS.map((a) => {
          const ativa = a.href === aba;
          const n = contas?.[a.href];
          return (
            <Link
              key={a.href}
              href={a.href === "/financeiro/freelas" ? a.href : `${a.href}${q}`}
              aria-current={ativa ? "page" : undefined}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 pb-3 pt-1 text-[14px] font-semibold transition-colors ${ativa ? "border-acao text-tinta" : "border-transparent text-tinta-3 hover:text-tinta"}`}
            >
              <Icone nome={a.icone} className="h-4 w-4" /> {a.nome}
              {!!n && <span className="num rounded-full bg-erro px-1.5 text-[11px] leading-[18px] text-white">{n}</span>}
            </Link>
          );
        })}
      </nav>
      {comp && atual && (
        <div className="flex items-center gap-2">
          <Link href={`${aba}?mes=${somarMeses(comp, -1)}`} className="btn btn-linha btn-sm" aria-label="Mês anterior">
            ←
          </Link>
          <h2 className="min-w-[180px] text-center text-[20px]">{mesAno(comp)}</h2>
          <Link href={`${aba}?mes=${somarMeses(comp, 1)}`} className="btn btn-linha btn-sm" aria-label="Próximo mês">
            →
          </Link>
          {comp !== atual && (
            <Link href={aba} className="btn btn-fantasma btn-sm">
              Voltar para hoje
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------ linha de conta

export type DespesaLinha = {
  id: string;
  descricao: string;
  categoria: string;
  fornecedor: string | null;
  valor: number;
  vencimento: Date;
  status: string;
  pagaEm: Date | null;
  forma: string | null;
  automatica: boolean;
  despesaFixaId: string | null;
  impostoDe: string | null;
  observacoes: string | null;
  freelaId: string | null;
  projetoId: string | null;
  freela: { id: string; nome: string; pix: string | null } | null;
  projeto: { id: string; nome: string } | null;
};

/** Uma conta a pagar com as ações: paguei, editar, tirar, desfazer. */
export function LinhaDespesa({ d, hojeMs, freelas, projetos }: { d: DespesaLinha; hojeMs: number; freelas: Opcao[]; projetos: Opcao[] }) {
  const c = categoriaDespesa(d.categoria);
  const st = estadoDespesa(d, hojeMs);
  const detalhes = [
    d.freela?.nome ?? d.fornecedor,
    d.projeto && (
      <Link key="p" href={`/projetos/${d.projeto.id}`} className="hover:underline">
        {d.projeto.nome}
      </Link>
    ),
    c.nome,
    d.status === "PAGA" ? `pago em ${dataCurta(d.pagaEm)}${d.forma ? ` · ${nomeFormaPagar(d.forma)}` : ""}` : `vence ${diaMes(d.vencimento)}`,
  ].filter(Boolean);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      <span className="icone-chip icone-chip-sm" title={c.nome}>
        <Icone nome={c.icone as NomeIcone} className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 basis-[220px]">
        <p className="truncate text-[15px] font-semibold">
          {d.descricao}
          {d.despesaFixaId && <Icone nome="repetir" className="ml-1.5 inline h-3.5 w-3.5 text-tinta-3" />}
        </p>
        <p className="truncate text-[13px] text-tinta-3">
          {detalhes.map((x, i) => (
            <span key={i}>
              {i > 0 && " · "}
              {x}
            </span>
          ))}
        </p>
        {d.impostoDe && d.observacoes && d.status === "PENDENTE" && <p className="mt-0.5 text-[12px] text-tinta-3">{d.observacoes}</p>}
      </div>
      <span className={`selo ${st.cor}`}>{st.nome}</span>
      <span className="num w-[104px] text-right text-[16px] font-medium">{brl(d.valor)}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {d.status === "PENDENTE" && (
          <>
            {d.freela?.pix && <Copiar texto={d.freela.pix} rotulo="Copiar Pix" />}
            <Gaveta rotulo="Paguei" icone={null} botao="btn btn-acao btn-sm" titulo="Registrar pagamento" descricao={`${d.descricao} · ${brl(d.valor)}`} largura={420}>
              <FormPagarDespesa id={d.id} valor={d.valor} forma={d.forma} />
            </Gaveta>
          </>
        )}
        <Gaveta rotulo="Editar" icone={null} botao="btn btn-fantasma btn-sm" titulo="Editar conta" descricao={d.despesaFixaId ? "Muda só esta conta. Para mudar todas, edite a conta fixa." : undefined}>
          <FormDespesa d={d} freelas={freelas} projetos={projetos} />
        </Gaveta>
        {d.status === "PAGA" ? (
          <form action={desfazerDespesa.bind(null, d.id)}>
            <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Voltar para a pagar?">
              Desfazer
            </Confirmar>
          </form>
        ) : (
          d.status === "PENDENTE" && (
            <form action={tirarDespesa.bind(null, d.id)}>
              <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto={d.despesaFixaId || d.impostoDe ? "Pular este mês?" : "Apagar mesmo?"}>
                {d.despesaFixaId || d.impostoDe ? "Pular" : "Apagar"}
              </Confirmar>
            </form>
          )
        )}
      </div>
    </li>
  );
}

// ------------------------------------------------------------ formulários

function SeletorCategoria({ valor }: { valor?: string }) {
  return (
    <Campo rotulo="Categoria">
      <select name="categoria" className="campo" defaultValue={valor ?? "ASSINATURA"}>
        {CATEGORIAS_DESPESA.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
            {c.exemplo ? ` (${c.exemplo})` : ""}
          </option>
        ))}
      </select>
    </Campo>
  );
}

function SeletorForma({ valor, rotulo = "Forma" }: { valor?: string | null; rotulo?: string }) {
  return (
    <Campo rotulo={rotulo}>
      <select name="forma" className="campo" defaultValue={valor ?? "pix"}>
        {FORMAS_PAGAR.map((f) => (
          <option key={f.id} value={f.id}>
            {f.nome}
          </option>
        ))}
      </select>
    </Campo>
  );
}

function Vinculos({ freelas, projetos, freelaId, projetoId }: { freelas: Opcao[]; projetos: Opcao[]; freelaId?: string | null; projetoId?: string | null }) {
  if (!freelas.length && !projetos.length) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {!!freelas.length && (
        <Campo rotulo="Freela (opcional)">
          <select name="freelaId" className="campo" defaultValue={freelaId ?? ""}>
            <option value="">Nenhum</option>
            {freelas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
          </select>
        </Campo>
      )}
      {!!projetos.length && (
        <Campo rotulo="Projeto (opcional)" dica="Entra no custo e na margem do projeto.">
          <select name="projetoId" className="campo" defaultValue={projetoId ?? ""}>
            <option value="">Nenhum (custo do studio)</option>
            {projetos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </Campo>
      )}
    </div>
  );
}

export function FormDespesa({
  d,
  freelas,
  projetos,
  categoria,
  freelaId,
  projetoId,
}: {
  d?: Pick<DespesaLinha, "id" | "descricao" | "categoria" | "fornecedor" | "valor" | "vencimento" | "freelaId" | "projetoId" | "observacoes">;
  freelas: Opcao[];
  projetos: Opcao[];
  categoria?: string;
  freelaId?: string;
  projetoId?: string;
}) {
  return (
    <Form acao={d ? editarDespesa.bind(null, d.id) : novaDespesa} fecharAoSalvar className="flex flex-col gap-4 [&:has(input[name=jaPaga]:checked)_.so-pago]:grid">
      <Campo rotulo="O que é">
        <input name="descricao" className="campo" defaultValue={d?.descricao} placeholder="Licença do plugin, design do site…" required maxLength={120} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Valor (R$)">
          <input name="valor" className="campo num" inputMode="decimal" defaultValue={reaisParaCampo(d?.valor)} placeholder="350,00" required />
        </Campo>
        <Campo rotulo="Vencimento">
          <input name="vencimento" type="date" className="campo num" defaultValue={d ? dataCampo(d.vencimento) : isoDia()} required />
        </Campo>
      </div>
      <SeletorCategoria valor={d?.categoria ?? categoria} />
      <Campo rotulo="Quem cobra (opcional)">
        <input name="fornecedor" className="campo" defaultValue={d?.fornecedor ?? ""} placeholder="Hostinger, Anthropic, contador…" maxLength={120} />
      </Campo>
      <Vinculos freelas={freelas} projetos={projetos} freelaId={d?.freelaId ?? freelaId} projetoId={d?.projetoId ?? projetoId} />
      {!d && (
        <>
          <label className="flex items-center gap-2.5 text-[14px]">
            <input type="checkbox" name="jaPaga" className="accent-[var(--acao)]" /> Já paguei
          </label>
          <div className="so-pago hidden grid-cols-2 gap-3">
            <Campo rotulo="Pago em">
              <input name="pagaEm" type="date" className="campo num" defaultValue={isoDia()} />
            </Campo>
            <SeletorForma />
          </div>
        </>
      )}
      <Campo rotulo="Observações">
        <textarea name="observacoes" rows={2} className="campo" defaultValue={d?.observacoes ?? ""} />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">{d ? "Salvar" : "Criar conta"}</Enviar>
    </Form>
  );
}

export function FormPagarDespesa({ id, valor, forma }: { id: string; valor: number; forma: string | null }) {
  return (
    <Form acao={pagarDespesa.bind(null, id)} fecharAoSalvar className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Pago em">
          <input name="pagaEm" type="date" className="campo num" defaultValue={isoDia()} required />
        </Campo>
        <SeletorForma valor={forma} />
      </div>
      <Campo rotulo="Valor pago (R$)" dica="Mude se veio diferente (dólar, juros, guia do imposto).">
        <input name="valor" className="campo num" inputMode="decimal" defaultValue={reaisParaCampo(valor)} />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">Confirmar pagamento</Enviar>
    </Form>
  );
}

export type FixaForm = {
  id: string;
  descricao: string;
  categoria: string;
  fornecedor: string | null;
  valor: number;
  frequencia: string;
  diaVencimento: number;
  mesVencimento: number | null;
  automatica: boolean;
  forma: string | null;
  freelaId: string | null;
  projetoId: string | null;
  fim: Date | null;
  observacoes: string | null;
};

export function FormFixa({ f, freelas, projetos }: { f?: FixaForm; freelas: Opcao[]; projetos: Opcao[] }) {
  return (
    <Form acao={f ? editarFixa.bind(null, f.id) : novaFixa} fecharAoSalvar className="flex flex-col gap-4 [&:has(option[value=ANUAL]:checked)_.so-anual]:block">
      <Campo rotulo="O que é">
        <input name="descricao" className="campo" defaultValue={f?.descricao} placeholder="VPS Hostinger, Claude Max, contador…" required maxLength={120} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Valor (R$)" dica="Cobrança em dólar: ponha o valor aproximado em reais.">
          <input name="valor" className="campo num" inputMode="decimal" defaultValue={reaisParaCampo(f?.valor)} placeholder="99,90" required />
        </Campo>
        <Campo rotulo="Repete">
          <select name="frequencia" className="campo" defaultValue={f?.frequencia ?? "MENSAL"}>
            <option value="MENSAL">Todo mês</option>
            <option value="ANUAL">Todo ano</option>
          </select>
        </Campo>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Vence no dia">
          <input name="diaVencimento" type="number" min={1} max={31} className="campo num" defaultValue={f?.diaVencimento ?? 5} required />
        </Campo>
        <div className="so-anual hidden">
          <Campo rotulo="Mês">
            <select name="mesVencimento" className="campo" defaultValue={f?.mesVencimento ?? Number(isoDia().slice(5, 7))}>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {nomeMes(i + 1)}
                </option>
              ))}
            </select>
          </Campo>
        </div>
      </div>
      <SeletorCategoria valor={f?.categoria} />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Quem cobra">
          <input name="fornecedor" className="campo" defaultValue={f?.fornecedor ?? ""} placeholder="Hostinger" maxLength={120} />
        </Campo>
        <SeletorForma valor={f?.forma ?? "cartao"} rotulo="Como paga" />
      </div>
      <label className="flex items-start gap-2.5 text-[14px]">
        <input type="checkbox" name="automatica" defaultChecked={f?.automatica ?? false} className="mt-1 accent-[var(--acao)]" />
        <span>
          Cai sozinha no cartão ou débito
          <span className="block text-[13px] text-tinta-3">No dia do vencimento ela vira paga, sem você precisar marcar.</span>
        </span>
      </label>
      <Vinculos freelas={freelas} projetos={projetos} freelaId={f?.freelaId} projetoId={f?.projetoId} />
      <div className="grid grid-cols-2 gap-3">
        {!f && (
          <Campo rotulo="Começa em">
            <input name="inicio" type="date" className="campo num" defaultValue={isoDia()} />
          </Campo>
        )}
        <Campo rotulo="Termina em (opcional)">
          <input name="fim" type="date" className="campo num" defaultValue={dataCampo(f?.fim)} />
        </Campo>
      </div>
      <Campo rotulo="Observações">
        <textarea name="observacoes" rows={2} className="campo" defaultValue={f?.observacoes ?? ""} />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">{f ? "Salvar" : "Criar conta fixa"}</Enviar>
    </Form>
  );
}

type FreelaForm = { id: string; nome: string; funcao: string | null; whatsapp: string | null; email: string | null; pix: string | null; documento: string | null; observacoes: string | null; ativo: boolean };

export function FormFreela({ f }: { f?: FreelaForm }) {
  return (
    <Form acao={f ? editarFreela.bind(null, f.id) : novoFreela} fecharAoSalvar className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Nome">
          <input name="nome" className="campo" defaultValue={f?.nome} required maxLength={120} />
        </Campo>
        <Campo rotulo="O que faz">
          <input name="funcao" className="campo" defaultValue={f?.funcao ?? ""} placeholder="Designer, dev, redação…" maxLength={80} />
        </Campo>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="WhatsApp" dica="DDD + número">
          <input name="whatsapp" className="campo num" inputMode="tel" defaultValue={f?.whatsapp ? numeroLegivel(f.whatsapp) : ""} />
        </Campo>
        <Campo rotulo="E-mail">
          <input name="email" type="email" className="campo" defaultValue={f?.email ?? ""} />
        </Campo>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Chave Pix" dica="Aparece no botão Copiar Pix das contas dele.">
          <input name="pix" className="campo" defaultValue={f?.pix ?? ""} maxLength={140} />
        </Campo>
        <Campo rotulo="CPF ou CNPJ">
          <input name="documento" className="campo num" defaultValue={f?.documento ?? ""} maxLength={30} />
        </Campo>
      </div>
      {f && (
        <Campo rotulo="Situação">
          <select name="ativo" className="campo" defaultValue={f.ativo ? "on" : "off"}>
            <option value="on">Trabalhando comigo</option>
            <option value="off">Parado (some das listas)</option>
          </select>
        </Campo>
      )}
      <Campo rotulo="Observações" dica="Valor por hora, combinados, prazos.">
        <textarea name="observacoes" rows={3} className="campo" defaultValue={f?.observacoes ?? ""} />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">{f ? "Salvar" : "Cadastrar freela"}</Enviar>
    </Form>
  );
}

