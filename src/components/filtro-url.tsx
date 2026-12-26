"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Seletor que muda um parâmetro da URL (filtros das listas). */
export function FiltroUrl({ nome, rotulo, opcoes, todos }: { nome: string; rotulo: string; opcoes: { id: string; nome: string }[]; todos: string }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  return (
    <label className="flex min-w-0 items-center gap-2 text-[13px] text-tinta-3">
      <span className="shrink-0">{rotulo}</span>
      <select
        className="campo h-9 min-w-0 py-1 text-[14px]"
        value={params.get(nome) ?? ""}
        onChange={(e) => {
          const p = new URLSearchParams(params);
          if (e.target.value) p.set(nome, e.target.value);
          else p.delete(nome);
          router.push(`${caminho}${p.size ? `?${p}` : ""}`);
        }}
      >
        <option value="">{todos}</option>
        {opcoes.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nome}
          </option>
        ))}
      </select>
    </label>
  );
}
