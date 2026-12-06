import { spawn, type ChildProcess } from 'child_process';
import { existsSync } from 'fs';
import { basename, dirname, extname, join } from 'path';
import { app } from 'electron';

export interface YtdlpProgress {
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  filePath?: string;
}

function parseSizeToBytes(value: string, unit: string): number {
  const num = parseFloat(value);
  if (Number.isNaN(num)) return 0;
  const u = unit.toLowerCase();
  if (u.startsWith('k')) return num * 1024;
  if (u.startsWith('m')) return num * 1024 * 1024;
  if (u.startsWith('g')) return num * 1024 * 1024 * 1024;
  return num;
}

export function resolveBinary(name: 'yt-dlp' | 'ffmpeg'): string {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  const platformKey = `${process.platform}-${process.arch}`;
  const basePath = app.isPackaged ? process.resourcesPath : join(process.cwd(), 'resources');
  const bundled = join(basePath, 'bin', platformKey, exe);
  if (existsSync(bundled)) {
    return bundled;
  }

  if (process.platform === 'darwin') {
    const brewPath = `/opt/homebrew/bin/${exe}`;
    if (existsSync(brewPath)) return brewPath;
    const usrLocalPath = `/usr/local/bin/${exe}`;
    if (existsSync(usrLocalPath)) return usrLocalPath;
  }

  return exe;
}

export function runYtdlpDownload(params: {
  url: string;
  destDir: string;
  audioOnly?: boolean;
  onProgress: (info: YtdlpProgress) => void;
}): { promise: Promise<string>; cancel: () => void } {
  const ytdlpBin = resolveBinary('yt-dlp');
  const ffmpegBin = resolveBinary('ffmpeg');

  const formatArgs = params.audioOnly
    ? ['-x', '--audio-format', 'mp3', '--audio-quality', '0']
    : ['-f', 'bv*+ba/b', '--merge-output-format', 'mp4'];

  const args = [
    '--newline',
    '--no-playlist',
    '--restrict-filenames',
    ...formatArgs,
    '-o',
    join(params.destDir, '%(title).120B.%(ext)s'),
    params.url
  ];

  if (existsSync(ffmpegBin)) {
    args.unshift('--ffmpeg-location', dirname(ffmpegBin));
  }

  let child: ChildProcess | null = null;
  let canceled = false;

  const promise = new Promise<string>((resolve, reject) => {
    child = spawn(ytdlpBin, args, { windowsHide: true });
    let lastFilePath = '';
    let stderrText = '';

    const handleChunk = (raw: Buffer) => {
      const lines = raw.toString('utf8').split(/\r?\n/);
      for (const line of lines) {
        if (!line.trim()) continue;

        const destMatch = line.match(/\[download\] Destination:\s+(.+)$/);
        if (destMatch) {
          lastFilePath = destMatch[1].trim();
        }

        const alreadyMatch = line.match(/\[download\]\s+(.+?)\s+has already been downloaded/);
        if (alreadyMatch) {
          lastFilePath = alreadyMatch[1].trim();
        }

        const mergeMatch = line.match(/\[Merger\] Merging formats into "(.+)"/);
        if (mergeMatch) {
          lastFilePath = mergeMatch[1].trim();
        }

        const progMatch = line.match(
          /\[download\]\s+([\d.]+)%\s+of\s+~?\s*([\d.]+)([KMG]?i?B)(?:\s+at\s+([\d.]+)([KMG]?i?B)\/s)?/i
        );
        if (progMatch) {
          const progress = Math.min(100, Math.max(0, parseFloat(progMatch[1])));
          const totalBytes = parseSizeToBytes(progMatch[2], progMatch[3]);
          const downloadedBytes = (totalBytes * progress) / 100;
          const speedBps =
            progMatch[4] && progMatch[5] ? parseSizeToBytes(progMatch[4], progMatch[5]) : 0;

          params.onProgress({
            progress,
            downloadedBytes,
            totalBytes,
            speedBps,
            filePath: lastFilePath || undefined
          });
        }
      }
    };

    child.stdout?.on('data', handleChunk);
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrText += chunk.toString('utf8');
      if (stderrText.length > 2000) {
        stderrText = stderrText.slice(-2000);
      }
    });

    child.on('error', (err) => {
      reject(new Error(`yt-dlp 실행 실패 (${ytdlpBin}): ${err.message}`));
    });

    child.on('close', (code) => {
      if (canceled) {
        reject(new Error('Download canceled'));
        return;
      }
      if (code === 0) {
        resolve(lastFilePath || params.destDir);
      } else {
        reject(new Error(stderrText.trim() || `yt-dlp 종료 코드 ${code}`));
      }
    });
  });

  return {
    promise,
    cancel: () => {
      canceled = true;
      child?.kill('SIGTERM');
    }
  };
}

function uniqueAudioDestPath(videoPath: string): string {
  const dir = dirname(videoPath);
  const stem = basename(videoPath, extname(videoPath));
  const initial = join(dir, `${stem}.mp3`);
  if (!existsSync(initial)) return initial;
  for (let i = 1; i < 1000; i++) {
    const candidate = join(dir, `${stem} (${i}).mp3`);
    if (!existsSync(candidate)) return candidate;
  }
  return initial;
}

export function extractAudioWithFfmpeg(videoPath: string): Promise<string> {
  const ffmpegBin = resolveBinary('ffmpeg');
  const destPath = uniqueAudioDestPath(videoPath);

  return new Promise((resolve, reject) => {
    const child = spawn(
      ffmpegBin,
      ['-y', '-i', videoPath, '-vn', '-acodec', 'libmp3lame', '-q:a', '2', destPath],
      { windowsHide: true }
    );
    let stderrText = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrText += chunk.toString('utf8');
      if (stderrText.length > 1500) stderrText = stderrText.slice(-1500);
    });
    child.on('error', (err) => reject(new Error(`ffmpeg 실행 실패: ${err.message}`)));
    child.on('close', (code) => {
      if (code === 0) resolve(destPath);
      else reject(new Error(stderrText.trim() || `ffmpeg 종료 코드 ${code}`));
    });
  });
}
