import "server-only";

import { sincronizarPasta } from "@/lib/skills";

/** O que vem pronto na instalação: as skills da pasta skills/ (se houver). */
export async function semear() {
  await sincronizarPasta().catch((e) => console.error("[semente] skills:", e));
}
