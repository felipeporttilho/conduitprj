import { app } from 'electron';
import path from 'node:path';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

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

const jobsPath = path.join(app.getPath('userData'), 'jobs.json');

export function loadJobs(): Job[] {
  if (!existsSync(jobsPath)) {
    return [];
  }
  try {
    const raw = readFileSync(jobsPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as Job[];
    }
  } catch (error) {
    console.warn('[jobsStore] Falha ao ler jobs.json:', (error as Error).message);
  }
  return [];
}

export function saveJobs(jobs: Job[]) {
  try {
    writeFileSync(jobsPath, JSON.stringify(jobs, null, 2), 'utf-8');
  } catch (error) {
    console.warn('[jobsStore] Falha ao salvar jobs.json:', (error as Error).message);
  }
}

export function clearJobs() {
  saveJobs([]);
}

export function upsertJob(partial: Partial<Job> & { jobId: string }) {
  const jobs = loadJobs();
  const existingIndex = jobs.findIndex((j) => j.jobId === partial.jobId);
  const now = Date.now();
  if (existingIndex === -1) {
    const newJob: Job = {
      jobId: partial.jobId,
      name: partial.name ?? '',
      sourcePath: partial.sourcePath ?? '',
      destPath: partial.destPath ?? '',
      mode: partial.mode,
      status: partial.status ?? 'queued',
      createdAt: partial.createdAt ?? now,
      startedAt: partial.startedAt,
      finishedAt: partial.finishedAt,
      lastStats: partial.lastStats,
      progress: partial.progress,
      errorMessage: partial.errorMessage,
    };
    jobs.push(newJob);
  } else {
    jobs[existingIndex] = { ...jobs[existingIndex], ...partial };
  }
  saveJobs(jobs);
}

export function setJobStatus(jobId: string, status: JobStatus) {
  const jobs = loadJobs();
  const idx = jobs.findIndex((j) => j.jobId === jobId);
  if (idx === -1) return;
  jobs[idx].status = status;
  jobs[idx].finishedAt = status === 'running' || status === 'queued' ? undefined : Date.now();
  saveJobs(jobs);
}

export function updateJobProgress(jobId: string, progress: JobProgress, lastStats?: unknown) {
  const jobs = loadJobs();
  const idx = jobs.findIndex((j) => j.jobId === jobId);
  if (idx === -1) return;
  jobs[idx].progress = { ...(jobs[idx].progress ?? {}), ...progress };
  if (lastStats !== undefined) {
    jobs[idx].lastStats = lastStats;
  }
  saveJobs(jobs);
}

export function setJobError(jobId: string, message: string) {
  const jobs = loadJobs();
  const idx = jobs.findIndex((j) => j.jobId === jobId);
  if (idx === -1) return;
  jobs[idx].status = 'error';
  jobs[idx].errorMessage = message;
  jobs[idx].finishedAt = Date.now();
  saveJobs(jobs);
}

export function getJob(jobId: string): Job | null {
  const jobs = loadJobs();
  return jobs.find((j) => j.jobId === jobId) ?? null;
}
