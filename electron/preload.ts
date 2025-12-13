import { contextBridge, ipcRenderer } from 'electron';

type FolderPickerResponse = { path: string } | null;

const conduitApi = {
  pickFolder: async (): Promise<FolderPickerResponse> => {
    return ipcRenderer.invoke('conduit:pick-folder');
  },
};

contextBridge.exposeInMainWorld('conduit', conduitApi);

export type ConduitApi = typeof conduitApi;
