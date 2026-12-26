/**
 * Catálogo de integrações: cada provedor, os campos que ele pede e onde achar
 * cada chave. As telas de instalação e de Conexões são montadas daqui; para
 * ligar um provedor novo, basta descrevê-lo aqui e escrever o cliente dele.
 */

export type Campo = {
  id: string;
  rotulo: string;
  /** Guardado cifrado; a tela só mostra os 4 últimos caracteres. */
  secreto?: boolean;
  tipo?: "texto" | "url" | "email" | "booleano" | "lista";
  dica?: string;
  exemplo?: string;
  opcional?: boolean;
};

export type Provedor = {
  id: string;
  nome: string;
  resumo: string;
  /** Onde pegar as chaves. */
  ondePegar?: { texto: string; link: string };
  campos: Campo[];
  /** Precisa rodar um serviço junto (pasta servicos/). */
  servico?: string;
};

export type Grupo = {
  id: GrupoId;
  nome: string;
  pergunta: string;
  /** Um provedor ativo por vez (checkout, WhatsApp) ou um bloco só. */
  multiplo: boolean;
  provedores: Provedor[];
};

export type GrupoId = "checkout" | "email" | "google";

export const GRUPOS: Grupo[] = [
  {
    id: "checkout",
    nome: "Checkout",
    pergunta: "Onde você recebe os pagamentos?",
    multiplo: true,
    provedores: [
      {
        id: "mercadopago",
        nome: "Mercado Pago",
        resumo: "Pix na hora e cartão em até 12x. Confirma o pagamento sozinho pelo webhook.",
        ondePegar: { texto: "Suas integrações → Credenciais de produção", link: "https://www.mercadopago.com.br/developers/panel/app" },
        campos: [
          { id: "accessToken", rotulo: "Access token", secreto: true, exemplo: "APP_USR-…" },
          { id: "webhookSecret", rotulo: "Assinatura secreta do webhook", secreto: true, opcional: true, dica: "Em Webhooks → Assinatura secreta. Sem ela, o pagamento é conferido direto na API." },
        ],
      },
      {
        id: "stripe",
        nome: "Stripe",
        resumo: "Cartão do mundo todo, Apple Pay e Google Pay pelo Checkout da Stripe.",
        ondePegar: { texto: "Developers → API keys", link: "https://dashboard.stripe.com/apikeys" },
        campos: [
          { id: "secretKey", rotulo: "Secret key", secreto: true, exemplo: "sk_live_…" },
          { id: "webhookSecret", rotulo: "Signing secret do webhook", secreto: true, opcional: true, exemplo: "whsec_…", dica: "Evento checkout.session.completed apontando para /api/webhooks/stripe." },
          { id: "moeda", rotulo: "Moeda", exemplo: "brl", opcional: true },
        ],
      },
      {
        id: "asaas",
        nome: "Asaas",
        resumo: "Pix, boleto e cartão. Bom para quem já emite nota pelo Asaas.",
        ondePegar: { texto: "Integrações → Chave de API", link: "https://www.asaas.com/customerApiAccessToken/index" },
        campos: [
          { id: "apiKey", rotulo: "Chave de API", secreto: true, exemplo: "$aact_…" },
          { id: "sandbox", rotulo: "Usar o sandbox (teste)", tipo: "booleano", opcional: true },
          { id: "webhookToken", rotulo: "Token do webhook", secreto: true, opcional: true, dica: "O mesmo token que você puser no webhook do Asaas (/api/webhooks/asaas)." },
        ],
      },
      {
        id: "infinitepay",
        nome: "InfinitePay",
        resumo: "Link de pagamento da InfinitePay: Pix sem taxa e cartão em até 12x. Confirma o pagamento sozinho.",
        ondePegar: { texto: "App ou Conta Web → Configurações do Checkout → Habilitar checkout integrado", link: "https://app.infinitepay.io" },
        campos: [
          { id: "handle", rotulo: "InfiniteTag", exemplo: "suamarca", dica: "Sua InfiniteTag, sem o cifrão. Precisa estar igual à do app." },
          { id: "apiKey", rotulo: "Chave da API do checkout", secreto: true, opcional: true, exemplo: "inchk_…", dica: "Opcional. Em Configurações do Checkout → Chaves de API." },
        ],
      },
      {
        id: "pix_manual",
        nome: "Pix direto",
        resumo: "Sem intermediário: gera o QR do Pix com a sua chave. Você confirma o pagamento à mão.",
        campos: [
          { id: "chave", rotulo: "Chave Pix", exemplo: "e-mail, celular, CPF/CNPJ ou aleatória" },
          { id: "nome", rotulo: "Nome de quem recebe", exemplo: "Maria Souza" },
          { id: "cidade", rotulo: "Cidade", exemplo: "São Paulo" },
        ],
      },
    ],
  },
  {
    id: "email",
    nome: "E-mail",
    pergunta: "Por onde sai o e-mail de recuperar senha?",
    multiplo: false,
    provedores: [
      {
        id: "resend",
        nome: "Resend",
        resumo: "Envia o link de \"esqueci a senha\" e os avisos de pagamento.",
        ondePegar: { texto: "Resend → API Keys", link: "https://resend.com/api-keys" },
        campos: [
          { id: "apiKey", rotulo: "API key", secreto: true, exemplo: "re_…" },
          { id: "remetente", rotulo: "Remetente", tipo: "email", exemplo: "Central <avisos@seudominio.com>", dica: "Domínio verificado no Resend. Para testar: onboarding@resend.dev" },
        ],
      },
    ],
  },
  {
    id: "google",
    nome: "Google",
    pergunta: "Como o marketing lê os números do Google?",
    multiplo: false,
    provedores: [
      {
        id: "google",
        nome: "Google Cloud",
        resumo: "Uma chave de API (nota dos sites no PageSpeed e números do YouTube) e uma conta de serviço (Analytics e Search Console, seus e dos clientes). Os dois são grátis.",
        ondePegar: { texto: "Google Cloud → APIs e serviços → Credenciais", link: "https://console.cloud.google.com/apis/credentials" },
        campos: [
          { id: "apiKey", rotulo: "Chave de API", secreto: true, opcional: true, exemplo: "AIza…", dica: "Ative PageSpeed Insights API e YouTube Data API v3 no mesmo projeto." },
          { id: "contaServico", rotulo: "Conta de serviço (JSON inteiro)", secreto: true, opcional: true, exemplo: "{ \"type\": \"service_account\", … }", dica: "Cole o conteúdo do arquivo .json. Ative Google Analytics Data API e Google Search Console API. Depois adicione o e-mail da conta como leitor em cada propriedade." },
        ],
      },
    ],
  },
];

export const grupo = (id: GrupoId) => GRUPOS.find((g) => g.id === id)!;
export const provedor = (g: GrupoId, id: string) => grupo(g).provedores.find((p) => p.id === id) ?? null;
