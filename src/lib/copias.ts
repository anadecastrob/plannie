import "server-only";

import { randomBytes } from "node:crypto";
import { access, mkdir, readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";

import { isoDia } from "@/lib/datas";
import { db, ehSqlite } from "@/lib/db";

/**
 * Cópia do banco SQLite: uma por dia (a primeira rotina depois da meia-noite),
 * guardando as últimas 14. Usa VACUUM INTO, que copia o banco inteiro e
 * consistente sem parar o sistema. Na VPS uma tarefa do servidor também
 * copia esta pasta para fora do Docker.
 */
export const PASTA_COPIAS = path.resolve(process.cwd(), "dados", "copias");
const GUARDAR = 14;
/** Cópias feitas à mão (Conta e "Recomeçar do zero") guardadas à parte das diárias. */
const GUARDAR_MANUAIS = 30;
/** Diária: central-AAAA-MM-DD.db. Manual: …-HHMM (antigas) ou …-HHMMSS-xxxx (nome único, desde 22/12). */
const NOME = /^central-\d{4}-\d{2}-\d{2}(-\d{4}|-\d{6}-[0-9a-f]{4})?\.db$/;
const DIARIA = /^central-\d{4}-\d{2}-\d{2}\.db$/;

export type Copia = { nome: string; tamanho: number; em: Date };

export async function listarCopias(): Promise<Copia[]> {
  try {
    const nomes = (await readdir(PASTA_COPIAS)).filter((n) => NOME.test(n));
    const lista = await Promise.all(
      nomes.map(async (nome) => {
        // mtime é getter do Stats: espalhar ({...stat}) perde a data.
        const s = await stat(path.join(PASTA_COPIAS, nome));
        return { nome, tamanho: s.size, em: s.mtime };
      }),
    );
    return lista.sort((a, b) => b.em.getTime() - a.em.getTime());
  } catch {
    return [];
  }
}

/**
 * Faz a cópia agora. A manual ganha nome único (hora com segundos e um código)
 * e nunca substitui um arquivo que já existe: se o nome já existir, falha sem
 * mexer em nada. A diária só é feita se a do dia ainda não existe.
 */
export async function fazerCopia(manual = false): Promise<Copia | null> {
  if (!ehSqlite()) return null;
  await mkdir(PASTA_COPIAS, { recursive: true });
  const agora = new Date();
  const hora = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
    .format(agora)
    .replace(/:/g, "");
  const nome = `central-${isoDia(agora)}${manual ? `-${hora}-${randomBytes(2).toString("hex")}` : ""}.db`;
  const destino = path.join(PASTA_COPIAS, nome);
  if (await existe(destino)) throw new Error(`A cópia ${nome} já existe; não substituo.`);
  // VACUUM INTO também recusa gravar por cima de um arquivo com conteúdo.
  await db.$executeRawUnsafe(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
  await apagarAntigas();
  const s = await stat(destino);
  return { nome, tamanho: s.size, em: s.mtime };
}

const existe = (f: string) =>
  access(f).then(
    () => true,
    () => false,
  );

/** A cópia do dia, se ainda não foi feita. */
export async function copiaDiaria(): Promise<boolean> {
  if (!ehSqlite()) return false;
  const hoje = `central-${isoDia()}.db`;
  if ((await listarCopias()).some((c) => c.nome === hoje)) return false;
  await fazerCopia();
  return true;
}

/** Guarda as 14 diárias e as 30 manuais mais novas (uma não empurra a outra para fora). */
async function apagarAntigas() {
  const lista = await listarCopias();
  const diarias = lista.filter((c) => DIARIA.test(c.nome));
  const manuais = lista.filter((c) => !DIARIA.test(c.nome));
  for (const c of [...diarias.slice(GUARDAR), ...manuais.slice(GUARDAR_MANUAIS)])
    await unlink(path.join(PASTA_COPIAS, c.nome)).catch(() => null);
}

export const arquivoDaCopia = (nome: string) =>
  NOME.test(nome) ? path.join(PASTA_COPIAS, nome) : null;
