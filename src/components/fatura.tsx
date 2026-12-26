import { cancelarFatura, desfazerPagamento, linkDaFatura } from "@/acoes/studio";
import { Confirmar } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { BotaoAcao } from "@/components/studio-cliente";
import { FormPagar } from "@/components/studio-forms";
import { Avatar } from "@/components/ui";
import type { ConfigStudio } from "@/lib/config";
import { dataCurta, diaMes, mesAno } from "@/lib/datas";
import { brl } from "@/lib/etapas";
import { estadoFatura, nomeForma, nomeTipoFatura } from "@/lib/rotulos";
import { linkWhatsApp, mensagemFatura } from "@/lib/studio";

export type FaturaLinha = {
  id: string;
  tipo: string;
  descricao: string;
  valor: number;
  vencimento: Date;
  competencia: string | null;
  status: string;
  pagaEm: Date | null;
  forma: string | null;
  cobranca: { token: string; status: string } | null;
  cliente: { id: string; nome: string; whatsapp: string | null };
};

/** Uma cobrança na lista, com as ações: cobrar no WhatsApp, link, pagar, cancelar. */
export function LinhaFatura({ f, cfg, base, hojeMs, mostrarCliente = true, temCheckout }: { f: FaturaLinha; cfg: ConfigStudio; base: string; hojeMs: number; mostrarCliente?: boolean; temCheckout: boolean }) {
  const st = estadoFatura(f, hojeMs);
  const linkPag = f.cobranca && ["ABERTA", "PENDENTE"].includes(f.cobranca.status) ? `${base}/pagar/${f.cobranca.token}` : null;
  const zap = f.status === "PENDENTE" ? linkWhatsApp(f.cliente.whatsapp, mensagemFatura(f, f.cliente, cfg, linkPag)) : null;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      {mostrarCliente && <Avatar nome={f.cliente.nome} tamanho={38} />}
      <div className="min-w-0 flex-1 basis-[220px]">
        <p className="truncate text-[15px] font-semibold">
          {mostrarCliente ? (
            <a href={`/clientes/${f.cliente.id}`} className="hover:underline">
              {f.cliente.nome}
            </a>
          ) : (
            f.descricao
          )}
        </p>
        <p className="truncate text-[13px] text-tinta-3">
          {[mostrarCliente && f.descricao, nomeTipoFatura(f.tipo), f.competencia && mesAno(f.competencia), f.status === "PAGA" ? `pago em ${dataCurta(f.pagaEm)}${f.forma ? ` · ${nomeForma(f.forma)}` : ""}` : `vence ${diaMes(f.vencimento)}`]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <span className={`selo ${st.cor}`}>{st.nome}</span>
      <span className="num w-[104px] text-right text-[16px] font-medium">{brl(f.valor)}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {f.status === "PENDENTE" && (
          <>
            {zap ? (
              <a href={zap} target="_blank" rel="noopener noreferrer" className="btn btn-linha btn-sm">
                <Icone nome="mensagem" /> Cobrar
              </a>
            ) : (
              <span className="text-[12px] text-tinta-3" title="Cadastre o WhatsApp do cliente">
                sem WhatsApp
              </span>
            )}
            {temCheckout && !linkPag && (
              <BotaoAcao acao={linkDaFatura.bind(null, f.id)} copiarDe="link">
                Gerar link
              </BotaoAcao>
            )}
            <Gaveta rotulo="Recebi" icone={null} botao="btn btn-acao btn-sm" titulo="Registrar pagamento" descricao={`${f.descricao} · ${brl(f.valor)}`} largura={420}>
              <FormPagar id={f.id} />
            </Gaveta>
            <form action={cancelarFatura.bind(null, f.id)}>
              <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Cancelar mesmo?">
                Cancelar
              </Confirmar>
            </form>
          </>
        )}
        {f.status === "PAGA" && (
          <form action={desfazerPagamento.bind(null, f.id)}>
            <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Voltar para pendente?">
              Desfazer
            </Confirmar>
          </form>
        )}
      </div>
    </li>
  );
}
