import Link from "next/link";

import { TopoFinanceiro } from "@/components/financas";
import { Icone, type NomeIcone } from "@/components/icones";
import { Caixa, Cabecalho, Vazio } from "@/components/ui";
import { competenciaDe, ehCompetencia, mesAno } from "@/lib/datas";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { atrasados, historicoCaixa, impostoAGuardar, margemProjetos, porCategoria, prepararMes, resumoSaidas } from "@/lib/financas";
import { resumoDoMes } from "@/lib/studio";

export const metadata = { title: "Financeiro" };

const curto = (comp: string) => new Date(`${comp}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");
const sinal = (n: number) => (n < 0 ? `−${brl(-n)}` : brl(n));

export default async function Financeiro({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const atual = competenciaDe();
  const { mes } = await searchParams;
  const comp = ehCompetencia(mes) ? mes : atual;
  await prepararMes(atual);
  const [entradas, saidas, hist, cats, imposto, margens, atr] = await Promise.all([
    resumoDoMes(comp),
    resumoSaidas(comp),
    historicoCaixa(6, comp > atual ? atual : comp),
    porCategoria(comp),
    impostoAGuardar(comp),
    margemProjetos(),
    atrasados(),
  ]);
  const projetos = margens.length ? await db.projeto.findMany({ where: { id: { in: margens.map((m) => m.projetoId) } }, select: { id: true, nome: true, cliente: { select: { nome: true } } } }) : [];
  const linhasMargem = margens
    .map((m) => ({ ...m, p: projetos.find((p) => p.id === m.projetoId) }))
    .filter((m) => m.p && (m.custos || m.aPagar))
    .sort((a, b) => b.recebido - a.recebido)
    .slice(0, 10);

  const entrou = entradas.recebido.valor;
  const saiu = saidas.pago.valor;
  const sobra = entrou - saiu;
  const previsto = entrou + entradas.aReceber.valor - (saiu + saidas.aPagar.valor);
  const topo = Math.max(1, ...hist.flatMap((h) => [h.entrou, h.saiu]));
  const topoCat = Math.max(1, ...cats.map((c) => c.valor));
  const totalCat = cats.reduce((s, c) => s + c.valor, 0);

  const cartoes: { rotulo: string; valor: string; texto: string; href: string; cor?: string }[] = [
    { rotulo: "Entrou", valor: brl(entrou), texto: entradas.aReceber.valor ? `+ ${brl(entradas.aReceber.valor)} a receber` : `${entradas.recebido.quantas} pagamento(s)`, href: `/financeiro/receber${comp !== atual ? `?mes=${comp}` : ""}` },
    { rotulo: "Saiu", valor: brl(saiu), texto: saidas.aPagar.valor ? `+ ${brl(saidas.aPagar.valor)} a pagar` : `${saidas.pago.quantas} conta(s) paga(s)`, href: `/financeiro/pagar${comp !== atual ? `?mes=${comp}` : ""}` },
    { rotulo: "Sobrou", valor: sinal(sobra), texto: `Fechando o mês: ${sinal(previsto)}`, href: "#caixa", cor: sobra < 0 ? "text-erro" : "" },
    imposto
      ? { rotulo: `Guardar para ${imposto.nome}`, valor: brl(imposto.valor), texto: `${String(imposto.percentual).replace(".", ",")}% do que entrou`, href: "/studio#imposto" }
      : { rotulo: "Recorrente (MRR)", valor: brl(entradas.mrr.valor), texto: `${entradas.mrr.quantas} mensalidade(s)`, href: "/financeiro/receber" },
  ];

  return (
    <>
      <Cabecalho sobre="Studio" titulo="Financeiro" sub="O que entrou, o que saiu e o que sobrou. Cobranças em A receber; impostos, ferramentas, VPS e freelas em A pagar." />
      <TopoFinanceiro aba="/financeiro" comp={comp} atual={atual} contas={{ "/financeiro/receber": atr.receber, "/financeiro/pagar": atr.pagar }} />

      <section className="escalonado mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cartoes.map((x) => (
          <Link key={x.rotulo} href={x.href} className="caixa caixa-viva hachura p-5">
            <p className="rotulo">{x.rotulo}</p>
            <p className={`num mt-2 text-[28px] font-medium leading-none ${x.cor ?? ""}`}>{x.valor}</p>
            <p className="mt-2 text-[13px] text-tinta-3">{x.texto}</p>
          </Link>
        ))}
      </section>

      {(atr.receber > 0 || atr.pagar > 0) && (
        <div className="mb-8 flex flex-wrap gap-3">
          {atr.receber > 0 && (
            <Link href="/financeiro/receber" className="caixa caixa-viva flex items-center gap-3 border-erro/40 bg-erro-suave/60 px-4 py-3 text-[14px]">
              <Icone nome="alerta" className="h-4 w-4 text-erro" /> {brl(entradas.atrasado.valor)} de clientes em atraso
            </Link>
          )}
          {atr.pagar > 0 && (
            <Link href="/financeiro/pagar" className="caixa caixa-viva flex items-center gap-3 border-erro/40 bg-erro-suave/60 px-4 py-3 text-[14px]">
              <Icone nome="alerta" className="h-4 w-4 text-erro" /> {brl(saidas.atrasado.valor)} em contas atrasadas
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Caixa titulo="Caixa dos últimos 6 meses" sub="Pela data em que o dinheiro entrou ou saiu." icone="financeiro" className="scroll-mt-6">
          <div id="caixa" className="mb-4 flex gap-4 text-[13px] text-tinta-2">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--serie-entrou)]" /> Entrou
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--serie-saiu)]" /> Saiu
            </span>
          </div>
          <div className="grid h-[190px] grid-cols-6 items-end gap-3 sm:gap-6" role="img" aria-label="Entrou e saiu por mês">
            {hist.map((h) => (
              <Link
                key={h.comp}
                href={`/financeiro?mes=${h.comp}`}
                title={`${mesAno(h.comp)}: entrou ${brl(h.entrou)}, saiu ${brl(h.saiu)}, sobrou ${sinal(h.entrou - h.saiu)}`}
                className={`group flex h-full flex-col justify-end gap-1.5 rounded-[8px] ${h.comp === comp ? "" : "opacity-80 hover:opacity-100"}`}
              >
                <span className="num text-center text-[11px] text-tinta-3 opacity-0 transition-opacity group-hover:opacity-100">{sinal(h.entrou - h.saiu)}</span>
                <span className="flex flex-1 items-end justify-center gap-[2px]">
                  <span className="w-full max-w-[22px] rounded-t-[4px] bg-[var(--serie-entrou)]" style={{ height: `${h.entrou ? Math.max(3, (h.entrou / topo) * 100) : 0}%` }} />
                  <span className="w-full max-w-[22px] rounded-t-[4px] bg-[var(--serie-saiu)]" style={{ height: `${h.saiu ? Math.max(3, (h.saiu / topo) * 100) : 0}%` }} />
                </span>
                <span className={`border-t border-linha pt-1.5 text-center text-[12px] ${h.comp === comp ? "font-semibold text-tinta" : "text-tinta-3"}`}>{curto(h.comp)}</span>
              </Link>
            ))}
          </div>
          <div className="sr-only"><table>
            <caption>Entrou e saiu por mês</caption>
            <thead>
              <tr>
                <th>Mês</th>
                <th>Entrou</th>
                <th>Saiu</th>
                <th>Sobrou</th>
              </tr>
            </thead>
            <tbody>
              {hist.map((h) => (
                <tr key={h.comp}>
                  <td>{mesAno(h.comp)}</td>
                  <td>{brl(h.entrou)}</td>
                  <td>{brl(h.saiu)}</td>
                  <td>{sinal(h.entrou - h.saiu)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </Caixa>

        <Caixa titulo="Para onde vai" sub={`Contas de ${mesAno(comp).toLowerCase()}, pagas ou não.`} icone="cartao">
          {cats.length ? (
            <ul className="flex flex-col gap-3.5">
              {cats.map((c) => (
                <li key={c.id}>
                  <Link href={`/financeiro/pagar?${comp !== atual ? `mes=${comp}&` : ""}cat=${c.id}`} className="group block">
                    <span className="mb-1.5 flex items-center gap-2 text-[14px]">
                      <Icone nome={c.icone as NomeIcone} className="h-4 w-4 text-tinta-3" />
                      <span className="flex-1 font-medium group-hover:underline">{c.nome}</span>
                      <span className="text-[12px] text-tinta-3">{Math.round((c.valor / totalCat) * 100)}%</span>
                      <span className="num w-[96px] text-right font-medium">{brl(c.valor)}</span>
                    </span>
                    <span className="block h-2 overflow-hidden rounded-full bg-rebaixo">
                      <span className="block h-full rounded-full bg-[var(--serie-saiu)]" style={{ width: `${Math.max(2, (c.valor / topoCat) * 100)}%` }} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Vazio icone="cartao" titulo="Nenhuma conta neste mês" texto="Cadastre a VPS, as assinaturas e o imposto em A pagar." acao={<Link href="/financeiro/pagar" className="btn btn-acao">Abrir A pagar</Link>} />
          )}
        </Caixa>
      </div>

      <Caixa titulo="Margem por projeto" sub="Desde o começo: o que o cliente pagou menos o que saiu para o projeto (freelas, licenças, domínio). Ligue a conta ao projeto para ela entrar aqui." icone="projetos" corpo="p-0" className="mt-6">
        {linhasMargem.length ? (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Projeto</th>
                  <th className="text-right">Recebido</th>
                  <th className="text-right">Custos</th>
                  <th className="text-right">Margem</th>
                </tr>
              </thead>
              <tbody>
                {linhasMargem.map((m) => (
                  <tr key={m.projetoId}>
                    <td>
                      <Link href={`/projetos/${m.projetoId}`} className="font-semibold hover:underline">
                        {m.p!.nome}
                      </Link>
                      <span className="block text-[12px] text-tinta-3">{m.p!.cliente.nome}</span>
                    </td>
                    <td className="num text-right">
                      {brl(m.recebido)}
                      {!!m.aReceber && <span className="block text-[12px] text-tinta-3">+ {brl(m.aReceber)} a receber</span>}
                    </td>
                    <td className="num text-right">
                      {brl(m.custos)}
                      {!!m.aPagar && <span className="block text-[12px] text-tinta-3">+ {brl(m.aPagar)} a pagar</span>}
                    </td>
                    <td className={`num text-right font-semibold ${m.margem < 0 ? "text-erro" : ""}`}>
                      {sinal(m.margem)}
                      {m.pct !== null && <span className="block text-[12px] font-normal text-tinta-3">{m.pct}%</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-5">
            <Vazio icone="projetos" titulo="Nenhum custo ligado a projeto ainda" texto="Quando pagar um freela ou uma licença para um cliente, escolha o projeto na conta." />
          </div>
        )}
      </Caixa>
    </>
  );
}
