import type { Metadata, Viewport } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Plannie", template: "%s · Plannie" },
  description: "Plannie, a central pessoal e de trabalho: o dia, as tarefas, as metas, o dinheiro e os clientes num lugar só.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf0f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1122" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* Tema salvo aplicado antes da primeira pintura (sem escolha, segue o sistema).
            A entrada escalonada dos cartões roda uma vez por sessão (data-ja-entrou). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var d=document.documentElement,t=localStorage.getItem("central:tema");if(t==="claro"||t==="escuro")d.dataset.tema=t;if(localStorage.getItem("central:menu")==="recolhido")d.dataset.menu="recolhido";if(sessionStorage.getItem("planner:entrou"))d.dataset.jaEntrou="1"}catch(e){}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
