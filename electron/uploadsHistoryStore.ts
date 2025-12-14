import { app } from 'electron';
import path from 'node:path';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

export type UploadRecordStatus = 'queued' | 'running' | 'success' | 'error' | 'canceled';
export type UploadRecordMode = 'standard' | 'turbo';

export type UploadRecord = {
  id: string;
  title: string;
  sourcePath: string;
  destPath: string;
  mode: UploadRecordMode;
  status: UploadRecordStatus;
  startedAt: string; // ISO
  finishedAt?: string; // ISO
  errorMessage?: string;
};

const historyPath = path.join(app.getPath('userData'), 'uploads.json');
const MAX_RECORDS = 50;

function loadAll(): UploadRecord[] {
  if (!existsSync(historyPath)) return [];
  try {
    const raw = readFileSync(historyPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as UploadRecord[];
  } catch (error) {
    console.warn('[uploadsHistory] Falha ao ler uploads.json:', (error as Error).message);
  }
  return [];
}

function saveAll(records: UploadRecord[]) {
  try {
    writeFileSync(historyPath, JSON.stringify(records.slice(0, MAX_RECORDS), null, 2), 'utf-8');
  } catch (error) {
    console.warn('[uploadsHistory] Falha ao salvar uploads.json:', (error as Error).message);
  }
}

export function listUploadHistory(): UploadRecord[] {
  return loadAll();
}

export function upsertUploadRecord(record: UploadRecord) {
  const all = loadAll();
  const idx = all.findIndex((r) => r.id === record.id);
  if (idx === -1) {
    all.unshift(record);
  } else {
    all[idx] = { ...all[idx], ...record };
  }
  all.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  saveAll(all);
}

export function updateUploadStatus(
  id: string,
  status: UploadRecordStatus,
  errorMessage?: string,
  finishedAt?: string,
) {
  const all = loadAll();
  const idx = all.findIndex((r) => r.id === id);
  if (idx === -1) return;
  all[idx].status = status;
  all[idx].errorMessage = errorMessage;
  all[idx].finishedAt = finishedAt ?? all[idx].finishedAt;
  saveAll(all);
}

export function clearUploadHistory() {
  saveAll([]);
}
