import Link from "next/link";

import { LinhaFatura } from "@/components/fatura";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { TopoFinanceiro } from "@/components/financas";
import { FormFatura, FormMensalidade } from "@/components/studio-forms";
import { Caixa, Cabecalho, Vazio } from "@/components/ui";
import { ativo, configStudio, enderecoPublico } from "@/lib/config";
import { competenciaDe, diaMes, ehCompetencia, hoje, limitesMes, mesAno, vencimentoNoMes } from "@/lib/datas";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { prepararMes } from "@/lib/financas";
import { resumoDoMes } from "@/lib/studio";

export const metadata = { title: "A receber" };

export default async function AReceber({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const atual = competenciaDe();
  const { mes } = await searchParams;
  const comp = ehCompetencia(mes) ? mes : atual;
  await prepararMes(atual);
  const { inicio, fim } = limitesMes(comp);
  const futuro = comp > atual;
  const [resumo, faturas, atrasadas, previstas, clientes, cfg, base, checkout, atrasadasPagar] = await Promise.all([
    resumoDoMes(comp),
    db.fatura.findMany({ where: { vencimento: { gte: inicio, lte: fim } }, orderBy: [{ vencimento: "asc" }, { criadoEm: "asc" }], include: { cliente: { select: { id: true, nome: true, whatsapp: true } }, cobranca: { select: { token: true, status: true } } } }),
    comp === atual
      ? db.fatura.findMany({ where: { status: "PENDENTE", vencimento: { lt: inicio } }, orderBy: { vencimento: "asc" }, include: { cliente: { select: { id: true, nome: true, whatsapp: true } }, cobranca: { select: { token: true, status: true } } } })
      : Promise.resolve([]),
    futuro
      ? db.mensalidade.findMany({ where: { status: "ATIVA", cliente: { status: "ATIVO" }, inicio: { lte: fim }, OR: [{ fim: null }, { fim: { gte: inicio } }], faturas: { none: { competencia: comp } } }, include: { cliente: { select: { id: true, nome: true } } } })
      : Promise.resolve([]),
    db.cliente.findMany({ where: { status: { not: "CANCELADO" } }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    configStudio(),
    enderecoPublico(),
    ativo("checkout"),
    db.despesa.count({ where: { status: "PENDENTE", vencimento: { lt: hoje() } } }),
  ]);
  const hojeMs = hoje().getTime();
  const previstoFuturo = previstas.reduce((s, m) => s + m.valor, 0);

  return (
    <>
      <Cabecalho
        sobre="Studio"
        titulo="A receber"
        sub="Mensalidades viram cobrança todo mês, sozinhas e nunca em dobro. Cobre pelo WhatsApp com a mensagem pronta ou gere um link de pagamento."
        acoes={
          clientes.length ? (
            <>
              <Gaveta rotulo="Nova mensalidade" icone="repetir" botao="btn btn-linha" titulo="Nova mensalidade" descricao="Vira uma cobrança todo mês.">
                <FormMensalidade clientes={clientes} />
              </Gaveta>
              <Gaveta rotulo="Nova cobrança" titulo="Nova cobrança" descricao="Implantação, ajuste extra ou valor avulso.">
                <FormFatura clientes={clientes} />
              </Gaveta>
            </>
          ) : (
            <Link href="/clientes" className="btn btn-acao">
              Cadastre um cliente antes
            </Link>
          )
        }
      />

      <TopoFinanceiro aba="/financeiro/receber" comp={comp} atual={atual} contas={{ "/financeiro/receber": resumo.atrasado.quantas, "/financeiro/pagar": atrasadasPagar }} />

      <section className="escalonado mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="caixa hachura p-5">
          <p className="rotulo">Recorrente (MRR)</p>
          <p className="num mt-2 text-[28px] font-medium leading-none">{brl(resumo.mrr.valor)}</p>
          <p className="mt-2 text-[13px] text-tinta-3">{resumo.mrr.quantas} mensalidade(s) ativa(s)</p>
        </div>
        <div className="caixa hachura p-5">
          <p className="rotulo">{futuro ? "Previsto" : "A receber no mês"}</p>
          <p className="num mt-2 text-[28px] font-medium leading-none">{brl(futuro ? previstoFuturo + resumo.aReceber.valor : resumo.aReceber.valor)}</p>
          <p className="mt-2 text-[13px] text-tinta-3">{futuro ? `${previstas.length + resumo.aReceber.quantas} cobrança(s)` : `${resumo.aReceber.quantas} pendente(s)`}</p>
        </div>
        <div className="caixa hachura p-5">
          <p className="rotulo">Recebido no mês</p>
          <p className="num mt-2 text-[28px] font-medium leading-none text-ok">{brl(resumo.recebido.valor)}</p>
          <p className="mt-2 text-[13px] text-tinta-3">{resumo.recebido.quantas} pagamento(s)</p>
        </div>
        <div className={`caixa hachura p-5 ${resumo.atrasado.valor ? "border-erro/40" : ""}`}>
          <p className="rotulo">Atrasado (total)</p>
          <p className={`num mt-2 text-[28px] font-medium leading-none ${resumo.atrasado.valor ? "text-erro" : ""}`}>{brl(resumo.atrasado.valor)}</p>
          <p className="mt-2 text-[13px] text-tinta-3">{resumo.atrasado.quantas} cobrança(s) vencida(s)</p>
        </div>
      </section>

      {!!atrasadas.length && (
        <Caixa titulo="Atrasadas de meses anteriores" icone="alerta" corpo="p-0" className="mb-8 border-erro/30">
          <ul className="divide-y divide-linha">
            {atrasadas.map((f) => (
              <LinhaFatura key={f.id} f={f} cfg={cfg} base={base} hojeMs={hojeMs} temCheckout={!!checkout} />
            ))}
          </ul>
        </Caixa>
      )}

      <Caixa titulo={`Cobranças de ${mesAno(comp).toLowerCase()}`} icone="fatura" corpo="p-0">
        {faturas.length || previstas.length ? (
          <ul className="divide-y divide-linha">
            {faturas.map((f) => (
              <LinhaFatura key={f.id} f={f} cfg={cfg} base={base} hojeMs={hojeMs} temCheckout={!!checkout} />
            ))}
            {previstas.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-4 px-5 py-4 opacity-70">
                <span className="icone-chip icone-chip-sm">
                  <Icone nome="agenda" className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <Link href={`/clientes/${m.cliente.id}`} className="block truncate text-[15px] font-semibold hover:underline">
                    {m.cliente.nome}
                  </Link>
                  <span className="block truncate text-[13px] text-tinta-3">
                    {m.descricao} · vence {diaMes(vencimentoNoMes(comp, m.diaVencimento))}
                  </span>
                </span>
                <span className="selo">Prevista</span>
                <span className="num w-[104px] text-right text-[16px] font-medium">{brl(m.valor)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="p-5">
            <Vazio icone="financeiro" titulo="Nada neste mês" texto="Crie uma mensalidade no cliente ou uma cobrança avulsa." />
          </div>
        )}
      </Caixa>
      {!cfg.pix && (
        <p className="mt-4 text-[13px] text-tinta-3">
          Dica: cadastre sua chave Pix em{" "}
          <Link href="/studio" className="link">
            Dados do studio
          </Link>{" "}
          para ela ir na mensagem de cobrança.
        </p>
      )}
    </>
  );
}
