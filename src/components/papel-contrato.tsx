import type { ContratoMontado, Linha } from "@/lib/contrato/modelo";

/**
 * O contrato como folha de papel. Na tela, lacuna vazia aparece destacada e
 * leva ao campo; na impressão (aoClicar ausente), fica como linha em branco.
 */
export function Papel({ montado, aoClicar, impressao = false }: { montado: ContratoMontado; aoClicar?: (campo: never) => void; impressao?: boolean }) {
  const linha = (l: Linha, k?: string | number) => (
    <span key={k}>
      {l.map((x, i) => {
        if (typeof x === "string") return <span key={i}>{x}</span>;
        if (x.texto) return <span key={i} className={x.invalido && !impressao ? "rounded bg-erro-suave px-0.5 text-erro" : "font-semibold"}>{x.texto}</span>;
        if (impressao) return <span key={i}>____________________</span>;
        return (
          <button key={i} type="button" onClick={() => aoClicar?.(x.campo as never)} className="rounded bg-alerta-suave px-1 font-semibold text-alerta hover:underline">
            [{x.rotulo}]
          </button>
        );
      })}
    </span>
  );
  return (
    <article className={impressao ? "papel-impressao" : "rounded-[6px] bg-white p-8 text-[13.5px] leading-[1.65] text-[#1d1d1f] shadow-[var(--sombra-alta)] sm:p-12"} style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
      {montado.blocos.map((b, i) => {
        if (b.tipo === "titulo") return <h1 key={i} style={{ fontFamily: "inherit" }} className="mb-6 text-center text-[15px] font-bold uppercase leading-snug tracking-[0.01em]">{linha(b.partes)}</h1>;
        if (b.tipo === "clausula") return <h2 key={i} style={{ fontFamily: "inherit" }} className="mb-2 mt-6 text-[13.5px] font-bold uppercase">{b.titulo}</h2>;
        if (b.tipo === "paragrafo") return <p key={i} className="mb-3 text-justify">{linha(b.partes)}</p>;
        if (b.tipo === "lista")
          return (
            <ul key={i} className="mb-3 ml-6 list-disc">
              {b.itens.map((it, j) => (
                <li key={j}>{linha(it)}</li>
              ))}
            </ul>
          );
        if (b.tipo === "fecho") return <p key={i} className="mb-10 mt-8 text-right">{linha(b.partes)}</p>;
        return (
          <div key={i} className="mt-12 grid grid-cols-2 gap-10" style={{ breakInside: "avoid" }}>
            {b.assinaturas.map((a) => (
              <div key={a.papel}>
                <div className="mb-2 border-t border-[#1d1d1f] pt-2 font-bold">{a.papel}</div>
                {a.linhas.map((l, j) => (
                  <p key={j}>{linha(l)}</p>
                ))}
              </div>
            ))}
          </div>
        );
      })}
    </article>
  );
}
