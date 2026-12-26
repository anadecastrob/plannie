"use client";

export function Imprimir() {
  return (
    <button type="button" className="btn btn-acao" onClick={() => window.print()}>
      Imprimir ou salvar PDF
    </button>
  );
}
