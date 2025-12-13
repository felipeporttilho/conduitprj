import { useState } from 'react';

type FolderResult = { path: string } | null;

function App() {
  const [folderPath, setFolderPath] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handlePickFolder = async () => {
    setStatus('loading');
    setErrorMessage(null);

    try {
      const result: FolderResult = await window.conduit.pickFolder();

      if (result?.path) {
        console.log('Pasta selecionada:', result.path);
        setFolderPath(result.path);
      } else {
        console.log('Seleção cancelada pelo usuário');
        setFolderPath(null);
      }

      setStatus('idle');
    } catch (error) {
      console.error('Erro ao selecionar pasta', error);
      setErrorMessage('Falha ao abrir o seletor de pastas.');
      setStatus('error');
    }
  };

  return (
    <div className="min-h-screen bg-conduit-bg text-white flex items-center justify-center p-6">
      <div className="w-full max-w-2xl rounded-xl bg-conduit-card p-8 shadow-2xl border border-white/10">
        <header className="mb-6">
          <p className="text-sm uppercase tracking-wide text-white/60">
            Conduit v1.2 · Etapa 1
          </p>
          <h1 className="text-3xl font-semibold mt-2">Infraestrutura pronta</h1>
          <p className="text-white/70 mt-2">
            Clique no botão abaixo para abrir o seletor nativo do macOS e veja o
            caminho escolhido sendo logado no console.
          </p>
        </header>

        <div className="space-y-4">
          <button
            type="button"
            onClick={handlePickFolder}
            disabled={status === 'loading'}
            className="w-full rounded-lg bg-indigo-500 px-4 py-3 text-lg font-medium shadow transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {status === 'loading' ? 'Abrindo o seletor...' : 'Selecionar pasta local'}
          </button>

          {folderPath && (
            <div className="rounded-lg border border-white/10 bg-black/30 p-4 text-sm">
              <p className="text-white/60 text-xs uppercase tracking-wide">
                Pasta selecionada
              </p>
              <p className="mt-1 font-mono text-base text-white break-all">{folderPath}</p>
            </div>
          )}

          {status === 'error' && errorMessage && (
            <p className="text-rose-300 text-sm">{errorMessage}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
