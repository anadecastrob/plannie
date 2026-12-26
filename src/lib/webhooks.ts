import "server-only";

import { enderecoPublico } from "@/lib/config";

/** Endereços que a pessoa cola no painel de cada provedor. */
export async function enderecosWebhook() {
  const b = await enderecoPublico();
  return {
    mercadopago: [`${b}/api/webhooks/mercadopago`],
    stripe: [`${b}/api/webhooks/stripe`],
    asaas: [`${b}/api/webhooks/asaas`],
  } as Record<string, string[]>;
}
