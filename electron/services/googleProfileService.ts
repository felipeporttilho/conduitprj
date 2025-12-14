import { app } from 'electron';
import path from 'node:path';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

type TokenPayload = {
  access_token?: string;
  token_type?: string;
  refresh_token?: string;
  expiry?: string;
  expires_in?: number;
};

type Profile = {
  displayName: string;
  email: string;
  photoUrl?: string;
  source: 'google' | 'local';
};

type LocalProfile = {
  displayName?: string;
  email?: string;
  photoUrl?: string;
};

const profilePath = path.join(app.getPath('userData'), 'profile.json');

const remoteNames = ['conduit-gdrive', process.env.CONDUIT_REMOTE?.replace(/:$/, '') ?? 'gdrive'];

const readConfig = (configPath: string) => {
  const exists = existsSync(configPath);
  console.debug('[profile] rclone.conf exists:', exists, 'path:', configPath);
  try {
    if (!exists) return '';
    return readFileSync(configPath, 'utf-8');
  } catch (error) {
    console.warn('[profile] erro lendo rclone.conf:', (error as Error).message);
    return '';
  }
};

const writeConfig = (configPath: string, content: string) => {
  try {
    writeFileSync(configPath, content, 'utf-8');
  } catch (error) {
    console.warn('[googleProfile] Falha ao salvar rclone.conf:', (error as Error).message);
  }
};

const findRemoteBlock = (configContent: string) => {
  const lines = configContent.split(/\r?\n/);
  let inRemote = false;
  let start = -1;
  let end = -1;
  let nameFound = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const match = line.match(/^\[(.+)\]$/);
    if (match) {
      if (inRemote && start !== -1 && end === -1) {
        end = i;
      }
      const remoteName = match[1];
      if (remoteNames.includes(remoteName)) {
        inRemote = true;
        nameFound = remoteName;
        start = i;
        continue;
      } else {
        inRemote = false;
      }
    }
  }
  if (inRemote && start !== -1 && end === -1) {
    end = lines.length;
  }
  console.debug('[profile] remote selected:', nameFound || 'none');
  return { lines, start, end, nameFound };
};

const parseTokenLine = (line: string): TokenPayload | null => {
  const tokenMatch = line.match(/^\s*token\s*=\s*(.+)\s*$/i);
  if (!tokenMatch) return null;
  try {
    const parsed = JSON.parse(tokenMatch[1]);
    if (parsed && typeof parsed === 'object') {
      return parsed as TokenPayload;
    }
  } catch {
    return null;
  }
  return null;
};

const stringifyToken = (token: TokenPayload) => JSON.stringify(token);

const findToken = (blockLines: string[]) => {
  for (const line of blockLines) {
    const token = parseTokenLine(line);
    if (token) return token;
  }
  return null;
};

const replaceTokenInBlock = (blockLines: string[], newToken: TokenPayload) => {
  const tokenLine = `token = ${stringifyToken(newToken)}`;
  let replaced = false;
  const next = blockLines.map((line) => {
    if (parseTokenLine(line)) {
      replaced = true;
      return tokenLine;
    }
    return line;
  });
  if (!replaced) {
    next.push(tokenLine);
  }
  return next;
};

const tokenExpired = (token: TokenPayload) => {
  if (token.expiry) {
    const expiryMs = Date.parse(token.expiry);
    if (Number.isFinite(expiryMs)) {
      return Date.now() + 60_000 > expiryMs;
    }
  }
  return false;
};

const refreshToken = async (
  token: TokenPayload,
  clientId?: string,
  clientSecret?: string,
): Promise<TokenPayload> => {
  if (!token.refresh_token) throw new Error('refresh_token ausente');
  const id = clientId || process.env.GOOGLE_CLIENT_ID;
  const secret = clientSecret || process.env.GOOGLE_CLIENT_SECRET;
  if (!id || !secret) throw new Error('client_id/client_secret ausentes');

  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: token.refresh_token,
    client_id: id,
    client_secret: secret,
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`refresh falhou: ${res.status} ${text}`);
  }

  const body = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    token_type?: string;
    scope?: string;
  };

  if (!body.access_token) throw new Error('refresh sem access_token');

  const expiry = body.expires_in ? new Date(Date.now() + body.expires_in * 1000).toISOString() : undefined;

  return {
    ...token,
    access_token: body.access_token,
    expiry,
    token_type: body.token_type ?? token.token_type,
  };
};

const fetchProfile = async (accessToken: string): Promise<Profile> => {
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,photoLink)',
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`perfil falhou: ${res.status} ${text}`);
  }

  const body = (await res.json()) as {
    user?: { displayName?: string; emailAddress?: string; photoLink?: string };
  };
  const user = body.user ?? {};
  return {
    displayName: user.displayName ?? 'Usuário',
    email: user.emailAddress ?? '',
    photoUrl: user.photoLink,
    source: 'google',
  };
};

export async function getGoogleProfile(configPath: string): Promise<Profile> {
  const content = readConfig(configPath);
  if (!content) throw new Error('rclone.conf não encontrado');

  const { lines, start, end } = findRemoteBlock(content);
  if (start === -1 || end === -1) throw new Error('remote do Drive não encontrado');
  const blockLines = lines.slice(start + 1, end);
  const token = findToken(blockLines);
  console.debug('[profile] token encontrado:', !!token, 'refresh_token:', !!token?.refresh_token);
  if (!token?.access_token && !token?.refresh_token) {
    throw new Error('token ausente no remote');
  }

  const clientIdLine = blockLines.find((l) => l.trim().startsWith('client_id'));
  const clientSecretLine = blockLines.find((l) => l.trim().startsWith('client_secret'));
  const clientId = clientIdLine?.split('=').slice(1).join('=').trim();
  const clientSecret = clientSecretLine?.split('=').slice(1).join('=').trim();

  let tokenToUse = token;
  if (!tokenToUse.access_token || tokenExpired(tokenToUse)) {
    console.debug('[profile] token expirado ou ausente, tentando refresh');
    tokenToUse = await refreshToken(tokenToUse, clientId, clientSecret);
    const updatedBlock = replaceTokenInBlock(blockLines, tokenToUse);
    const nextLines = [...lines.slice(0, start + 1), ...updatedBlock, ...lines.slice(end)];
    writeConfig(configPath, nextLines.join('\n'));
  }

  console.debug('[profile] chamando Drive about');
  const profile = await fetchProfile(tokenToUse.access_token as string);
  console.debug('[profile] profile data:', { displayName: profile.displayName, email: profile.email, source: profile.source });
  return profile;
}

export function getLocalProfile(): Profile {
  try {
    if (!existsSync(profilePath)) {
      writeFileSync(profilePath, JSON.stringify({ displayName: '', email: '', photoUrl: '' }, null, 2));
    }
    const raw = readFileSync(profilePath, 'utf-8');
    const parsed = JSON.parse(raw) as LocalProfile;
    return {
      displayName: parsed.displayName ?? '',
      email: parsed.email ?? '',
      photoUrl: parsed.photoUrl,
      source: 'local',
    };
  } catch {
    return { displayName: '', email: '', photoUrl: '', source: 'local' };
  }
}

export function setLocalProfile(profile: LocalProfile) {
  const data = {
    displayName: profile.displayName ?? '',
    email: profile.email ?? '',
    photoUrl: profile.photoUrl ?? '',
  };
  try {
    writeFileSync(profilePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (error) {
    console.warn('[googleProfile] Falha ao salvar profile local:', (error as Error).message);
  }
}
