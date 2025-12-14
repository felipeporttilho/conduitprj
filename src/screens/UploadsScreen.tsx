import { useEffect, useMemo, useState } from 'react';
import type { Job, UploadRecord } from '../types/jobs';

type UploadsScreenProps = {
  onNewUpload: () => void;
};

type ProgressEvent = { jobId: string; type: string; data: any };

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 h-full">
      {children}
    </div>
  );
}

const formatBytes = (value?: number) => {
  if (!value || value <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const num = value / 1024 ** i;
  return `${num.toFixed(num >= 10 ? 0 : 1)} ${units[i]}`;
};

const formatSpeed = (value?: number) => {
  if (!value || value <= 0) return '—';
  return `${formatBytes(value)}/s`;
};

const formatEta = (value?: number) => {
  if (!value || value < 0) return '—';
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export default function UploadsScreen({ onNewUpload }: UploadsScreenProps) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [history, setHistory] = useState<UploadRecord[]>([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const data = await window.conduit.jobs.list();
        const hist = await window.conduit.uploads.list();
        if (mounted) {
          setJobs(data);
          setHistory(hist);
        }
      } catch (error) {
        console.error('Falha ao carregar jobs', error);
      }
    };
    void load();

    const handler = (raw: unknown) => {
      const event = raw as ProgressEvent;
      const { jobId, type, data } = event;
      if (!jobId) return;

      setJobs((prev) => {
        const next = [...prev];
        const idx = next.findIndex((j) => j.jobId === jobId);
        const ensureJob = () => {
          if (idx !== -1) return next[idx];
          const newJob: Job = {
            jobId,
            name: jobId,
            sourcePath: '',
            destPath: '',
            status: 'running',
            createdAt: Date.now(),
            startedAt: Date.now(),
          };
          next.push(newJob);
          return newJob;
        };

        if (type === 'stats') {
          const job = ensureJob();
          const stats = (data as Record<string, unknown>)?.stats ?? data;
          const progress: Job['progress'] = { ...(job.progress ?? {}) };
          if (stats && typeof stats === 'object') {
            const s = stats as Record<string, unknown>;
            if (typeof s.bytes === 'number') progress.bytes = s.bytes;
            if (typeof s.speed === 'number') progress.speed = s.speed;
            if (typeof s.eta === 'number') progress.eta = s.eta;
            if (typeof s.percent === 'number') progress.percent = s.percent;
            if (typeof s.totalBytes === 'number' && typeof s.bytes === 'number') {
              const pct = (s.bytes / s.totalBytes) * 100;
              if (Number.isFinite(pct)) progress.percent = Math.max(0, Math.min(100, pct));
            }
          }
          job.progress = progress;
          job.status = 'running';
          job.lastStats = data;
          if (idx === -1) {
            next[next.length - 1] = job;
          } else {
            next[idx] = { ...job };
          }
          return next;
        }

        if (type === 'error') {
          const job = ensureJob();
          job.status = 'error';
          job.errorMessage =
            typeof data === 'string'
              ? data
              : typeof data?.message === 'string'
                ? data.message
                : 'Erro no upload';
          job.finishedAt = Date.now();
          if (idx === -1) {
            next[next.length - 1] = job;
          } else {
            next[idx] = { ...job };
          }
          return next;
        }

        if (type === 'done') {
          const job = ensureJob();
          if (job.status !== 'error' && job.status !== 'canceled') {
            job.status = 'done';
          }
          job.finishedAt = Date.now();
          if (idx === -1) {
            next[next.length - 1] = job;
          } else {
            next[idx] = { ...job };
          }
          return next;
        }

        return prev;
      });
      void window.conduit.uploads.list().then((hist) => {
        if (mounted) setHistory(hist);
      });
    };

    window.conduit.upload.onProgress(handler);

    return () => {
      mounted = false;
    };
  }, []);

  const active = useMemo(() => jobs.find((j) => j.status === 'running'), [jobs]);
  const queue = useMemo(() => jobs.filter((j) => j.status === 'queued'), [jobs]);
  const statusLabelFriendly = (status: UploadRecord['status']) => {
    switch (status) {
      case 'success':
        return 'Concluído';
      case 'error':
        return 'Falhou';
      case 'running':
        return 'Em andamento';
      case 'canceled':
        return 'Cancelado';
      case 'queued':
      default:
        return 'Na fila';
    }
  };

  const handleCancel = async (jobId?: string) => {
    try {
      await window.conduit.upload.cancel(jobId);
    } catch (error) {
      console.error('Falha ao cancelar upload', error);
    }
  };

  return (
    <div className="flex-1 bg-slate-50 text-slate-900 overflow-auto">
      <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Gerenciador de Uploads</h1>
            <p className="text-slate-600">
              Acompanhe os envios ativos, fila e histórico recentes.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewUpload}
            className="inline-flex items-center justify-center rounded-full bg-blue-600 px-5 py-3 text-white font-semibold shadow-md shadow-blue-200 transition hover:bg-blue-500 active:translate-y-[1px]"
          >
            Novo Upload
          </button>
        </div>

        <Card>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-lg font-semibold">
              <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6 text-blue-600" fill="currentColor">
                <path d="M12 3c-1.1 0-2 .9-2 2v3H7.5a4.5 4.5 0 0 0-.4 9H11v3c0 1.1.9 2 2 2a2 2 0 0 0 1.46-.64l5.5-6a2 2 0 0 0 0-2.72l-5.5-6A2 2 0 0 0 13 3h-1Zm0 2h1l5.5 6-5.5 6H12v-5H7.1a2.5 2.5 0 0 1 0-5H12V5Z" />
              </svg>
              Upload Ativo
            </div>
            <span className="text-sm text-slate-500">Velocidade de selamento</span>
          </div>

          {!active && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-slate-600">
              Nenhum upload ativo
            </div>
          )}

          {active && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-blue-100 text-blue-700 p-2">
                  <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
                    <path d="M4 5a2 2 0 0 1 2-2h4.6a2 2 0 0 1 1.4.6l1.4 1.4H18a2 2 0 0 1 2 2v2H4V5Zm-1 6h18v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7Zm3 2a1 1 0 1 0 0 2h12a1 1 0 1 0 0-2H6Z" />
                  </svg>
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-slate-900">{active.name || active.jobId}</p>
                  <p className="text-sm text-slate-600">
                    {active.progress?.percent !== undefined
                      ? `Enviando ${active.progress.percent.toFixed(0)}%`
                      : 'Enviando...'}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <button
                    className="rounded-full bg-white border border-slate-200 px-3 py-1 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                    disabled
                    title="Pausar ainda não implementado"
                  >
                    Pausar
                  </button>
                  <button
                    className="rounded-full bg-white border border-slate-200 px-3 py-1 shadow-sm hover:bg-slate-50"
                    onClick={() => handleCancel(active.jobId)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
              <div className="h-3 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all"
                  style={{
                    width:
                      active.progress?.percent !== undefined
                        ? `${Math.min(Math.max(active.progress.percent, 0), 100)}%`
                        : '20%',
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Velocidade: {formatSpeed(active.progress?.speed)}</span>
                <span>Restante: {formatEta(active.progress?.eta)}</span>
              </div>
            </div>
          )}
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <div className="flex items-center gap-2 text-lg font-semibold mb-3">
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 text-blue-600" fill="currentColor">
                <path d="M12 3c-1.1 0-2 .9-2 2v3H7.5a4.5 4.5 0 0 0-.4 9H11v3c0 1.1.9 2 2 2a2 2 0 0 0 1.46-.64l5.5-6a2 2 0 0 0 0-2.72l-5.5-6A2 2 0 0 0 13 3h-1Zm0 2h1l5.5 6-5.5 6H12v-5H7.1a2.5 2.5 0 0 1 0-5H12V5Z" />
              </svg>
              Na Fila
            </div>
            {queue.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                Nada na fila
              </div>
            )}
            {queue.length > 0 && (
              <div className="space-y-3">
                {queue.map((item, index) => (
                  <div
                    key={`${item.jobId}-queue-${index}`}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6 text-blue-600" fill="currentColor">
                        <path d="M4 5a2 2 0 0 1 2-2h4.6a2 2 0 0 1 1.4.6l1.4 1.4H18a2 2 0 0 1 2 2v2H4V5Zm-1 6h18v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7Zm3 2a1 1 0 1 0 0 2h12a1 1 0 1 0 0-2H6Z" />
                      </svg>
                      <div>
                        <p className="font-semibold text-slate-900">{item.name || item.jobId}</p>
                        <p className="text-sm text-slate-600">{item.status === 'running' ? 'Em andamento' : item.status === 'done' ? 'Concluído' : item.status === 'canceled' ? 'Cancelado' : item.status === 'error' ? 'Erro' : 'Na fila'}</p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-500">Fila</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="flex items-center gap-2 text-lg font-semibold mb-3">
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 text-blue-600" fill="currentColor">
                <path d="M11 2a1 1 0 0 0-.9.56l-8 16A1 1 0 0 0 3 20h18a1 1 0 0 0 .9-1.44l-8-16A1 1 0 0 0 12 2h-1Zm.34 4h1.32l5.58 11H5.08L11.34 6ZM12 9a1 1 0 0 0-1 1v3a1 1 0 1 0 2 0v-3a1 1 0 0 0-1-1Zm0 6.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z" />
              </svg>
              Histórico
            </div>
            {history.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                Nenhum upload recente
              </div>
            )}
            {history.length > 0 && (
              <div className="space-y-3">
                {history.map((item, index) => (
                  <div
                    key={`${item.id}-hist-${index}`}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6 text-blue-600" fill="currentColor">
                        <path d="M4 5a2 2 0 0 1 2-2h4.6a2 2 0 0 1 1.4.6l1.4 1.4H18a2 2 0 0 1 2 2v2H4V5Zm-1 6h18v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7Zm3 2a1 1 0 1 0 0 2h12a1 1 0 1 0 0-2H6Z" />
                      </svg>
                      <div>
                        <p className="font-semibold text-slate-900">{item.title || item.id}</p>
                        <p className="text-sm text-slate-600">{statusLabelFriendly(item.status)}</p>
                        {item.errorMessage && (
                          <p className="text-xs text-rose-600">Erro: {item.errorMessage}</p>
                        )}
                      </div>
                    </div>
                    <span className="text-xs text-slate-500">
                      {item.finishedAt
                        ? new Date(item.finishedAt).toLocaleDateString()
                        : new Date(item.startedAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
