const electron = require('electron') as typeof import('electron');

type FolderPickerResponse = { path: string } | null;
type UploadStartPayload = { sourcePath: string; jobId?: string };
type UploadProgressHandler = (data: unknown) => void;

const conduitApi = {
  pickFolder: async (): Promise<FolderPickerResponse> => {
    return electron.ipcRenderer.invoke('conduit:pick-folder');
  },
  drive: {
    status: () => electron.ipcRenderer.invoke('conduit:drive:status'),
    connect: () => electron.ipcRenderer.invoke('conduit:drive:connect'),
  },
  upload: {
    start: (payload: UploadStartPayload) => electron.ipcRenderer.invoke('conduit:upload:start', payload),
    cancel: (jobId?: string) => electron.ipcRenderer.invoke('conduit:upload:cancel', { jobId }),
    onProgress: (callback: UploadProgressHandler) => {
      electron.ipcRenderer.on('conduit:upload:progress', (_event, data) => callback(data));
    },
  },
};

electron.contextBridge.exposeInMainWorld('conduit', conduitApi);
