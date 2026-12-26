import { redirect } from "next/navigation";

import { exigirDona } from "@/lib/dona";

/** A Biblioteca agora fica embaixo do Ano em pixels, em Meu ano. Links antigos continuam funcionando. */
export default async function PaginaBiblioteca({ searchParams }: { searchParams: Promise<{ ajustes?: string }> }) {
  await exigirDona();
  redirect((await searchParams).ajustes === "1" ? "/pixels?livros=ajustes#biblioteca" : "/pixels#biblioteca");
}
