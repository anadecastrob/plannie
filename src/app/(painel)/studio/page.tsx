import { salvarImposto } from "@/acoes/financas";
import { salvarAssinatura, salvarDadosStudio } from "@/acoes/studio";
import { Enviar, Form } from "@/components/cliente";
import { Caixa, Cabecalho, Campo } from "@/components/ui";
import { configStudio } from "@/lib/config";
import { numeroLegivel } from "@/lib/telefone";
import { CAMPOS_MODELO, preencherModelo } from "@/lib/studio";

export const metadata = { title: "Dados do studio" };

export default async function DadosStudio() {
  const c = await configStudio();
  const exemplo = preencherModelo(c.modeloCobranca, { nome: "Mariana Souza", descricao: "Mensalidade", valor: 14990, vencimento: new Date(), pix: c.pix, empresa: c.empresa || "Seu studio", link: c.linkAutomatico ? "https://central.seudominio.com/pagar/exemplo" : null });
  return (
    <>
      <Cabecalho sobre="Sistema" titulo="Dados do studio" sub="Vão no contrato (como CONTRATADO), na mensagem de cobrança e nos avisos de site fora do ar." />
      <Form acao={salvarDadosStudio} className="grid gap-6 xl:grid-cols-2">
        <Caixa titulo="O studio" icone="studio">
          <div className="flex flex-col gap-4">
            <Campo rotulo="Nome do studio">
              <input name="empresa" className="campo" defaultValue={c.empresa} maxLength={120} />
            </Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Responsável (quem assina)">
                <input name="responsavel" className="campo" defaultValue={c.responsavel} maxLength={120} />
              </Campo>
              <Campo rotulo="CPF ou CNPJ">
                <input name="documento" className="campo num" defaultValue={c.documento} maxLength={30} />
              </Campo>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="E-mail">
                <input name="email" type="email" className="campo" defaultValue={c.email} />
              </Campo>
              <Campo rotulo="WhatsApp">
                <input name="whatsapp" className="campo num" defaultValue={c.whatsapp ? numeroLegivel(c.whatsapp) : ""} />
              </Campo>
            </div>
            <Campo rotulo="Endereço">
              <input name="endereco" className="campo" defaultValue={c.endereco} />
            </Campo>
            <Campo rotulo="Cidade/UF" dica="Também vira o foro e o local de assinatura sugeridos no contrato.">
              <input name="cidade" className="campo" defaultValue={c.cidade} placeholder="São Paulo/SP" />
            </Campo>
          </div>
        </Caixa>

        <div className="flex flex-col gap-6">
          <Caixa titulo="Cobrança" icone="cobrar">
            <div className="flex flex-col gap-4">
              <Campo rotulo="Chave Pix" dica="Use a chave do CNPJ: o cliente vê o nome da empresa ao pagar.">
                <input name="pix" className="campo" defaultValue={c.pix} maxLength={140} />
              </Campo>
              <Campo rotulo="Mensagem de cobrança" dica={`Campos: ${CAMPOS_MODELO.map((x) => x.chave).join(" ")}`}>
                <textarea name="modeloCobranca" rows={6} className="campo" defaultValue={c.modeloCobranca} maxLength={2000} />
              </Campo>
              <label className="flex items-start gap-3 rounded-[12px] border border-linha p-3.5 text-[14px]">
                <input type="checkbox" name="linkAutomatico" defaultChecked={c.linkAutomatico} className="mt-1 accent-[var(--acao)]" />
                <span>
                  <span className="font-semibold">Gerar o link de pagamento sozinho</span>
                  <span className="block text-[13px] text-tinta-3">
                    Cada fatura que vence em até 10 dias ganha um link do checkout ligado em Conexões (InfinitePay, Mercado Pago…), e o {"{link}"} entra na mensagem de cobrança. Quando o cliente paga, a fatura vira paga sozinha.
                  </span>
                </span>
              </label>
              <div>
                <p className="rotulo mb-1.5">Como o cliente recebe</p>
                <p className="whitespace-pre-wrap rounded-[14px] rounded-tl-[4px] bg-ok-suave px-4 py-3 text-[14px]">{exemplo}</p>
              </div>
            </div>
          </Caixa>
          <Caixa titulo="Aviso de site fora do ar" icone="alerta">
            <Campo rotulo="Webhook do Discord" dica={c.discordWebhook ? "Já tem um webhook salvo. Deixe vazio para manter, ou cole outro para trocar." : "No Discord: Configurações do canal → Integrações → Webhooks → Novo webhook → Copiar URL."}>
              <input name="discordWebhook" className="campo" placeholder={c.discordWebhook ? "•••••••• (salvo)" : "https://discord.com/api/webhooks/…"} autoComplete="off" />
            </Campo>
            {c.discordWebhook && (
              <label className="mt-3 flex items-center gap-2 text-[14px]">
                <input type="checkbox" name="removerWebhook" className="accent-[var(--acao)]" /> Remover o webhook salvo
              </label>
            )}
          </Caixa>
          <Enviar className="btn btn-acao btn-lg self-start">Salvar</Enviar>
        </div>
      </Form>

      <Form acao={salvarImposto} className="mt-6 grid gap-6 xl:grid-cols-2">
        <div id="imposto" className="scroll-mt-6">
          <Caixa titulo="Imposto estimado" sub="Todo mês entra em A pagar o imposto sobre o que você recebeu no mês anterior, com vencimento no mês seguinte." icone="escudo">
            <div className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Campo rotulo="Nome">
                  <input name="impostoNome" className="campo" defaultValue={c.impostoNome} placeholder="DAS" maxLength={40} />
                </Campo>
                <Campo rotulo="Percentual (%)">
                  <input name="impostoPercentual" className="campo num" inputMode="decimal" defaultValue={c.impostoPercentual ? String(c.impostoPercentual).replace(".", ",") : ""} placeholder="0 = não estimar" />
                </Campo>
                <Campo rotulo="Vence no dia">
                  <input name="impostoDia" type="number" min={1} max={31} className="campo num" defaultValue={c.impostoDia} />
                </Campo>
              </div>
              <p className="text-[13px] text-tinta-3">
                O percentual depende do regime e do anexo da empresa: peça para a contabilidade. É só uma estimativa para você guardar o dinheiro; quando chegar a guia, ajuste o valor na conta (ela para de se recalcular). MEI paga valor fixo: cadastre como conta fixa em A pagar e deixe o percentual em 0.
              </p>
              <Enviar className="btn btn-acao self-start">Salvar imposto</Enviar>
            </div>
          </Caixa>
        </div>
      </Form>

      <Form acao={salvarAssinatura} className="mt-6 grid gap-6 xl:grid-cols-2">
        <div id="assinatura" className="scroll-mt-6 xl:col-span-2">
          <Caixa titulo="Assinatura dos e-mails" sub="Vai no fim de todo e-mail que o painel manda. A assinatura da Hostinger (ou do Gmail) só entra no que você escreve no webmail; aqui é a do sistema." icone="email">
            <div className="grid gap-6 xl:grid-cols-2">
              <div className="flex flex-col gap-3">
                <Campo rotulo="HTML da assinatura" dica="Cole o HTML da assinatura (o mesmo da Hostinger). As imagens precisam de link público (https://…). Vazio = só o nome do studio.">
                  <textarea name="assinaturaEmail" rows={12} className="campo num text-[12px]" defaultValue={c.assinaturaEmail} placeholder={'<table>…</table>'} spellCheck={false} />
                </Campo>
                <div className="flex flex-wrap gap-2">
                  <Enviar className="btn btn-acao" name="acao" value="salvar">
                    Salvar assinatura
                  </Enviar>
                  <Enviar className="btn btn-linha" name="acao" value="testar" pendente="Enviando…">
                    Salvar e mandar um teste para mim
                  </Enviar>
                </div>
              </div>
              <div>
                <p className="rotulo mb-2">Como fica (depois de salvar)</p>
                {c.assinaturaEmail ? (
                  <iframe title="Prévia da assinatura" sandbox="" srcDoc={`<!doctype html><meta charset="utf-8"><body style="margin:16px;background:#fff;font:15px/1.6 Arial,sans-serif;color:#151515">${c.assinaturaEmail}</body>`} className="h-[220px] w-full rounded-[12px] border border-linha bg-white" />
                ) : (
                  <p className="rounded-[12px] border border-dashed border-linha-forte p-5 text-[14px] text-tinta-3">Sem assinatura: os e-mails terminam com &quot;{c.empresa || "Meu negócio"}&quot;.</p>
                )}
              </div>
            </div>
          </Caixa>
        </div>
      </Form>
    </>
  );
}
