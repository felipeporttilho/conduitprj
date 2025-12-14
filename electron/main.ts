import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { rcloneBridge } from './rcloneBridge.js';
import {
  clearJobs,
  getJob,
  loadJobs,
  setJobError,
  setJobStatus,
  updateJobProgress,
  upsertJob,
} from './jobsStore.js';
import {
  getGoogleProfile,
  getLocalProfile,
  setLocalProfile,
} from './services/googleProfileService.js';
import {
  clearUploadHistory,
  listUploadHistory,
  updateUploadStatus,
  upsertUploadRecord,
} from './uploadsHistoryStore.js';

app.setName('conduit');

type UploadStartPayload = {
  sourcePath: string;
  jobId?: string;
  remote?: string;
};

type UploadCancelPayload = {
  jobId?: string;
};

const UPLOAD_PROGRESS_CHANNEL = 'conduit:upload:progress';
const DEFAULT_REMOTE = process.env.CONDUIT_REMOTE ?? 'gdrive:';
const expectedRemoteNames = (() => {
  const normalized = DEFAULT_REMOTE.endsWith(':') ? DEFAULT_REMOTE : `${DEFAULT_REMOTE}:`;
  return [normalized, 'conduit-gdrive:'];
})();

const mapErrorMessage = (raw: string) => {
  const lower = raw.toLowerCase();
  if (lower.includes('empty token')) return 'Conexão com Google Drive expirada. Reconecte para continuar.';
  if (lower.includes('invalid_grant')) return 'Sessão expirada. Reconecte sua conta do Google Drive.';
  if (lower.includes('403')) return 'Sem permissão para acessar o destino no Drive.';
  if (lower.includes('404')) return 'Destino não encontrado no Drive.';
  return 'Falha no upload. Veja detalhes para mais informações.';
};

const runRemoteCheck = (configPath: string, remote: string) => {
  const binary = rcloneBridge.resolveRcloneBinary();
  const result = spawnSync(
    binary,
    ['--config', configPath, 'lsd', remote],
    { encoding: 'utf8', timeout: 5000 },
  );
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const ok = result.status === 0;
  const lower = output.toLowerCase();
  const authExpired =
    lower.includes('empty token') ||
    lower.includes('oauth') ||
    lower.includes('invalid_grant') ||
    lower.includes('401') ||
    lower.includes('403');
  const lastError = ok ? undefined : output.trim().slice(0, 200);
  return { ok, authExpired, lastError };
};

const isDev = !app.isPackaged;
let mainWindow: BrowserWindow | null = null;

const emitUploadEvent = (
  jobId: string,
  type: 'stats' | 'log' | 'error' | 'done',
  data: unknown,
) => {
  if (!mainWindow) {
    return;
  }

  mainWindow.webContents.send(UPLOAD_PROGRESS_CHANNEL, {
    jobId,
    type,
    data,
  });
};

const tryParseJson = (line: string) => {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
};

const buildUploadArgs = (sourcePath: string, remote: string) => {
  const normalizedSource = path.normalize(sourcePath);
  const normalizedRemote = remote.trim();
  if (!normalizedRemote) {
    throw new Error('remote obrigatório');
  }

  return ['copy', normalizedSource, normalizedRemote, '--create-empty-src-dirs'];
};

const createWindow = async () => {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show();
  });

  const devServerURL = process.env.VITE_DEV_SERVER_URL ?? 'http://localhost:5173';

  if (isDev) {
    await mainWindow.loadURL(devServerURL);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    const indexHtml = path.join(__dirname, '../renderer/index.html');
    await mainWindow.loadFile(indexHtml);
  }
};

const registerIpcHandlers = () => {
  ipcMain.handle('conduit:pick-folder', async () => {
    if (!mainWindow) {
      return null;
    }

    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
    });

    if (canceled || filePaths.length === 0) {
      return null;
    }

    return { path: filePaths[0] };
  });

  ipcMain.handle('conduit:upload:start', async (_event, payload?: UploadStartPayload) => {
    if (!payload || typeof payload.sourcePath !== 'string') {
      throw new Error('sourcePath obrigatório');
    }

    const normalizedSource = payload.sourcePath.trim();
    if (!normalizedSource) {
      throw new Error('sourcePath inválido');
    }

    const jobId = payload.jobId ?? randomUUID();
    const remote = payload.remote ?? DEFAULT_REMOTE;
    const args = buildUploadArgs(normalizedSource, remote);

    const title = path.basename(normalizedSource) || normalizedSource;

    upsertJob({
      jobId,
      status: 'running',
      startedAt: Date.now(),
      createdAt: Date.now(),
      sourcePath: normalizedSource,
      destPath: remote,
      name: title,
    });

    upsertUploadRecord({
      id: jobId,
      title,
      sourcePath: normalizedSource,
      destPath: remote,
      mode: 'standard',
      status: 'running',
      startedAt: new Date().toISOString(),
    });

    rcloneBridge.startJob(
      { jobId, args },
      {
        onStdout: (line) => {
          const parsed = tryParseJson(line);
          if (parsed) {
            emitUploadEvent(jobId, 'stats', parsed);
            const stats = (parsed as { stats?: unknown })?.stats ?? parsed;
            const progress =
              stats && typeof stats === 'object'
                ? {
                    bytes:
                      typeof (stats as Record<string, unknown>).bytes === 'number'
                        ? (stats as Record<string, number>).bytes
                        : undefined,
                    speed:
                      typeof (stats as Record<string, unknown>).speed === 'number'
                        ? (stats as Record<string, number>).speed
                        : undefined,
                    eta:
                      typeof (stats as Record<string, unknown>).eta === 'number'
                        ? (stats as Record<string, number>).eta
                        : undefined,
                    percent:
                      typeof (stats as Record<string, unknown>).percent === 'number'
                        ? (stats as Record<string, number>).percent
                        : undefined,
                  }
                : {};
            updateJobProgress(jobId, progress ?? {}, parsed);
            return;
          }
          emitUploadEvent(jobId, 'log', { stream: 'stdout', line });
        },
        onStderr: (line) => {
          const parsed = tryParseJson(line);
          if (parsed) {
            emitUploadEvent(jobId, 'error', parsed);
            setJobError(jobId, JSON.stringify(parsed));
            updateUploadStatus(jobId, 'error', mapErrorMessage(JSON.stringify(parsed)), new Date().toISOString());
            return;
          }
          emitUploadEvent(jobId, 'error', { stream: 'stderr', line });
          setJobError(jobId, line);
          updateUploadStatus(jobId, 'error', mapErrorMessage(line), new Date().toISOString());
        },
        onExit: (code, signal) => {
          emitUploadEvent(jobId, 'done', { code, signal });
          const job = getJob(jobId);
          if (job?.status !== 'canceled' && job?.status !== 'error') {
            setJobStatus(jobId, 'done');
            const success = code === 0;
            updateUploadStatus(jobId, success ? 'success' : 'error', success ? undefined : 'Falha no upload', new Date().toISOString());
          }
        },
        onError: (error) => {
          emitUploadEvent(jobId, 'error', { message: error.message });
          setJobError(jobId, error.message);
          updateUploadStatus(jobId, 'error', mapErrorMessage(error.message), new Date().toISOString());
        },
      },
    );

    emitUploadEvent(jobId, 'log', {
      message: 'upload-started',
      args,
    });

    return { jobId };
  });

  ipcMain.handle('conduit:upload:cancel', async (_event, payload: UploadCancelPayload = {}) => {
    if (payload?.jobId) {
      const success = rcloneBridge.terminate(payload.jobId);
      if (success) {
        setJobStatus(payload.jobId, 'canceled');
        updateUploadStatus(payload.jobId, 'canceled', 'Cancelado pelo usuário', new Date().toISOString());
      }
      return { jobId: payload.jobId, success };
    }

    rcloneBridge.terminateAll();
    const jobs = loadJobs();
    jobs
      .filter((j) => j.status === 'running')
      .forEach((j) => setJobStatus(j.jobId, 'canceled'));
    jobs
      .filter((j) => j.status === 'running')
      .forEach((j) => updateUploadStatus(j.jobId, 'canceled', 'Cancelado pelo usuário', new Date().toISOString()));
    return { jobId: null, success: true };
  });

  ipcMain.handle('conduit:drive:status', async () => {
    const { remotes, configPath } = await rcloneBridge.listRemotes();
    const remoteName = remotes.find((remote) => expectedRemoteNames.includes(remote)) ?? expectedRemoteNames[0];
    const check = runRemoteCheck(configPath, remoteName);
    const connected = check.ok && !check.authExpired;
    return { connected, remotes, configPath, authExpired: check.authExpired, lastError: check.lastError };
  });

  ipcMain.handle('conduit:drive:connect', async () => {
    const initial = await rcloneBridge.listRemotes();
    if (initial.remotes.some((remote) => expectedRemoteNames.includes(remote))) {
      return { connected: true, remotes: initial.remotes, configPath: initial.configPath };
    }

    await rcloneBridge.createDriveRemote();
    const { remotes, configPath } = await rcloneBridge.listRemotes();
    const connected = remotes.includes('conduit-gdrive:');
    return { connected, remotes, configPath };
  });

  ipcMain.handle('conduit:drive:reconnect', async () => {
    const { remotes, configPath } = await rcloneBridge.listRemotes();
    const remoteName = remotes.find((remote) => expectedRemoteNames.includes(remote)) ?? expectedRemoteNames[0];
    const binary = rcloneBridge.resolveRcloneBinary();
    const result = spawnSync(binary, ['--config', configPath, 'config', 'reconnect', remoteName], {
      stdio: 'inherit',
      timeout: 120_000,
    });
    const connectedAgain = result.status === 0;
    const status = runRemoteCheck(configPath, remoteName);
    return { success: connectedAgain && status.ok, authExpired: status.authExpired };
  });

  ipcMain.handle('conduit:jobs:list', async () => loadJobs());
  ipcMain.handle('conduit:jobs:clear', async () => clearJobs());
  ipcMain.handle('conduit:jobs:get', async (_event, payload: { jobId?: string }) => {
    if (!payload?.jobId) return null;
    return getJob(payload.jobId);
  });

  ipcMain.handle('conduit:uploads:list', async () => listUploadHistory());
  ipcMain.handle('conduit:uploads:clear', async () => clearUploadHistory());

  ipcMain.handle('conduit:profile:get', async () => {
    console.debug('[profile] IPC profile:get called');
    try {
      const { configPath, remotes } = await rcloneBridge.listRemotes();
      console.debug('[profile] remotes:', remotes.join(', '), 'configPath:', configPath);
      const remoteName = remotes.find((remote) => expectedRemoteNames.includes(remote)) ?? expectedRemoteNames[0];
      const check = runRemoteCheck(configPath, remoteName);
      if (check.authExpired || !check.ok) {
        console.warn('[profile] pulo profile: authExpired/erro:', check.lastError);
        return getLocalProfile();
      }
      const profile = await getGoogleProfile(configPath);
      return profile;
    } catch (error) {
      console.warn('[profile] falha ao obter perfil do Google:', (error as Error).message);
      return getLocalProfile();
    }
  });

  ipcMain.handle('conduit:profile:setLocal', async (_event, payload: { displayName?: string; email?: string; photoUrl?: string }) => {
    setLocalProfile({
      displayName: payload?.displayName,
      email: payload?.email,
      photoUrl: payload?.photoUrl,
    });
    return true;
  });
};

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  rcloneBridge.terminateAll();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createWindow();
  }
});

app.whenReady().then(() => {
  registerIpcHandlers();
  void createWindow();
});
