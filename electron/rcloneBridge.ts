import { app } from 'electron';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import {
  accessSync,
  chmodSync,
  constants as fsConstants,
  existsSync,
  mkdirSync,
} from 'node:fs';

type RcloneJobHandlers = {
  onStdout?: (line: string) => void;
  onStderr?: (line: string) => void;
  onExit?: (code: number | null, signal: NodeJS.Signals | null) => void;
  onError?: (error: Error) => void;
};

export type RcloneJobOptions = {
  jobId: string;
  args: string[];
  env?: NodeJS.ProcessEnv;
};

export class RcloneBridge {
  private readonly processes = new Map<string, ChildProcess>();

  resolveBinaryPath(): string {
    const platform = process.platform;
    const binaryName = platform === 'win32' ? 'rclone.exe' : 'rclone';
    const platformFolder = this.getPlatformFolder(platform);

    const binaryPath = app.isPackaged
      ? path.join(process.resourcesPath, 'bin', binaryName)
      : path.join(app.getAppPath(), 'resources', platformFolder, binaryName);

    this.ensureExecutable(binaryPath);
    return binaryPath;
  }

  getConfigPath(): string {
    const configDir = path.join(app.getPath('userData'), 'rclone');
    if (!existsSync(configDir)) {
      mkdirSync(configDir, { recursive: true });
    }

    return path.join(configDir, 'rclone.conf');
  }

  startJob(options: RcloneJobOptions, handlers: RcloneJobHandlers = {}) {
    if (this.processes.has(options.jobId)) {
      throw new Error(`Já existe um job ativo com id ${options.jobId}`);
    }

    const binaryPath = this.resolveBinaryPath();
    const configPath = this.getConfigPath();
    const args = [
      '--config',
      configPath,
      '--use-json-log',
      '--stats=1s',
      '--fast-list',
      '--ignore-existing',
      '--size-only',
      ...options.args,
    ];

    const child = spawn(binaryPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        ...options.env,
      },
    });

    this.processes.set(options.jobId, child);

    if (!child.stdout || !child.stderr) {
      this.processes.delete(options.jobId);
      child.kill();
      throw new Error('Fluxos de saída do rclone não puderam ser abertos.');
    }

    const stdoutReader = createInterface({ input: child.stdout });
    const stderrReader = createInterface({ input: child.stderr });

    stdoutReader.on('line', (line) => handlers.onStdout?.(line));
    stderrReader.on('line', (line) => handlers.onStderr?.(line));

    child.once('exit', (code, signal) => {
      stdoutReader.close();
      stderrReader.close();
      this.processes.delete(options.jobId);
      handlers.onExit?.(code, signal);
    });

    child.once('error', (error) => {
      stdoutReader.close();
      stderrReader.close();
      this.processes.delete(options.jobId);
      handlers.onError?.(error as Error);
    });

    return child;
  }

  terminate(jobId: string) {
    const child = this.processes.get(jobId);
    if (!child) {
      return false;
    }

    const terminated = child.kill('SIGTERM');
    if (!terminated) {
      return false;
    }

    return true;
  }

  terminateAll() {
    for (const [jobId, child] of this.processes.entries()) {
      if (child.kill('SIGTERM')) {
        this.processes.delete(jobId);
      }
    }
  }

  private ensureExecutable(binaryPath: string) {
    if (!existsSync(binaryPath)) {
      throw new Error(`Binário do rclone não encontrado em ${binaryPath}`);
    }

    try {
      accessSync(binaryPath, fsConstants.X_OK);
    } catch (error) {
      if (process.platform === 'win32') {
        throw new Error(
          `Rclone sem permissão de execução em ${binaryPath}: ${(error as Error).message}`,
        );
      }

      chmodSync(binaryPath, 0o755);
    }
  }

  private getPlatformFolder(platform: NodeJS.Platform) {
    switch (platform) {
      case 'win32':
        return 'win';
      case 'darwin':
        return 'mac';
      default:
        return 'linux';
    }
  }
}

export const rcloneBridge = new RcloneBridge();
