type FolderPickerResponse = { path: string } | null;

declare global {
  interface Window {
    conduit: {
      pickFolder: () => Promise<FolderPickerResponse>;
      drive: {
        status: () => Promise<{ connected: boolean; remotes: string[]; configPath: string; authExpired?: boolean; lastError?: string }>;
        connect: () => Promise<{ connected: boolean; remotes: string[]; configPath: string }>;
        reconnect: () => Promise<{ success: boolean; authExpired?: boolean }>;
      };
      upload: {
        start: (payload: { sourcePath: string; jobId?: string; remote?: string }) => Promise<{ jobId: string }>;
        cancel: (jobId?: string) => Promise<{ jobId: string | null; success: boolean }>;
        onProgress: (callback: (data: unknown) => void) => void;
      };
      jobs: {
        list: () => Promise<Job[]>;
        clear: () => Promise<void>;
        get: (jobId: string) => Promise<Job | null>;
      };
      uploads: {
        list: () => Promise<UploadRecord[]>;
        clear: () => Promise<void>;
      };
      profile: {
        get: () => Promise<Profile>;
        setLocal: (payload: Partial<Profile>) => Promise<void>;
      };
    };
  }
}

export {};

type JobStatus = 'running' | 'queued' | 'done' | 'canceled' | 'error';
type JobMode = 'standard' | 'turbo';

type JobProgress = {
  bytes?: number;
  speed?: number;
  eta?: number;
  percent?: number;
};

type Job = {
  jobId: string;
  name: string;
  sourcePath: string;
  destPath: string;
  mode?: JobMode;
  status: JobStatus;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
  lastStats?: unknown;
  progress?: JobProgress;
  errorMessage?: string;
};

type Profile = {
  displayName: string;
  email: string;
  photoUrl?: string;
  source: 'google' | 'local';
};

type UploadRecordStatus = 'queued' | 'running' | 'success' | 'error' | 'canceled';
type UploadRecordMode = 'standard' | 'turbo';

type UploadRecord = {
  id: string;
  title: string;
  sourcePath: string;
  destPath: string;
  mode: UploadRecordMode;
  status: UploadRecordStatus;
  startedAt: string;
  finishedAt?: string;
  errorMessage?: string;
};
