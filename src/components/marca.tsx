/** Marca estática (aba, página de pagamento): o ícone do Plannie. */
export function Marca({ tamanho = 22 }: { tamanho?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/plannie/icone.svg" width={tamanho} height={tamanho} alt="" aria-hidden className="shrink-0" />;
}
