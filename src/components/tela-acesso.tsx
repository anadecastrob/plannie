import type { ReactNode } from "react";

/**
 * Tela única de acesso: a marca Plannie de um lado, o formulário do outro.
 */
export async function TelaAcesso({ nomeSistema, titulo, sub, children }: { nomeSistema: string; titulo: string; sub?: ReactNode; children: ReactNode }) {
  const logo = (
    <span
      role="img"
      aria-label="Plannie"
      className="block h-[56px] w-[150px] bg-current"
      style={{ WebkitMask: "url(/plannie/logo-claro.svg) no-repeat 0 50% / contain", mask: "url(/plannie/logo-claro.svg) no-repeat 0 50% / contain" }}
    />
  );
  return (
    <div className="grid min-h-[100svh] lg:grid-cols-[minmax(0,1.1fr)_minmax(420px,0.9fr)]">
      <aside className="marca-floresta relative hidden overflow-hidden lg:block">
        <div className="absolute inset-x-0 bottom-0 px-12 pb-12">
          <div className="mb-10">{logo}</div>
          <p className="pl-serif max-w-[15ch] text-[56px] leading-[1.02] xl:text-[72px]">Seu dia num lugar só.</p>
        </div>
      </aside>
      <main className="relative flex flex-col bg-[radial-gradient(90%_60%_at_100%_0%,var(--info-suave),transparent_70%)] px-5 py-8 sm:px-12">
        <div className="lg:invisible">{logo}</div>
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[34px] leading-[1.05]">{titulo}</h1>
          {sub && <p className="mt-2 text-[14px] text-tinta-3">{sub}</p>}
          <div className="mt-7">{children}</div>
        </div>
        <p className="text-center text-[12px] text-tinta-3">{nomeSistema} · painel interno</p>
      </main>
    </div>
  );
}
