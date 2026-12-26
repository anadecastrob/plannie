#!/usr/bin/env node
/**
 * npm run setup — prepara tudo no terminal, em qualquer sistema (Mac, Windows, Linux):
 *  1. escolhe o banco (SQLite local ou Postgres/Supabase)
 *  2. escreve o .env (segredo e endereço público)
 *  3. cria as tabelas
 * Depois: npm run dev → abre http://localhost:3000 e termina no navegador.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import readline from "node:readline/promises";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(raiz);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const perguntar = async (q, padrao = "") => ((await rl.question(`${q}${padrao ? ` [${padrao}]` : ""}: `)).trim() || padrao);
const token = () => randomBytes(24).toString("base64url");
const rodar = (cmd, cwd = raiz) => execSync(cmd, { stdio: "inherit", cwd, env: process.env });

function lerEnv(arquivo) {
  const env = {};
  if (!existsSync(arquivo)) return env;
  for (const l of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}
function escreverEnv(arquivo, valores, cabecalho = "") {
  const linhas = Object.entries(valores).map(([k, v]) => `${k}="${String(v).replace(/"/g, '\\"')}"`);
  writeFileSync(arquivo, `${cabecalho}${linhas.join("\n")}\n`);
}

console.log("\n  Minha Central · instalação\n");

const atual = lerEnv(".env");

// 1. Banco
console.log("  Banco de dados:");
console.log("   1) Local, num arquivo (SQLite). Zero configuração. Bom para o seu computador ou uma VPS.");
console.log("   2) Postgres / Supabase. Obrigatório na Vercel.\n");
const opcao = await perguntar("  Escolha", atual.DATABASE_URL?.startsWith("postgres") ? "2" : "1");
let DATABASE_URL = "file:./dados/central.db";
if (opcao === "2") {
  console.log("\n  Supabase: Project Settings → Database → Connection string → URI (use a porta 5432, 'session pooler' ou direta).");
  DATABASE_URL = await perguntar("  DATABASE_URL", atual.DATABASE_URL?.startsWith("postgres") ? atual.DATABASE_URL : "");
  if (!/^postgres(ql)?:\/\//.test(DATABASE_URL)) {
    console.error("\n  Isso não parece uma URL de Postgres (postgresql://…). Rode de novo.\n");
    process.exit(1);
  }
}

// 2. .env
const APP_URL = await perguntar("\n  Endereço público (onde o sistema vai ficar)", atual.APP_URL || "http://localhost:3000");
const env = {
  DATABASE_URL,
  APP_SECRET: atual.APP_SECRET || token(),
  APP_URL,
};
escreverEnv(".env", env, "# Gerado pelo npm run setup. Não suba este arquivo para o GitHub.\n");
console.log("\n  ✓ .env escrito");
rl.close();

// 3. Banco
process.env.DATABASE_URL = DATABASE_URL;
rodar("node scripts/db.mjs");

console.log(`
  Tudo pronto.

    npm run dev      sobe o sistema (ou npm run build && npm start)

  Abra ${APP_URL} e crie a sua conta.
`);
