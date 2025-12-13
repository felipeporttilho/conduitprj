import { useEffect, useMemo, useState } from 'react';

type FolderResult = { path: string } | null;
type DriveStatus = { connected: boolean; remotes: string[]; configPath: string };
type ProgressEvent = { jobId: string; type: string; data: unknown };
type LogEntry = { id: string; type: string; text: string };
const MAX_LOGS = 80;

function App() {
  const [folderPath, setFolderPath] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [driveStatus, setDriveStatus] = useState<DriveStatus | null>(null);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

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

  const slugifyFolder = (fullPath: string) => {
    const parts = fullPath.split(/[/\\]/).filter(Boolean);
    const base = parts[parts.length - 1] || parts[parts.length - 2] || 'upload';
    const slug = base
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
    return slug || 'upload';
  };

  const remoteTarget = useMemo(() => {
    if (!folderPath) return null;
    const slug = slugifyFolder(folderPath);
    return `conduit-gdrive:conduit-test/${slug}`;
  }, [folderPath]);

  const refreshDriveStatus = async () => {
    setDriveLoading(true);
    setDriveError(null);
    try {
      const status = await window.conduit.drive.status();
      setDriveStatus(status);
    } catch (error) {
      console.error(error);
      setDriveError('Falha ao obter status do Drive');
    } finally {
      setDriveLoading(false);
    }
  };

  const handleDriveConnect = async () => {
    setDriveLoading(true);
    setDriveError(null);
    try {
      const status = await window.conduit.drive.connect();
      setDriveStatus(status);
    } catch (error) {
      console.error(error);
      setDriveError('Falha ao conectar ao Google Drive');
    } finally {
      setDriveLoading(false);
    }
  };

  const appendLog = (entry: LogEntry) => {
    setLogs((prev) => {
      const next = [...prev, entry];
      return next.slice(-MAX_LOGS);
    });
  };

  const handleUploadStart = async () => {
    if (!folderPath || !remoteTarget || uploading) return;
    setUploading(true);
    setDoneMessage(null);
    const jobId = `job-${Date.now()}`;
    setActiveJobId(jobId);

    try {
      await window.conduit.upload.start({
        jobId,
        sourcePath: folderPath,
        remote: remoteTarget,
      });
    } catch (error) {
      console.error(error);
      appendLog({
        id: `${Date.now()}-error`,
        type: 'error',
        text: 'Falha ao iniciar upload: ' + (error as Error).message,
      });
      setUploading(false);
      setActiveJobId(null);
    }
  };

  const handleUploadCancel = async () => {
    if (!activeJobId) return;
    try {
      await window.conduit.upload.cancel(activeJobId);
      appendLog({
        id: `${Date.now()}-cancel`,
        type: 'info',
        text: `Upload ${activeJobId} cancelado`,
      });
    } catch (error) {
      console.error(error);
      appendLog({
        id: `${Date.now()}-error`,
        type: 'error',
        text: 'Falha ao cancelar upload: ' + (error as Error).message,
      });
    } finally {
      setUploading(false);
      setActiveJobId(null);
    }
  };

  useEffect(() => {
    void refreshDriveStatus();
    window.conduit.upload.onProgress((raw: unknown) => {
      const data = raw as ProgressEvent;
      appendLog({
        id: `${Date.now()}-${data.type}`,
        type: data.type,
        text: JSON.stringify(data),
      });

      if (data.type === 'done') {
        const doneData = data.data as { code?: number | null; signal?: string | null };
        if (doneData?.code === 0) {
          setDoneMessage('Upload concluído ✅');
        }
        setUploading(false);
        setActiveJobId(null);
      }
      if (data.type === 'error') {
        setUploading(false);
      }
    });
  }, []);

  return (
    <div className="min-h-screen bg-conduit-bg text-white flex items-center justify-center p-6">
      <div className="w-full max-w-2xl rounded-xl bg-conduit-card p-8 shadow-2xl border border-white/10">
        <header className="mb-6">
          <p className="text-sm uppercase tracking-wide text-white/60">
            Conduit v1.2 · Etapa 4.2
          </p>
          <h1 className="text-3xl font-semibold mt-2">Upload MVP</h1>
        </header>

        <div className="space-y-6">
          <section className="rounded-lg border border-white/10 bg-black/30 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-white/60">Google Drive</p>
                <p className="text-lg font-semibold">
                  {driveStatus?.connected ? 'Conectado' : driveLoading ? 'Conectando...' : 'Desconectado'}
                </p>
                {driveStatus?.configPath && (
                  <p className="text-[11px] text-white/50 break-all mt-1">{driveStatus.configPath}</p>
                )}
                {driveError && <p className="text-rose-300 text-sm mt-1">{driveError}</p>}
              </div>
              {!driveStatus?.connected && (
                <button
                  type="button"
                  onClick={handleDriveConnect}
                  disabled={driveLoading}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium shadow hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {driveLoading ? 'Conectando...' : 'Conectar Google Drive'}
                </button>
              )}
            </div>
          </section>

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
              {remoteTarget && (
                <p className="mt-2 text-white/60 text-xs">
                  Remote alvo:{' '}
                  <span className="font-mono text-white text-sm break-all">{remoteTarget}</span>
                </p>
              )}
            </div>
          )}

          {status === 'error' && errorMessage && (
            <p className="text-rose-300 text-sm">{errorMessage}</p>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleUploadStart}
              disabled={!folderPath || !driveStatus?.connected || uploading}
              className="flex-1 rounded-lg bg-emerald-500 px-4 py-3 text-lg font-medium shadow transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? 'Enviando...' : 'Iniciar Upload'}
            </button>
            {uploading && (
              <button
                type="button"
                onClick={handleUploadCancel}
                className="rounded-lg border border-white/20 px-4 py-3 text-sm font-medium shadow hover:bg-white/10"
              >
                Cancelar upload
              </button>
            )}
          </div>

          {doneMessage && <p className="text-emerald-300 text-sm">{doneMessage}</p>}

          <div className="rounded-lg border border-white/10 bg-black/30 p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs uppercase tracking-wide text-white/60">Logs</p>
              <p className="text-xs text-white/50">{logs.length} linhas</p>
            </div>
            <div className="max-h-64 overflow-auto space-y-1 text-sm font-mono leading-relaxed">
              {logs.length === 0 && <p className="text-white/50">Aguardando eventos...</p>}
              {logs.map((log) => (
                <p
                  key={log.id}
                  className={
                    log.type === 'error'
                      ? 'text-rose-300'
                      : log.type === 'done'
                        ? 'text-emerald-300'
                        : 'text-white/80'
                  }
                >
                  {log.text}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
