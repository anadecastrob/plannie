import { apagarFreela } from "@/acoes/financas";
import { Confirmar, Copiar } from "@/components/cliente";
import { FormDespesa, FormFreela, TopoFinanceiro } from "@/components/financas";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Avatar, Cabecalho, Vazio } from "@/components/ui";
import { dataCurta, diaMes, hoje } from "@/lib/datas";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { atrasados, opcoesContas } from "@/lib/financas";
import { estadoDespesa } from "@/lib/rotulos";
import { linkWhatsApp } from "@/lib/studio";

export const metadata = { title: "Freelas" };

export default async function Freelas() {
  const [freelas, somas, op, atr] = await Promise.all([
    db.freela.findMany({
      orderBy: [{ ativo: "desc" }, { nome: "asc" }],
      include: { despesas: { where: { status: { not: "CANCELADA" } }, orderBy: { vencimento: "desc" }, take: 4, include: { projeto: { select: { id: true, nome: true } } } } },
    }),
    db.despesa.groupBy({ by: ["freelaId", "status"], where: { freelaId: { not: null }, status: { not: "CANCELADA" } }, _sum: { valor: true }, _count: { _all: true } }),
    opcoesContas(),
    atrasados(),
  ]);
  const total = (id: string, status: string) => somas.find((s) => s.freelaId === id && s.status === status)?._sum.valor ?? 0;
  const hojeMs = hoje().getTime();
  const pagoTodos = somas.filter((s) => s.status === "PAGA").reduce((a, s) => a + (s._sum.valor ?? 0), 0);

  return (
    <>
      <Cabecalho
        sobre="Studio"
        titulo="Freelas"
        sub={`Quem trabalha com você. Ligue cada pagamento ao projeto para ver a margem. ${pagoTodos ? `Já foram ${brl(pagoTodos)} para freelas.` : ""}`}
        acoes={
          <Gaveta rotulo="Novo freela" titulo="Novo freela" descricao="Nome, o que faz e a chave Pix.">
            <FormFreela />
          </Gaveta>
        }
      />
      <TopoFinanceiro aba="/financeiro/freelas" contas={{ "/financeiro/receber": atr.receber, "/financeiro/pagar": atr.pagar }} />

      {freelas.length ? (
        <ul className="escalonado grid gap-4 lg:grid-cols-2">
          {freelas.map((f) => {
            const pago = total(f.id, "PAGA");
            const aPagar = total(f.id, "PENDENTE");
            const zap = linkWhatsApp(f.whatsapp);
            return (
              <li key={f.id} className={`caixa flex flex-col gap-4 p-5 ${f.ativo ? "" : "opacity-60"}`}>
                <div className="flex items-start gap-3.5">
                  <Avatar nome={f.nome} tamanho={44} />
                  <div className="min-w-0 flex-1">
                    <p className="display truncate text-[17px]">{f.nome}</p>
                    <p className="truncate text-[13px] text-tinta-3">{[f.funcao, !f.ativo && "parado"].filter(Boolean).join(" · ") || "Freela"}</p>
                  </div>
                  <div className="text-right">
                    <p className="num text-[18px] font-medium">{brl(pago)}</p>
                    <p className="text-[12px] text-tinta-3">pago no total</p>
                  </div>
                </div>
                {!!aPagar && (
                  <p className="flex items-center gap-2 rounded-[10px] bg-alerta-suave px-3 py-2 text-[13px] text-alerta">
                    <Icone nome="relogio" className="h-4 w-4" /> {brl(aPagar)} a pagar
                  </p>
                )}
                {!!f.despesas.length && (
                  <ul className="flex flex-col gap-2.5 border-t border-linha pt-3 text-[13px]">
                    {f.despesas.map((d) => {
                      const st = estadoDespesa(d, hojeMs);
                      return (
                        <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3">
                          <span className="truncate font-medium">{d.descricao}</span>
                          <span className="num text-right">{brl(d.valor)}</span>
                          <span className="col-span-2 flex items-center gap-2 text-[12px] text-tinta-3">
                            <span className="min-w-0 truncate">{[d.projeto?.nome, d.status === "PAGA" ? `pago em ${dataCurta(d.pagaEm)}` : `vence ${diaMes(d.vencimento)}`].filter(Boolean).join(" · ")}</span>
                            {d.status !== "PAGA" && <span className={`selo ${st.cor}`}>{st.nome}</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="mt-auto flex flex-wrap items-center gap-1.5">
                  <Gaveta rotulo="Lançar pagamento" icone="mais" botao="btn btn-acao btn-sm" titulo={`Pagamento para ${f.nome}`} descricao="Escolha o projeto para entrar na margem.">
                    <FormDespesa freelas={op.freelas} projetos={op.projetos} categoria="FREELA" freelaId={f.id} />
                  </Gaveta>
                  {f.pix && <Copiar texto={f.pix} rotulo="Copiar Pix" />}
                  {zap && (
                    <a href={zap} target="_blank" rel="noopener noreferrer" className="btn btn-linha btn-sm">
                      <Icone nome="mensagem" /> WhatsApp
                    </a>
                  )}
                  <Gaveta rotulo="Editar" icone={null} botao="btn btn-fantasma btn-sm" titulo="Editar freela">
                    <FormFreela f={f} />
                  </Gaveta>
                  {!pago && !aPagar && (
                    <form action={apagarFreela.bind(null, f.id)}>
                      <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Apagar mesmo?">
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
        <Vazio icone="usuarios" titulo="Nenhum freela ainda" texto="Cadastre quem trabalha com você (designer, dev, redação) com a chave Pix. Depois é só lançar o pagamento no projeto." />
      )}
    </>
  );
}
