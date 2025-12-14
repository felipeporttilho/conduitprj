import type { ReactNode } from 'react';

type SystemScreenProps = {
  onNewUpload: () => void;
};

type SidebarLayoutProps = {
  sidebar: ReactNode;
  children: ReactNode;
};

export function SidebarLayout({ sidebar, children }: SidebarLayoutProps) {
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex">
      <aside className="w-72 shrink-0 border-r border-slate-200 bg-white/80 backdrop-blur-md shadow-sm">
        {sidebar}
      </aside>
      <main className="flex-1 flex flex-col">{children}</main>
    </div>
  );
}

export default function SystemScreen({ onNewUpload }: SystemScreenProps) {
  return (
    <div className="flex flex-1 items-center justify-center p-10">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-lg border border-slate-200 p-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="rounded-2xl bg-blue-50 text-blue-600 p-3">
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="h-8 w-8"
              fill="currentColor"
            >
              <path d="M12 3c-1.1 0-2 .9-2 2v3H7.5a4.5 4.5 0 0 0-.4 9H11v3c0 1.1.9 2 2 2a2 2 0 0 0 1.46-.64l5.5-6a2 2 0 0 0 0-2.72l-5.5-6A2 2 0 0 0 13 3h-1Zm0 2h1l5.5 6-5.5 6H12v-5H7.1a2.5 2.5 0 0 1 0-5H12V5Z" />
            </svg>
          </div>
          <div>
            <p className="text-sm uppercase tracking-[0.14em] text-slate-500 font-semibold">
              Conduit
            </p>
            <h1 className="text-3xl font-semibold text-slate-900 leading-tight">
              Gerenciador de Uploads
            </h1>
          </div>
        </div>

        <div className="rounded-3xl border border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50 p-10 flex flex-col items-center text-center">
          <div className="rounded-full bg-blue-50 text-blue-600 p-4 mb-6">
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="h-12 w-12"
              fill="currentColor"
            >
              <path d="M12 3c-2.47 0-4.5 2.03-4.5 4.5 0 .09.01.18.02.27A4.5 4.5 0 0 0 6 17.5h12a4.5 4.5 0 0 0-1.52-8.73c.01-.09.02-.18.02-.27C16.5 5.03 14.47 3 12 3Zm0 3.5a1 1 0 0 1 1 1V11h2.5a1 1 0 1 1 0 2H13v3.5a1 1 0 1 1-2 0V13H8.5a1 1 0 1 1 0-2H11V7.5a1 1 0 0 1 1-1Z" />
            </svg>
          </div>
          <h2 className="text-2xl font-semibold text-slate-900 mb-2">Nenhum Upload Recente</h2>
          <p className="text-slate-600 max-w-xl mb-6">
            Seus uploads aparecerão aqui. Comece enviando seus arquivos e pastas para o Conduit
            Drive.
          </p>
          <button
            type="button"
            onClick={onNewUpload}
            className="rounded-full bg-blue-600 px-6 py-3 text-white font-semibold shadow-lg shadow-blue-200 transition hover:bg-blue-500 active:translate-y-[1px]"
          >
            Novo Upload
          </button>
        </div>
      </div>
    </div>
  );
}
