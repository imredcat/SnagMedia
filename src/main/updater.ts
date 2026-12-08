import { app, BrowserWindow, shell } from 'electron';
import { execFile } from 'child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync } from 'fs';
import { get as httpsGet } from 'https';
import { join } from 'path';
import { promisify } from 'util';
import type { UpdateState } from '../shared/types';

const execFileAsync = promisify(execFile);

const REPO_CANDIDATES: Array<{ owner: string; repo: string }> = [
  { owner: 'toolsinbox', repo: 'SnagMedia' },
  { owner: 'imredcat', repo: 'SnagMedia' }
];

async function fetchLatestRelease(): Promise<GithubReleaseResponse> {
  let lastErr: unknown;
  try {
    const releases = await fetchJson<GithubReleaseResponse[]>(
      'https://api.github.com/repos/toolsinbox/toolsinbox.github.io/releases?per_page=10'
    );
    const matched = releases.find(
      (r) => typeof r.tag_name === 'string' && r.tag_name.startsWith('snagmedia-v')
    );
    if (matched) {
      return {
        ...matched,
        tag_name: matched.tag_name.replace(/^snagmedia-/, '')
      };
    }
  } catch (err) {
    lastErr = err;
  }

  for (const target of REPO_CANDIDATES) {
    try {
      return await fetchJson<GithubReleaseResponse>(
        `https://api.github.com/repos/${target.owner}/${target.repo}/releases/latest`
      );
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('릴리스 정보를 가져올 수 없습니다.');
}

function parseVersion(raw: string): [number, number, number] {
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0];
  const parts = cleaned.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function isNewerVersion(latest: string, current: string): boolean {
  const [a1, a2, a3] = parseVersion(latest);
  const [b1, b2, b3] = parseVersion(current);
  if (a1 !== b1) return a1 > b1;
  if (a2 !== b2) return a2 > b2;
  return a3 > b3;
}

function fetchJson<T>(url: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = httpsGet(
      url,
      {
        headers: {
          'User-Agent': `SnagMedia/${app.getVersion()}`,
          Accept: 'application/vnd.github+json'
        }
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          fetchJson<T>(res.headers.location).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode ?? 0}`));
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body) as T);
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
  });
}

function downloadWithProgress(
  url: string,
  destPath: string,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = httpsGet(
      url,
      {
        headers: {
          'User-Agent': `SnagMedia/${app.getVersion()}`
        }
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          downloadWithProgress(res.headers.location, destPath, onProgress).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          reject(new Error(`다운로드 실패 (HTTP ${res.statusCode ?? 0})`));
          return;
        }
        const total = Number(res.headers['content-length'] ?? 0);
        let received = 0;
        const out = createWriteStream(destPath);
        res.on('data', (chunk: Buffer) => {
          received += chunk.length;
          if (total > 0) {
            onProgress(Math.min(100, Math.round((received / total) * 100)));
          }
        });
        res.pipe(out);
        out.on('finish', () => out.close(() => resolve()));
        out.on('error', reject);
      }
    );
    req.on('error', reject);
  });
}

interface GithubReleaseAsset {
  name: string;
  browser_download_url: string;
}

interface GithubReleaseResponse {
  tag_name: string;
  html_url: string;
  body?: string;
  assets?: GithubReleaseAsset[];
}

export class AppUpdater {
  private readonly mainWindow: BrowserWindow;
  private state: UpdateState = {
    status: 'idle',
    currentVersion: app.getVersion()
  };

  constructor(mainWindow: BrowserWindow) {
    this.mainWindow = mainWindow;
  }

  getState(): UpdateState {
    return this.state;
  }

  private setState(next: Partial<UpdateState>): UpdateState {
    this.state = {
      ...this.state,
      ...next,
      currentVersion: app.getVersion()
    };
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('updater:status', this.state);
    }
    return this.state;
  }

  async checkForUpdates(silent = false): Promise<UpdateState> {
    this.setState({ status: 'checking', error: undefined });
    try {
      const release = await fetchLatestRelease();
      const latestVersion = release.tag_name.replace(/^v/i, '');
      const currentVersion = app.getVersion();

      if (!isNewerVersion(latestVersion, currentVersion)) {
        return this.setState({
          status: silent ? 'idle' : 'up-to-date',
          latestVersion,
          releaseUrl: release.html_url
        });
      }

      const assets = release.assets ?? [];
      let chosen: GithubReleaseAsset | undefined;

      if (process.platform === 'darwin') {
        chosen =
          assets.find((a) => a.name.endsWith('-mac.zip')) ??
          assets.find((a) => a.name.endsWith('.dmg'));
      } else if (process.platform === 'win32') {
        chosen =
          assets.find((a) => a.name.endsWith('.exe') && a.name.toLowerCase().includes('setup')) ??
          assets.find((a) => a.name.endsWith('.exe'));
      }

      return this.setState({
        status: 'available',
        latestVersion,
        releaseNotes: release.body,
        releaseUrl: release.html_url,
        downloadUrl: chosen?.browser_download_url,
        assetName: chosen?.name,
        progress: 0
      });
    } catch (err) {
      if (silent) {
        return this.setState({ status: 'idle', error: undefined });
      }
      return this.setState({
        status: 'error',
        error: err instanceof Error ? err.message : '업데이트 확인 실패'
      });
    }
  }

  async downloadAndInstall(): Promise<void> {
    const { downloadUrl, assetName } = this.state;
    if (!downloadUrl || !assetName) {
      if (this.state.releaseUrl) {
        await shell.openExternal(this.state.releaseUrl);
      }
      return;
    }

    const workDir = join(app.getPath('temp'), `snagmedia-update-${Date.now()}`);
    mkdirSync(workDir, { recursive: true });
    const destPath = join(workDir, assetName);

    try {
      this.setState({ status: 'downloading', progress: 0, error: undefined });
      await downloadWithProgress(downloadUrl, destPath, (percent) => {
        this.setState({ status: 'downloading', progress: percent });
      });

      this.setState({ status: 'installing', progress: 100 });

      if (process.platform === 'darwin') {
        if (assetName.endsWith('.zip')) {
          const extractDir = join(workDir, 'extracted');
          mkdirSync(extractDir, { recursive: true });
          await execFileAsync('ditto', ['-xk', destPath, extractDir]);

          const appName =
            readdirSync(extractDir).find((name) => name.endsWith('.app')) ?? 'SnagMedia.app';
          const srcApp = join(extractDir, appName);
          if (!existsSync(srcApp)) {
            throw new Error('압축 해제된 앱을 찾을 수 없습니다.');
          }

          const targetApp = '/Applications/SnagMedia.app';
          await execFileAsync('rm', ['-rf', targetApp]);
          await execFileAsync('cp', ['-R', srcApp, targetApp]);
          await execFileAsync('xattr', ['-cr', targetApp]).catch(() => {});

          app.relaunch({ execPath: join(targetApp, 'Contents/MacOS/SnagMedia') });
          app.exit(0);
          return;
        }
        await shell.openPath(destPath);
        return;
      }

      if (process.platform === 'win32') {
        await shell.openPath(destPath);
        app.quit();
        return;
      }

      await shell.openPath(destPath);
    } catch (err) {
      this.setState({
        status: 'error',
        error: err instanceof Error ? err.message : '업데이트 설치 실패'
      });
    }
  }
}
