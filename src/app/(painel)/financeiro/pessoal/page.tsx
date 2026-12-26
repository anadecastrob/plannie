import Link from "next/link";

import { apagarLancamento, lancar, marcarPagoPessoal } from "@/acoes/central";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Caixa, Cabecalho, Campo } from "@/components/ui";
import { historicoPessoal, resumoPessoal } from "@/lib/central";
import { CATEGORIAS_PESSOAIS } from "@/lib/central-tipos";
import { competenciaDe, dataCurta, ehCompetencia, isoDia, mesAno, somarMeses } from "@/lib/datas";
import { exigirDona } from "@/lib/dona";
import { brl } from "@/lib/etapas";

export const metadata = { title: "Lançamentos pessoais" };
export const dynamic = "force-dynamic";

const curto = (comp: string) => new Date(`${comp}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");
const sinal = (n: number) => (n < 0 ? `−${brl(-n)}` : brl(n));

/** Financeiro pessoal da dona: separado do da empresa, com o próprio dashboard. */
export default async function FinanceiroPessoal({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  await exigirDona();
  const atual = competenciaDe();
  const { mes } = await searchParams;
  const comp = ehCompetencia(mes) ? mes : atual;
  const [r, hist] = await Promise.all([resumoPessoal(comp), historicoPessoal(6, comp > atual ? atual : comp)]);
  const topo = Math.max(1, ...hist.flatMap((h) => [h.entrou, h.saiu]));
  const topoCat = Math.max(1, ...r.porCategoria.map((c) => c.valor));
  const hojeIso = isoDia();
  const cartoes = [
    { rotulo: "Entrou no mês", valor: brl(r.entrou), texto: r.aReceber ? `+ ${brl(r.aReceber)} ainda a entrar` : "recebido" },
    { rotulo: "Saiu no mês", valor: brl(r.saiu), texto: "contas pagas" },
    { rotulo: "Sobrou", valor: sinal(r.sobrou), texto: "entrou menos saiu", cor: r.sobrou < 0 ? "text-erro" : "" },
    { rotulo: "A pagar", valor: brl(r.aPagar), texto: r.atrasadoQuantas ? `${r.atrasadoQuantas} atrasada(s): ${brl(r.atrasado)}` : `${r.aPagarQuantas} ${r.aPagarQuantas === 1 ? "conta" : "contas"} no mês`, cor: r.atrasadoQuantas ? "text-erro" : "" },
  ];
  return (
    <>
      <Cabecalho voltar={{ href: "/dinheiro", texto: "Finanças pessoais" }} titulo="Todos os lançamentos" sub="Cada conta, gasto e entrada do mês, para lançar, corrigir ou apagar. Na tela, só você vê." />
      <div className="mb-7 flex items-center gap-2">
        <Link href={`/financeiro/pessoal?mes=${somarMeses(comp, -1)}`} className="btn btn-linha btn-sm" aria-label="Mês anterior">
          ←
        </Link>
        <h2 className="min-w-[180px] text-center text-[20px]">{mesAno(comp)}</h2>
        <Link href={`/financeiro/pessoal?mes=${somarMeses(comp, 1)}`} className="btn btn-linha btn-sm" aria-label="Próximo mês">
          →
        </Link>
        {comp !== atual && (
          <Link href="/financeiro/pessoal" className="btn btn-fantasma btn-sm">
            Voltar para hoje
          </Link>
        )}
      </div>

      <section className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cartoes.map((x) => (
          <div key={x.rotulo} className="caixa p-5">
            <p className="rotulo-mono">{x.rotulo}</p>
            <p className={`num mt-3 text-[28px] font-semibold leading-none ${x.cor ?? ""}`}>{x.valor}</p>
            <p className="mt-2 text-[13px] text-tinta-3">{x.texto}</p>
          </div>
        ))}
      </section>

      <Caixa titulo="Lançar" sub="Conta, gasto ou dinheiro que entrou." icone="mais" className="mb-6">
        <Form acao={lancar} limparAoSalvar className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[120px_1.4fr_1fr_130px_150px_auto]">
          <Campo rotulo="Tipo">
            <select name="tipo" className="campo" defaultValue="SAIDA">
              <option value="SAIDA">Saída</option>
              <option value="ENTRADA">Entrada</option>
            </select>
          </Campo>
          <Campo rotulo="Descrição">
            <input name="descricao" className="campo" placeholder="Conta de luz" required maxLength={160} />
          </Campo>
          <Campo rotulo="Categoria">
            <select name="categoria" className="campo" defaultValue="Contas da casa">
              {CATEGORIAS_PESSOAIS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Valor (R$)">
            <input name="valor" className="campo" inputMode="decimal" placeholder="180,00" required />
          </Campo>
          <Campo rotulo="Vencimento">
            <input name="vencimento" type="date" className="campo" defaultValue={comp === atual ? hojeIso : `${comp}-10`} required />
          </Campo>
          <div className="flex items-center gap-3 pb-1">
            <label className="flex items-center gap-1.5 text-[13.5px]">
              <input type="checkbox" name="pago" className="h-4 w-4" /> já pago
            </label>
            <Enviar pendente="Salvando…">Lançar</Enviar>
          </div>
        </Form>
      </Caixa>

      <div className="mb-6 grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Caixa titulo="Últimos 6 meses" sub="O que foi pago ou recebido em cada mês." icone="financeiro">
          <div className="mb-4 flex gap-4 text-[13px] text-tinta-2">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--serie-entrou)]" /> Entrou
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--serie-saiu)]" /> Saiu
            </span>
          </div>
          <div className="grid h-[170px] grid-cols-6 items-end gap-3 sm:gap-6" role="img" aria-label="Entrou e saiu por mês">
            {hist.map((h) => (
              <Link key={h.comp} href={`/financeiro/pessoal?mes=${h.comp}`} title={`${mesAno(h.comp)}: entrou ${brl(h.entrou)}, saiu ${brl(h.saiu)}`} className="flex h-full flex-col justify-end gap-1.5">
                <span className="flex flex-1 items-end justify-center gap-[2px]">
                  <span className="w-full max-w-[22px] rounded-t-[4px] bg-[var(--serie-entrou)]" style={{ height: `${h.entrou ? Math.max(3, (h.entrou / topo) * 100) : 0}%` }} />
                  <span className="w-full max-w-[22px] rounded-t-[4px] bg-[var(--serie-saiu)]" style={{ height: `${h.saiu ? Math.max(3, (h.saiu / topo) * 100) : 0}%` }} />
                </span>
                <span className={`border-t border-linha pt-1.5 text-center text-[12px] ${h.comp === comp ? "font-semibold text-tinta" : "text-tinta-3"}`}>{curto(h.comp)}</span>
              </Link>
            ))}
          </div>
        </Caixa>
        <Caixa titulo="Gastos por categoria" sub={`Saídas de ${mesAno(comp).toLowerCase()}, pagas ou não.`} icone="cartao">
          {r.porCategoria.length === 0 ? (
            <p className="text-[14px] text-tinta-3">Nada lançado neste mês.</p>
          ) : (
            <ul className="flex flex-col gap-3.5">
              {r.porCategoria.map((c) => (
                <li key={c.categoria}>
                  <div className="mb-1 flex justify-between text-[13.5px]">
                    <span>{c.categoria}</span>
                    <span className="num">{brl(c.valor)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-rebaixo">
                    <div className="h-full rounded-full bg-acao" style={{ width: `${(c.valor / topoCat) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Caixa>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Caixa titulo="Próximas contas" sub="Tudo que falta pagar, de qualquer mês." icone="agenda">
          {r.proximas.length === 0 ? (
            <p className="text-[14px] text-tinta-3">Nenhuma conta pendente.</p>
          ) : (
            <ul>
              {r.proximas.map((l) => {
                const atrasada = isoDia(l.vencimento) < hojeIso;
                return (
                  <li key={l.id} className="flex items-center gap-3 border-t border-linha py-2.5 first:border-t-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-medium">{l.descricao}</p>
                      <p className={`text-[12.5px] ${atrasada ? "text-erro" : "text-tinta-3"}`}>
                        {l.categoria} · {atrasada ? "venceu" : "vence"} {dataCurta(l.vencimento)}
                      </p>
                    </div>
                    <span className="num text-[14px]">{brl(l.valor)}</span>
                    <Form
                      acao={async () => {
                        "use server";
                        return marcarPagoPessoal(l.id, true);
                      }}
                    >
                      <Enviar className="btn btn-linha btn-sm" pendente="…">
                        Pagar
                      </Enviar>
                    </Form>
                  </li>
                );
              })}
            </ul>
          )}
        </Caixa>
        <Caixa titulo={`Lançamentos de ${mesAno(comp).toLowerCase()}`} icone="lista">
          {r.lancamentos.length === 0 ? (
            <p className="text-[14px] text-tinta-3">Nada lançado neste mês.</p>
          ) : (
            <ul>
              {r.lancamentos.map((l) => (
                <li key={l.id} className="flex items-center gap-3 border-t border-linha py-2.5 first:border-t-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-medium">{l.descricao}</p>
                    <p className="text-[12.5px] text-tinta-3">
                      {l.categoria} · {dataCurta(l.vencimento)} · {l.pagoEm ? (l.tipo === "ENTRADA" ? "recebido" : "pago") : "pendente"}
                    </p>
                  </div>
                  <span className={`num text-[14px] ${l.tipo === "ENTRADA" ? "text-ok" : ""}`}>
                    {l.tipo === "ENTRADA" ? "+" : "−"}
                    {brl(l.valor)}
                  </span>
                  {l.pagoEm && (
                    <Form
                      acao={async () => {
                        "use server";
                        return marcarPagoPessoal(l.id, false);
                      }}
                    >
                      <Enviar className="btn btn-fantasma btn-sm" pendente="…">
                        Desfazer
                      </Enviar>
                    </Form>
                  )}
                  <Form
                      acao={async () => {
                        "use server";
                        return apagarLancamento(l.id);
                      }}
                    >
                    <Confirmar texto="Apagar?">Apagar</Confirmar>
                  </Form>
                </li>
              ))}
            </ul>
          )}
        </Caixa>
      </div>
    </>
  );
}
