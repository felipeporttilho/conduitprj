export type JobStatus = 'running' | 'queued' | 'done' | 'canceled' | 'error';
export type JobMode = 'standard' | 'turbo';

export type JobProgress = {
  bytes?: number;
  speed?: number;
  eta?: number;
  percent?: number;
};

export type Job = {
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

export type Profile = {
  displayName: string;
  email: string;
  photoUrl?: string;
  source: 'google' | 'local';
};

export type UploadRecordStatus = 'queued' | 'running' | 'success' | 'error' | 'canceled';
export type UploadRecordMode = 'standard' | 'turbo';

export type UploadRecord = {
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
