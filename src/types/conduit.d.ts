type FolderPickerResponse = { path: string } | null;

declare global {
  interface Window {
    conduit: {
      pickFolder: () => Promise<FolderPickerResponse>;
      drive: {
        status: () => Promise<{ connected: boolean; remotes: string[]; configPath: string }>;
        connect: () => Promise<{ connected: boolean; remotes: string[]; configPath: string }>;
      };
      upload: {
        start: (payload: { sourcePath: string; jobId?: string; remote?: string }) => Promise<{ jobId: string }>;
        cancel: (jobId?: string) => Promise<{ jobId: string | null; success: boolean }>;
        onProgress: (callback: (data: unknown) => void) => void;
      };
    };
  }
}

export {};
