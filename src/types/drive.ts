export type DriveStatus = {
  connected: boolean;
  remotes: string[];
  configPath: string;
  authExpired?: boolean;
  lastError?: string;
};
