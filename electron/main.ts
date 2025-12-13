import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { rcloneBridge } from './rcloneBridge.js';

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

    rcloneBridge.startJob(
      { jobId, args },
      {
        onStdout: (line) => {
          const parsed = tryParseJson(line);
          if (parsed) {
            emitUploadEvent(jobId, 'stats', parsed);
            return;
          }
          emitUploadEvent(jobId, 'log', { stream: 'stdout', line });
        },
        onStderr: (line) => {
          const parsed = tryParseJson(line);
          if (parsed) {
            emitUploadEvent(jobId, 'error', parsed);
            return;
          }
          emitUploadEvent(jobId, 'error', { stream: 'stderr', line });
        },
        onExit: (code, signal) => {
          emitUploadEvent(jobId, 'done', { code, signal });
        },
        onError: (error) => {
          emitUploadEvent(jobId, 'error', { message: error.message });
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
      return { jobId: payload.jobId, success };
    }

    rcloneBridge.terminateAll();
    return { jobId: null, success: true };
  });

  ipcMain.handle('conduit:drive:status', async () => {
    const { remotes, configPath } = await rcloneBridge.listRemotes();
    const connected = remotes.includes('conduit-gdrive:');
    return { connected, remotes, configPath };
  });

  ipcMain.handle('conduit:drive:connect', async () => {
    const initial = await rcloneBridge.listRemotes();
    if (initial.remotes.includes('conduit-gdrive:')) {
      return { connected: true, remotes: initial.remotes, configPath: initial.configPath };
    }

    await rcloneBridge.createDriveRemote();
    const { remotes, configPath } = await rcloneBridge.listRemotes();
    const connected = remotes.includes('conduit-gdrive:');
    return { connected, remotes, configPath };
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
