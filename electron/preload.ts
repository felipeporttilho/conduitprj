import type { Job } from './jobsStore';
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
    reconnect: () => electron.ipcRenderer.invoke('conduit:drive:reconnect'),
  },
  upload: {
    start: (payload: UploadStartPayload) => electron.ipcRenderer.invoke('conduit:upload:start', payload),
    cancel: (jobId?: string) => electron.ipcRenderer.invoke('conduit:upload:cancel', { jobId }),
    onProgress: (callback: UploadProgressHandler) => {
      electron.ipcRenderer.on('conduit:upload:progress', (_event, data) => callback(data));
    },
  },
  jobs: {
    list: (): Promise<Job[]> => electron.ipcRenderer.invoke('conduit:jobs:list'),
    clear: (): Promise<void> => electron.ipcRenderer.invoke('conduit:jobs:clear'),
    get: (jobId: string): Promise<Job | null> =>
      electron.ipcRenderer.invoke('conduit:jobs:get', { jobId }),
  },
  uploads: {
    list: () => electron.ipcRenderer.invoke('conduit:uploads:list'),
    clear: () => electron.ipcRenderer.invoke('conduit:uploads:clear'),
  },
  profile: {
    get: (): Promise<{ displayName: string; email: string; photoUrl?: string; source: 'google' | 'local' }> =>
      electron.ipcRenderer.invoke('conduit:profile:get'),
    setLocal: (payload: { displayName?: string; email?: string; photoUrl?: string }): Promise<void> =>
      electron.ipcRenderer.invoke('conduit:profile:setLocal', payload),
  },
};

electron.contextBridge.exposeInMainWorld('conduit', conduitApi);
