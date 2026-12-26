/** Centavos em reais, no formato brasileiro (R$ 1.234,56). */
export const brl = (centavos: number | null | undefined) =>
  ((centavos ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
