import { useEffect, useMemo, useState } from 'react';
import type { DriveStatus } from '../types/drive';

type FolderResult = { path: string } | null;
type ProgressEvent = { jobId: string; type: string; data: unknown };
type LogEntry = { id: string; type: string; text: string };
const MAX_LOGS = 80;

type UploadPageProps = {
  driveStatus: DriveStatus | null;
  driveLoading: boolean;
  driveError: string | null;
  onDriveConnect: () => Promise<void>;
  onRefreshDriveStatus: () => Promise<void>;
};

export default function UploadPage({
  driveStatus,
  driveLoading,
  driveError,
  onDriveConnect,
  onRefreshDriveStatus,
}: UploadPageProps) {
  const [folderPath, setFolderPath] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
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
    void onRefreshDriveStatus();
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
  }, [onRefreshDriveStatus]);

  return (
    <div className="flex-1 bg-slate-50 text-slate-900 overflow-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <header className="space-y-1 px-1">
          <h1 className="text-3xl font-bold leading-tight">Novo Upload</h1>
          <p className="text-slate-600">
            Selecione uma pasta local e escolha o destino no Google Drive.
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white shadow-sm p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Pasta local</h2>
                <p className="text-sm text-slate-500">Selecione a pasta que deseja enviar.</p>
              </div>
            </div>

            <div className="mt-6 flex flex-col items-center justify-center gap-4 text-slate-600">
              <div className="rounded-full bg-slate-100 text-slate-500 p-4">
                <svg aria-hidden viewBox="0 0 24 24" className="h-10 w-10" fill="currentColor">
                  <path d="M4 5a2 2 0 0 1 2-2h4.6a2 2 0 0 1 1.4.6l1.4 1.4H18a2 2 0 0 1 2 2v2H4V5Zm-1 6h18v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7Zm3 2a1 1 0 1 0 0 2h12a1 1 0 1 0 0-2H6Z" />
                </svg>
              </div>
              <p className="text-base">
                {folderPath ? 'Pasta selecionada' : 'Nenhuma pasta selecionada'}
              </p>
              <button
                type="button"
                onClick={handlePickFolder}
                disabled={status === 'loading'}
                className="rounded-lg bg-blue-600 px-5 py-3 text-white font-semibold shadow-sm transition hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {status === 'loading' ? 'Abrindo o seletor...' : 'Selecionar pasta...'}
              </button>
              <div className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-left text-sm text-slate-700">
                <span className="font-semibold text-slate-800">Caminho: </span>
                <span className="font-mono break-all">{folderPath || '—'}</span>
              </div>
              {status === 'error' && errorMessage && (
                <p className="text-sm text-rose-500">{errorMessage}</p>
              )}
            </div>
          </div>

          <div className="lg:col-span-1 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Destino no Drive</h2>
                  <p className="text-sm text-slate-500">Escolha onde salvar no Google Drive.</p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <span>Enviar para</span>
                <div className="flex rounded-full border border-slate-200 bg-slate-100 p-1">
                  <span className="px-3 py-1 rounded-full bg-white shadow text-slate-800">
                    Standard
                  </span>
                  <span className="px-3 py-1 rounded-full text-slate-400 flex items-center gap-1">
                    <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
                      <path d="M9 3a1 1 0 0 0-1 1v2H6a1 1 0 1 0 0 2h2v4H6a1 1 0 1 0 0 2h2v2a1 1 0 1 0 2 0v-2h2a1 1 0 1 0 0-2h-2V8h2a1 1 0 1 0 0-2h-2V4a1 1 0 0 0-1-1Z" />
                    </svg>
                    Turbo
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 min-h-[52px]">
                {remoteTarget || 'Selecione uma pasta para gerar o destino padrão.'}
              </div>
              <button
                type="button"
                className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                disabled
              >
                Alterar...
              </button>

              <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-700">Google Drive</span>
                  <span
                    className={`text-sm font-semibold ${
                      driveStatus?.connected && !driveStatus?.authExpired ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  >
                    {driveStatus?.authExpired
                      ? 'Expirado'
                      : driveStatus?.connected
                      ? 'Conectado'
                      : driveLoading
                        ? 'Conectando...'
                        : 'Desconectado'}
                  </span>
                </div>
                {driveStatus?.configPath && (
                  <p className="text-xs text-slate-500 break-all">{driveStatus.configPath}</p>
                )}
                {driveError && <p className="text-xs text-rose-500">{driveError}</p>}
                {driveStatus?.authExpired && (
                  <div className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700">
                    Conexão expirada. Reconecte para continuar.
                  </div>
                )}
                {!driveStatus?.connected && !driveStatus?.authExpired && (
                  <button
                    type="button"
                    onClick={onDriveConnect}
                    disabled={driveLoading}
                    className="w-full rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {driveLoading ? 'Conectando...' : 'Conectar Google Drive'}
                  </button>
                )}
                {driveStatus?.authExpired && (
                  <button
                    type="button"
                    onClick={onDriveConnect}
                    disabled={driveLoading}
                    className="w-full rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {driveLoading ? 'Reconectando...' : 'Reconectar'}
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 space-y-2">
              <h3 className="text-lg font-semibold text-slate-900">Revisão e iniciar</h3>
              <div className="space-y-2 text-sm text-slate-700">
                <p>
                  <span className="font-semibold text-slate-800">Pasta:</span>{' '}
                  <span className="font-mono break-all">{folderPath || '—'}</span>
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Destino:</span>{' '}
                  <span className="font-mono break-all">{remoteTarget || '—'}</span>
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Modo:</span> Standard
                </p>
                {doneMessage && <p className="text-emerald-600">{doneMessage}</p>}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handleUploadStart}
            disabled={!folderPath || !driveStatus?.connected || uploading}
            className={`w-full rounded-lg px-6 py-4 text-lg font-semibold shadow-inner ${
              !folderPath || !driveStatus?.connected || uploading
                ? 'bg-slate-300 text-white cursor-not-allowed'
                : 'bg-blue-600 text-white shadow-blue-200 hover:bg-blue-500 transition active:translate-y-[1px]'
            }`}
          >
            {uploading ? 'Enviando...' : 'Iniciar Upload'}
          </button>
          {uploading && (
            <button
              type="button"
              onClick={handleUploadCancel}
              className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              Cancelar upload
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs uppercase tracking-wide text-slate-500">Logs</p>
            <p className="text-xs text-slate-500">{logs.length} linhas</p>
          </div>
          <div className="max-h-64 overflow-auto space-y-1 text-sm font-mono leading-relaxed text-slate-800">
            {logs.length === 0 && <p className="text-slate-500">Aguardando eventos...</p>}
              {logs.map((log, index) => (
                <p
                  key={`${log.id}-${index}`}
                  className={
                    log.type === 'error'
                      ? 'text-rose-600'
                      : log.type === 'done'
                      ? 'text-emerald-600'
                      : 'text-slate-800'
                }
              >
                {log.text}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
