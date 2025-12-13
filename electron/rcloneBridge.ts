import { app } from 'electron';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import {
  accessSync,
  chmodSync,
  constants as fsConstants,
  existsSync,
  mkdirSync,
  writeFileSync,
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

  resolveRcloneBinary(): string {
    const platform = process.platform;
    const binaryName = platform === 'win32' ? 'rclone.exe' : 'rclone';
    const platformFolder = this.getPlatformFolder(platform);
    const searchedPaths: string[] = [];

    if (app.isPackaged) {
      const packagedPath = path.join(process.resourcesPath, platformFolder, binaryName);
      searchedPaths.push(packagedPath);
      if (existsSync(packagedPath)) {
        this.ensureExecutable(packagedPath);
        return packagedPath;
      }
    } else {
      const projectPath = path.resolve(app.getAppPath(), 'resources', platformFolder, binaryName);
      searchedPaths.push(projectPath);
      if (existsSync(projectPath)) {
        this.ensureExecutable(projectPath);
        return projectPath;
      }

      const whichPath = this.findBinaryOnPath(binaryName);
      if (whichPath) {
        this.ensureExecutable(whichPath);
        return whichPath;
      }

      searchedPaths.push('PATH');
    }

    throw new Error(
      `rclone não encontrado. Procurado em: ${searchedPaths.join(
        ', ',
      )}. Instale via brew install rclone ou adicione o binário em resources/mac/rclone.`,
    );
  }

  getConfigPath(): string {
    const configDir = path.join(app.getPath('userData'), 'rclone');
    if (!existsSync(configDir)) {
      mkdirSync(configDir, { recursive: true });
    }

    const configPath = path.join(configDir, 'rclone.conf');
    if (!existsSync(configPath)) {
      writeFileSync(configPath, '');
    }

    return configPath;
  }

  startJob(options: RcloneJobOptions, handlers: RcloneJobHandlers = {}) {
    if (this.processes.has(options.jobId)) {
      throw new Error(`Já existe um job ativo com id ${options.jobId}`);
    }

    const binaryPath = this.resolveRcloneBinary();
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
        RCLONE_CONFIG: configPath,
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
    stderrReader.on('line', (line) => {
      if (this.isMissingRemoteError(line)) {
        console.warn(`[rclone] Remote não encontrado no config ${configPath}: ${line}`);
      }
      handlers.onStderr?.(line);
    });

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

  async listRemotes(): Promise<{ remotes: string[]; configPath: string }> {
    const binaryPath = this.resolveRcloneBinary();
    const configPath = this.getConfigPath();
    const result = spawnSync(binaryPath, ['listremotes'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        RCLONE_CONFIG: configPath,
      },
    });

    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.split(/\r?\n/).filter(Boolean);
    const remotes = output.map((line) => line.trim()).filter(Boolean);
    return { remotes, configPath };
  }

  async createDriveRemote(): Promise<void> {
    const binaryPath = this.resolveRcloneBinary();
    const configPath = this.getConfigPath();

    const child = spawn(binaryPath, ['config', 'create', 'conduit-gdrive', 'drive', 'scope', 'drive'], {
      stdio: 'inherit',
      env: {
        ...process.env,
        RCLONE_CONFIG: configPath,
      },
    });

    await new Promise<void>((resolve, reject) => {
      child.once('exit', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`rclone config create saiu com código ${code}`));
        }
      });
      child.once('error', (err) => reject(err));
    });
  }

  terminate(jobId: string) {
    const child = this.processes.get(jobId);
    if (!child) {
      return false;
    }

    const terminated = child.kill('SIGTERM');
    if (terminated) {
      this.processes.delete(jobId);
    }

    return terminated;
  }

  terminateAll() {
    for (const [jobId, child] of this.processes.entries()) {
      if (child.kill('SIGTERM')) {
        this.processes.delete(jobId);
      }
    }
  }

  private ensureExecutable(binaryPath: string) {
    if (existsSync(binaryPath) && process.platform !== 'win32') {
      try {
        chmodSync(binaryPath, 0o755);
      } catch (error) {
        console.warn(
          `[rclone] Falha ao aplicar chmod em ${binaryPath}: ${(error as Error).message}`,
        );
      }
    }

    try {
      accessSync(binaryPath, fsConstants.X_OK);
    } catch (error) {
      throw new Error(
        `Rclone sem permissão de execução em ${binaryPath}: ${(error as Error).message}`,
      );
    }
  }

  private findBinaryOnPath(binaryName: string) {
    try {
      const result = spawnSync('which', [binaryName], { encoding: 'utf8' });
      if (result.status === 0) {
        const resolved = result.stdout.trim();
        return resolved || null;
      }
    } catch (error) {
      console.warn(`[rclone] Falha ao executar which: ${(error as Error).message}`);
    }
    return null;
  }

  private isMissingRemoteError(line: string) {
    const normalized = line.toLowerCase();
    return (
      normalized.includes("didn't find section in config file") ||
      normalized.includes('could not find section in config file') ||
      normalized.includes('could not find section in config')
    );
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
