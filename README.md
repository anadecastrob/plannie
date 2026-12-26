# Minha Central

Uma central pessoal e de trabalho, aberta e grátis, para duplicar e deixar do seu jeito. O seu dia, as tarefas, os hábitos, as metas, as notas, o dinheiro e os clientes num lugar só, com uma API para os seus agentes de IA trabalharem junto.

Roda no seu computador, numa VPS ou na Vercel. Vem vazia: você cria a sua conta na primeira tela e começa do zero.

> Baseada no [Garimpo](https://github.com/matheusmongarde/garimpo), de Matheus Mongarde (licença MIT). A prospecção do Garimpo continua aqui, pausada por padrão.

![Tela Hoje: saudação, hábitos, água e as 3 principais do dia](docs/prints/hoje.webp)

## Prints

Tirados com dados de exemplo inventados, no tema escuro.

| | |
| --- | --- |
| ![Planos: a montanha do ano com as metas e o quanto cada uma andou](docs/prints/planos.webp) | ![Finanças pessoais: quanto dá para gastar por dia, entradas, saídas e cofrinhos](docs/prints/financas.webp) |
| **Planos**: metas do ano, etapas e rotinas | **Finanças pessoais**: gasto por dia, orçamento e cofrinhos |
| ![Notas: lista de notas com busca e filtros por área, e o editor ao lado](docs/prints/notas.webp) | ![Minha empresa: tarefas de hoje, pedidos da equipe e fluxo de caixa](docs/prints/empresa.webp) |
| **Notas**: salva sozinha, com checklist e fixar | **Minha empresa**: painel com tarefas, pedidos e caixa |
| ![Meu ano: um quadradinho colorido por dia, conforme o humor](docs/prints/meu-ano.webp) | <img src="docs/prints/celular.webp" alt="Tela Hoje no celular, com o menu de baixo" width="260"> |
| **Meu ano**: o ano em pixels, um humor por dia | **No celular**: o Hoje com o menu de baixo |

## Telas

| Tela | Caminho | O que faz |
| --- | --- | --- |
| Hoje | `/` | Saudação, hábitos, as 3 principais do dia, foco, água, Precisa de mim e a semana |
| Calendário | `/calendario` | Tarefas, contas e posts por dia; arraste uma tarefa sem data para um dia |
| Planos | `/planos` | Metas do ano com etapas por semana e revisão |
| Notas | `/notas` | Salva sozinha, guarda rascunho sem internet, checklist, fixar e virar tarefa |
| Finanças pessoais | `/dinheiro` | Quanto dá para gastar por dia, orçamento, cofrinhos, contas e 6 meses |
| Meu ano | `/pixels` | Ano em pixels (humor ou hábitos) e a Biblioteca com a estante de leitura |
| Saúde e Quadro de visão | `/saude`, `/quadro` | Respirar, sono e água; um quadro de imagens |
| Empresa | `/area/empresa` | Painel, Tarefas, Projetos, Metas e Fluxo de caixa de uma empresa |
| Clientes | `/clientes`, `/projetos`, `/financeiro`, `/contratos`, `/cobrancas` | Clientes, projetos, contas a pagar e a receber, contratos e links de pagamento |
| Precisa de mim | `/precisa` | O que a equipe (pessoas ou agentes) pediu para você: aprovar, entrar, responder |
| Entrada | `/entrada` | Frase, link, foto ou arquivo que você joga ali para organizar depois |
| Equipe | `/equipe` | Quem está fazendo o quê, esperando ou livre |
| Conteúdo e Marketing | `/conteudo`, `/marketing` | Calendário de posts, banco de ideias e números dos canais |
| Ajustes | `/ajustes` | Pausar partes, rotinas, orçamento, chaves da API, conexões e conta |

Atalhos: **N** abre o Adicionar rápido (entende "Pagar a luz amanhã R$ 180 #pessoal"), **⌘K** busca qualquer tela, **⇧⌘L** troca o tema claro e escuro.

O que é só seu (finanças pessoais, notas, Meu ano, saúde, quadro de visão e o caixa das empresas) só abre para a dona da conta. Outras contas do mesmo painel não veem.

## Como rodar

Precisa do [Node.js 20.19 ou mais novo](https://nodejs.org) (Mac, Windows ou Linux).

```bash
git clone https://github.com/anadecastrob/minha-central.git
cd minha-central
npm install
npm run build
npm start
```

Abra **http://localhost:3000**. A primeira tela cria a sua conta (nome, e-mail e senha). Sem `.env`, o banco é um arquivo SQLite em `dados/` e já funciona.

Depois da conta, um assistente pergunta, um passo por vez, as integrações: **Checkout** (links de pagamento), **WhatsApp** e **Rastro** (da prospecção) e **E-mail** (para recuperar a senha). Nenhuma é obrigatória: use **Pular por agora** em cada passo, ou **Terminar depois** no topo para ir direto para o Hoje. Dá para ligar qualquer uma depois em **Ajustes › Conexões**.

Para desenvolver: `npm run dev`.

### Configuração (opcional)

Copie o exemplo e preencha:

```bash
cp .env.example .env
```

| Variável | Para quê |
| --- | --- |
| `DATABASE_URL` | `file:./dados/garimpo.db` (local) ou `postgresql://…` (Supabase, Neon) |
| `APP_SECRET` | Segredo que cifra as chaves salvas no painel. Use 32+ caracteres aleatórios em produção |
| `APP_URL` | Endereço público (links de pagamento, prévias e webhooks) |

`npm run setup` faz isso por você, com perguntas no terminal. Trocou a `DATABASE_URL`? Rode `npm run db`.

### Na Vercel

1. Crie um banco Postgres (Supabase ou Neon) e copie a URI.
2. Importe o repositório na Vercel e crie `DATABASE_URL` e `APP_SECRET`.
3. Faça o deploy, abra o site e crie a sua conta.

## Deixe do seu jeito

- **Áreas e empresas:** `src/lib/central-tipos.ts`. Troque "Minha empresa" pelo nome da sua, mude a cor e os projetos que já nascem com ela, ou copie a linha para ter mais de uma. Escolha o `id` antes de usar: ele é gravado no banco.
- **Fluxo de caixa por empresa:** `AREAS_COM_CAIXA` em `src/lib/empresas.ts`.
- **Equipe fixa:** `EQUIPE` em `src/lib/central-tipos.ts` (quem recebe tarefa aparece sozinho).
- **Categorias das finanças pessoais:** `CATEGORIAS_PESSOAIS` em `src/lib/central-tipos.ts`.
- **Marcas de conteúdo:** `MARCAS_CONTEUDO` em `src/lib/conteudo-tipos.ts`.
- **Partes pausadas:** Ajustes › Pausados liga e desliga Prospecção e Marketing; o padrão fica em `src/lib/recursos.ts`.
- **Cores e fontes:** `src/app/globals.css` e `src/app/planner-linha.css`. Ícone em `public/icone.svg` e `src/app/icon.svg`.
- **Nome do negócio** (contratos, cobranças e páginas que o cliente vê): Ajustes › Dados do negócio.

## Agentes de IA e API

1. Em **Ajustes › API e chaves**, crie uma chave por agente e escolha o pacote de permissões.
2. O agente lê o mapa em `GET /api/v1` (OpenAPI em `/api/v1/openapi.json`) e usa `Authorization: Bearer <CHAVE>`.
3. Ele cria tarefas, pede coisas para você (aparecem em Precisa de mim), lança contas, agenda posts e organiza a Entrada.

## Comandos

| Comando | Faz |
| --- | --- |
| `npm run build && npm start` | produção |
| `npm run dev` | desenvolvimento |
| `npm run setup` | instalação guiada no terminal |
| `npm run db` | aplica o banco depois de trocar a `DATABASE_URL` |
| `npm run senha` | troca a senha de alguém direto no banco |
| `npm run tudo` | sistema + Rastro + WhatsApp da prospecção juntos |

**`better-sqlite3` não instala ou dá erro ao abrir o banco:** confira se `npm config get ignore-scripts` mostra `false` (se mostrar `true`, rode `npm config set ignore-scripts false`) e depois `npm rebuild better-sqlite3`. No Linux sem binário pronto, instale antes as ferramentas de compilação (`python3`, `make` e `g++`).

## Estrutura

```
src/app/(painel)      telas
src/app/api/v1        API dos agentes
src/components        componentes (src/components/planner: Hoje, hábitos, metas, notas…)
src/lib               regras e acesso ao banco
prisma/               banco (schema.base.prisma vira SQLite ou Postgres)
servicos/             Rastro (Google Maps) e WhatsApp da prospecção
docs/prints/          prints do README
```

## Créditos e licença

- Base: [Garimpo](https://github.com/matheusmongarde/garimpo), de Matheus Mongarde. A tela **Pedágio** (`/pedagio`) mantém os links que ele pede em troca do projeto grátis.
- Versão Minha Central: Ana de Castro.
- Licença MIT (arquivo `LICENSE`). Use, mude e compartilhe.
