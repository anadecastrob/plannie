import Link from "next/link";

import { apagarFixa, mudarFixa } from "@/acoes/financas";
import { Confirmar } from "@/components/cliente";
import { FormDespesa, FormFixa, LinhaDespesa, TopoFinanceiro } from "@/components/financas";
import { Gaveta } from "@/components/gaveta";
import { Icone, type NomeIcone } from "@/components/icones";
import { Caixa, Cabecalho, Vazio } from "@/components/ui";
import { configStudio } from "@/lib/config";
import { competenciaDe, diaMes, ehCompetencia, hoje, limitesMes, mesAno, vencimentoNoMes } from "@/lib/datas";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { atrasados, INCLUI_DESPESA, opcoesContas, prepararMes, resumoSaidas } from "@/lib/financas";
import { CATEGORIAS_DESPESA, categoriaDespesa, nomeFormaPagar, quandoVence, statusMensalidade } from "@/lib/rotulos";

export const metadata = { title: "A pagar" };

export default async function APagar({ searchParams }: { searchParams: Promise<{ mes?: string; cat?: string }> }) {
  const atual = competenciaDe();
  const { mes, cat } = await searchParams;
  const comp = ehCompetencia(mes) ? mes : atual;
  const categoria = CATEGORIAS_DESPESA.find((c) => c.id === cat)?.id;
  await prepararMes(atual);
  const { inicio, fim } = limitesMes(comp);
  const futuro = comp > atual;
  const filtro = categoria ? { categoria } : {};
  const [resumo, contas, antigas, fixas, op, atr, cfg] = await Promise.all([
    resumoSaidas(comp),
    db.despesa.findMany({ where: { ...filtro, vencimento: { gte: inicio, lte: fim }, status: { not: "CANCELADA" } }, orderBy: [{ status: "desc" }, { vencimento: "asc" }], include: INCLUI_DESPESA }),
    comp === atual ? db.despesa.findMany({ where: { ...filtro, status: "PENDENTE", vencimento: { lt: inicio } }, orderBy: { vencimento: "asc" }, include: INCLUI_DESPESA }) : Promise.resolve([]),
    db.despesaFixa.findMany({ orderBy: [{ status: "asc" }, { diaVencimento: "asc" }], include: { freela: { select: { nome: true } }, projeto: { select: { nome: true } } } }),
    opcoesContas(),
    atrasados(),
    configStudio(),
  ]);
  const mesNum = Number(comp.slice(5, 7));
  const previstas = futuro
    ? fixas.filter(
        (f) =>
          f.status === "ATIVA" &&
          (!categoria || f.categoria === categoria) &&
          f.inicio <= fim &&
          (!f.fim || f.fim >= inicio) &&
          competenciaDe(f.inicio) <= comp &&
          (f.frequencia === "MENSAL" || f.mesVencimento === mesNum) &&
          !contas.some((d) => d.despesaFixaId === f.id),
      )
    : [];
  const hojeMs = hoje().getTime();
  const ativas = fixas.filter((f) => f.status === "ATIVA");
  const porMes = ativas.reduce((s, f) => s + (f.frequencia === "ANUAL" ? Math.round(f.valor / 12) : f.valor), 0);
  const pendentes = contas.filter((d) => d.status === "PENDENTE");
  const pagas = contas.filter((d) => d.status === "PAGA");

  return (
    <>
      <Cabecalho
        sobre="Studio"
        titulo="A pagar"
        sub="Impostos, VPS, assinaturas, licenças e freelas. Conta fixa vira conta todo mês (ou todo ano), sozinha e nunca em dobro."
        acoes={
          <>
            <Gaveta rotulo="Nova conta fixa" icone="repetir" botao="btn btn-linha" titulo="Nova conta fixa" descricao="VPS, Claude, contador, domínio, licença anual…">
              <FormFixa freelas={op.freelas} projetos={op.projetos} />
            </Gaveta>
            <Gaveta rotulo="Nova conta" titulo="Nova conta" descricao="Conta de uma vez: freela de um projeto, licença, compra.">
              <FormDespesa freelas={op.freelas} projetos={op.projetos} />
            </Gaveta>
          </>
        }
      />
      <TopoFinanceiro aba="/financeiro/pagar" comp={comp} atual={atual} contas={{ "/financeiro/receber": atr.receber, "/financeiro/pagar": atr.pagar }} />

      <section className="escalonado mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="caixa hachura p-5">
          <p className="rotulo">Contas fixas</p>
          <p className="num mt-2 text-[28px] font-medium leading-none">{brl(porMes)}</p>
          <p className="mt-2 text-[13px] text-tinta-3">por mês · {ativas.length} ativa(s)</p>
        </div>
        <div className="caixa hachura p-5">
          <p className="rotulo">{futuro ? "Previsto" : "A pagar no mês"}</p>
          <p className="num mt-2 text-[28px] font-medium leading-none">{brl(resumo.aPagar.valor + previstas.reduce((s, f) => s + f.valor, 0))}</p>
          <p className="mt-2 text-[13px] text-tinta-3">{resumo.aPagar.quantas + previstas.length} conta(s)</p>
        </div>
        <div className="caixa hachura p-5">
          <p className="rotulo">Pago no mês</p>
          <p className="num mt-2 text-[28px] font-medium leading-none">{brl(resumo.pago.valor)}</p>
          <p className="mt-2 text-[13px] text-tinta-3">{resumo.pago.quantas} conta(s)</p>
        </div>
        <div className={`caixa hachura p-5 ${resumo.atrasado.valor ? "border-erro/40" : ""}`}>
          <p className="rotulo">Atrasado (total)</p>
          <p className={`num mt-2 text-[28px] font-medium leading-none ${resumo.atrasado.valor ? "text-erro" : ""}`}>{brl(resumo.atrasado.valor)}</p>
          <p className="mt-2 text-[13px] text-tinta-3">{resumo.atrasado.quantas} conta(s) vencida(s)</p>
        </div>
      </section>

      <div className="mb-5 flex flex-wrap items-center gap-1.5" aria-label="Filtrar por categoria">
        <Link href={`/financeiro/pagar${comp !== atual ? `?mes=${comp}` : ""}`} className={`btn btn-sm ${!categoria ? "btn-acao" : "btn-linha"}`}>
          Todas
        </Link>
        {CATEGORIAS_DESPESA.map((c) => (
          <Link key={c.id} href={`/financeiro/pagar?${comp !== atual ? `mes=${comp}&` : ""}cat=${c.id}`} className={`btn btn-sm ${categoria === c.id ? "btn-acao" : "btn-linha"}`}>
            <Icone nome={c.icone as NomeIcone} className="h-3.5 w-3.5" /> {c.nome}
          </Link>
        ))}
      </div>

      {!!antigas.length && (
        <Caixa titulo="Atrasadas de meses anteriores" icone="alerta" corpo="p-0" className="mb-6 border-erro/30">
          <ul className="divide-y divide-linha">
            {antigas.map((d) => (
              <LinhaDespesa key={d.id} d={d} hojeMs={hojeMs} freelas={op.freelas} projetos={op.projetos} />
            ))}
          </ul>
        </Caixa>
      )}

      <Caixa titulo={`Contas de ${mesAno(comp).toLowerCase()}${categoria ? ` · ${categoriaDespesa(categoria).nome}` : ""}`} icone="cartao" corpo="p-0" className="mb-8">
        {contas.length || previstas.length ? (
          <ul className="divide-y divide-linha">
            {[...pendentes, ...pagas].map((d) => (
              <LinhaDespesa key={d.id} d={d} hojeMs={hojeMs} freelas={op.freelas} projetos={op.projetos} />
            ))}
            {previstas.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-4 px-5 py-4 opacity-70">
                <span className="icone-chip icone-chip-sm">
                  <Icone nome="agenda" className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{f.descricao}</span>
                  <span className="block truncate text-[13px] text-tinta-3">
                    {[f.freela?.nome ?? f.fornecedor, categoriaDespesa(f.categoria).nome, `vence ${diaMes(vencimentoNoMes(comp, f.diaVencimento))}`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="selo">Prevista</span>
                <span className="num w-[104px] text-right text-[16px] font-medium">{brl(f.valor)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="p-5">
            <Vazio icone="cartao" titulo={categoria ? "Nada nesta categoria" : "Nenhuma conta neste mês"} texto="Comece pelas fixas: VPS, Claude, contador. Elas entram sozinhas todo mês." />
          </div>
        )}
      </Caixa>

      <Caixa titulo="Contas fixas" sub="Mudou o valor? Edite aqui: vale a partir da próxima conta." icone="repetir" corpo="p-0">
        {fixas.length ? (
          <ul className="divide-y divide-linha">
            {fixas.map((f) => {
              const c = categoriaDespesa(f.categoria);
              const st = statusMensalidade(f.status);
              return (
                <li key={f.id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 ${f.status === "ATIVA" ? "" : "opacity-60"}`}>
                  <span className="icone-chip icone-chip-sm" title={c.nome}>
                    <Icone nome={c.icone as NomeIcone} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1 basis-[220px]">
                    <p className="truncate text-[15px] font-semibold">{f.descricao}</p>
                    <p className="truncate text-[13px] text-tinta-3">
                      {[f.freela?.nome ?? f.fornecedor, f.projeto?.nome, c.nome, quandoVence(f), f.automatica ? `automática${f.forma ? ` (${nomeFormaPagar(f.forma).toLowerCase()})` : ""}` : nomeFormaPagar(f.forma)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <span className={`selo ${st.cor}`}>{st.nome}</span>
                  <span className="num w-[104px] text-right text-[16px] font-medium">
                    {brl(f.valor)}
                    <span className="block text-[11px] font-normal text-tinta-3">{f.frequencia === "ANUAL" ? "por ano" : "por mês"}</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Gaveta rotulo="Editar" icone={null} botao="btn btn-linha btn-sm" titulo="Editar conta fixa">
                      <FormFixa f={f} freelas={op.freelas} projetos={op.projetos} />
                    </Gaveta>
                    {f.status === "ATIVA" ? (
                      <form action={mudarFixa.bind(null, f.id, "PAUSADA")}>
                        <button className="btn btn-fantasma btn-sm">Pausar</button>
                      </form>
                    ) : (
                      <form action={mudarFixa.bind(null, f.id, "ATIVA")}>
                        <button className="btn btn-fantasma btn-sm">Reativar</button>
                      </form>
                    )}
                    {f.status !== "ENCERRADA" ? (
                      <form action={mudarFixa.bind(null, f.id, "ENCERRADA")}>
                        <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Encerrar? Para de gerar.">
                          Encerrar
                        </Confirmar>
                      </form>
                    ) : (
                      <form action={apagarFixa.bind(null, f.id)}>
                        <Confirmar className="btn btn-fantasma btn-sm text-erro" texto="Apagar? As pagas ficam.">
                          Apagar
                        </Confirmar>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="p-5">
            <Vazio icone="repetir" titulo="Nenhuma conta fixa" texto="Exemplos: VPS Hostinger (todo dia 5, cartão, automática), Claude (todo mês), contador, domínio (todo ano)." />
          </div>
        )}
      </Caixa>

      {!cfg.impostoPercentual && (
        <p className="mt-4 text-[13px] text-tinta-3">
          Dica: em{" "}
          <Link href="/studio#imposto" className="link">
            Dados do studio
          </Link>{" "}
          você informa o percentual do imposto (ex.: o do DAS) e ele entra aqui todo mês, calculado sobre o que você recebeu.
        </p>
      )}
    </>
  );
}
