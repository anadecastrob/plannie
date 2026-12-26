import "server-only";

import { configStudio } from "@/lib/config";
import { dadosVazios, normalizarDados, soDigitos, type DadosContrato } from "@/lib/contrato/modelo";
import { isoDia } from "@/lib/datas";
import { db } from "@/lib/db";

/** Contrato novo já com os seus dados (Dados do studio) e, se houver, os do cliente. */
export async function contratoNovo(clienteId?: string | null): Promise<{ dados: DadosContrato; titulo: string; clienteId: string | null }> {
  const cfg = await configStudio();
  const d = dadosVazios(isoDia());
  const docStudio = soDigitos(cfg.documento);
  d.contratado_tipo = docStudio.length === 14 ? "pj" : "pf";
  d.contratado_nome = cfg.empresa && docStudio.length === 14 ? cfg.empresa : cfg.responsavel || cfg.empresa;
  d.contratado_documento = docStudio;
  d.contratado_endereco = [cfg.endereco, cfg.cidade].filter(Boolean).join(", ");
  d.contratado_email = cfg.email;
  d.foro_cidade_uf = cfg.cidade;
  d.local_assinatura = cfg.cidade.split("/")[0]?.trim() ?? "";
  d.forma_pagamento = "Pix";
  const c = clienteId ? await db.cliente.findUnique({ where: { id: clienteId }, include: { projetos: { orderBy: { criadoEm: "asc" }, take: 1 } } }) : null;
  if (!c) return { dados: d, titulo: "", clienteId: null };
  const doc = soDigitos(c.documento ?? "");
  d.contratante_tipo = doc.length === 14 ? "pj" : "pf";
  d.contratante_nome = d.contratante_tipo === "pj" ? (c.empresa ?? c.nome) : c.nome;
  d.contratante_documento = doc;
  d.contratante_endereco = [c.endereco, c.cidade].filter(Boolean).join(", ");
  const p = c.projetos[0];
  if (p) {
    if (p.tipo === "AUTOMACAO") Object.assign(d, { tipo_projeto: "automação", tipo_projeto_genero: "f" });
    if (p.tipo === "SISTEMA") Object.assign(d, { tipo_projeto: "sistema web", tipo_projeto_genero: "m" });
    if (p.valorImplantacao) d.valor_total_centavos = p.valorImplantacao;
  }
  return { dados: d, titulo: `Contrato ${c.nome}`, clienteId: c.id };
}

export function lerContrato(json: string): DadosContrato {
  try {
    return normalizarDados(JSON.parse(json), isoDia());
  } catch {
    return dadosVazios(isoDia());
  }
}
