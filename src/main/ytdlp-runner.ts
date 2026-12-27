import { spawn, type ChildProcess } from 'child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'fs';
import { basename, dirname, extname, join } from 'path';
import { app, session } from 'electron';
import { sanitizeFilename } from 'snagmedia-native';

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

function resolveDenoPath(): string | null {
  const exe = process.platform === 'win32' ? 'deno.exe' : 'deno';
  const platformKey = `${process.platform}-${process.arch}`;
  const basePath = app.isPackaged ? process.resourcesPath : join(process.cwd(), 'resources');
  const bundled = join(basePath, 'bin', platformKey, exe);
  if (existsSync(bundled)) return bundled;

  if (process.platform === 'darwin') {
    if (existsSync('/opt/homebrew/bin/deno')) return '/opt/homebrew/bin/deno';
    if (existsSync('/usr/local/bin/deno')) return '/usr/local/bin/deno';
  }
  return null;
}

function buildSubprocessEnv(): NodeJS.ProcessEnv {
  if (process.platform === 'darwin') {
    const extra = ['/opt/homebrew/bin', '/usr/local/bin'];
    const current = (process.env.PATH || '/usr/bin:/bin:/usr/sbin:/sbin').split(':');
    const merged = [...extra, ...current.filter((p) => p && !extra.includes(p))];
    return { ...process.env, PATH: merged.join(':') };
  }
  return process.env;
}

function isYoutubeUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'youtu.be' || host.endsWith('youtube.com');
  } catch {
    return false;
  }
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

function parseHmsToSeconds(h: string, m: string, s: string): number {
  return parseInt(h, 10) * 3600 + parseInt(m, 10) * 60 + parseFloat(s);
}

async function writeBrowserCookiesFile(url: string): Promise<string | null> {
  try {
    const browserSession = session.fromPartition('persist:snagmedia-browser');
    const cookies = await browserSession.cookies.get({ url });
    if (!cookies || cookies.length === 0) return null;

    const lines = ['# Netscape HTTP Cookie File'];
    for (const c of cookies) {
      const domain = c.domain || '';
      if (!domain) continue;
      const includeSubdomains = domain.startsWith('.') ? 'TRUE' : 'FALSE';
      const path = c.path || '/';
      const secure = c.secure ? 'TRUE' : 'FALSE';
      const expiry = c.expirationDate ? Math.floor(c.expirationDate) : 0;
      lines.push(`${domain}\t${includeSubdomains}\t${path}\t${secure}\t${expiry}\t${c.name}\t${c.value}`);
    }
    if (lines.length <= 1) return null;

    const cookiePath = join(
      app.getPath('temp'),
      `snagmedia-cookies-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.txt`
    );
    writeFileSync(cookiePath, lines.join('\n') + '\n', 'utf8');
    return cookiePath;
  } catch {
    return null;
  }
}

export function runYtdlpDownload(params: {
  url: string;
  destDir: string;
  audioOnly?: boolean;
  referer?: string;
  onProgress: (info: YtdlpProgress) => void;
}): { promise: Promise<string>; cancel: () => void } {
  const ytdlpBin = resolveBinary('yt-dlp');
  const ffmpegBin = resolveBinary('ffmpeg');

  const formatArgs = params.audioOnly
    ? ['-x', '--audio-format', 'mp3', '--audio-quality', '0']
    : ['-f', 'bv*+ba/b', '--merge-output-format', 'mp4'];

  let child: ChildProcess | null = null;
  let canceled = false;
  let cookieFilePath: string | null = null;

  const cleanupCookies = () => {
    if (cookieFilePath && existsSync(cookieFilePath)) {
      try {
        unlinkSync(cookieFilePath);
      } catch {
        // Ignore cleanup errors
      }
      cookieFilePath = null;
    }
  };

  const promise = (async () => {
    cookieFilePath = await writeBrowserCookiesFile(params.url);
    if (canceled) {
      cleanupCookies();
      throw new Error('Download canceled');
    }

    const denoBin = resolveDenoPath();
    const spawnEnv = buildSubprocessEnv();

    const runOnce = (useCookies: boolean) => {
      const args = [
        '--newline',
        '--no-playlist',
        '--restrict-filenames',
        '--socket-timeout',
        '15',
        '--retries',
        '3',
        '--fragment-retries',
        '3',
        '--user-agent',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        ...(denoBin ? ['--js-runtimes', `deno:${denoBin}`] : []),
        ...(params.referer ? ['--referer', params.referer] : []),
        ...(useCookies && cookieFilePath ? ['--cookies', cookieFilePath] : []),
        ...formatArgs,
        '-o',
        join(params.destDir, '%(title).120B.%(ext)s'),
        params.url
      ];

      if (existsSync(ffmpegBin)) {
        args.unshift('--ffmpeg-location', dirname(ffmpegBin));
      }

      return new Promise<string>((resolve, reject) => {
        child = spawn(ytdlpBin, args, { windowsHide: true, env: spawnEnv });
        let lastFilePath = '';
        let stderrText = '';
        let ffmpegDurationSec = 0;
        let lastProgress = 0;

        const handleStdoutChunk = (raw: Buffer) => {
          const lines = raw.toString('utf8').split(/[\r\n]+/);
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

            const extractAudioMatch = line.match(/\[ExtractAudio\] Destination:\s+(.+)$/);
            if (extractAudioMatch) {
              lastFilePath = extractAudioMatch[1].trim();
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

              lastProgress = progress;
              params.onProgress({
                progress,
                downloadedBytes,
                totalBytes,
                speedBps,
                filePath: lastFilePath || undefined
              });
              continue;
            }

            // Handle unknown-size or fragment-based HLS progress lines
            const pctOnlyMatch = line.match(/\[download\]\s+([\d.]+)%/);
            const fragMatch = line.match(/\(frag\s+(\d+)\/(\d+)\)/i);
            if (pctOnlyMatch || fragMatch) {
              let progress = lastProgress;
              if (pctOnlyMatch) {
                progress = Math.min(100, Math.max(0, parseFloat(pctOnlyMatch[1])));
              } else if (fragMatch) {
                const cur = parseInt(fragMatch[1], 10);
                const tot = parseInt(fragMatch[2], 10);
                if (tot > 0) progress = Math.min(100, Math.round((cur / tot) * 100));
              }
              lastProgress = progress;
              params.onProgress({
                progress,
                downloadedBytes: 0,
                totalBytes: 0,
                speedBps: 0,
                filePath: lastFilePath || undefined
              });
            }
          }
        };

        const handleStderrChunk = (raw: Buffer) => {
          const text = raw.toString('utf8');
          stderrText += text;
          if (stderrText.length > 2000) {
            stderrText = stderrText.slice(-2000);
          }

          const durMatch = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
          if (durMatch) {
            ffmpegDurationSec = parseHmsToSeconds(durMatch[1], durMatch[2], durMatch[3]);
          }

          const lines = text.split(/[\r\n]+/);
          for (const line of lines) {
            const timeMatch = line.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
            const sizeMatch = line.match(/size=\s*(\d+)\s*([KMG]?i?B)/i);
            if (!timeMatch && !sizeMatch) continue;

            const downloadedBytes = sizeMatch ? parseSizeToBytes(sizeMatch[1], sizeMatch[2]) : 0;
            let progress = lastProgress;
            if (timeMatch && ffmpegDurationSec > 0) {
              const curSec = parseHmsToSeconds(timeMatch[1], timeMatch[2], timeMatch[3]);
              progress = Math.min(99, Math.max(lastProgress, Math.round((curSec / ffmpegDurationSec) * 100)));
            }
            lastProgress = progress;
            params.onProgress({
              progress,
              downloadedBytes,
              totalBytes: 0,
              speedBps: 0,
              filePath: lastFilePath || undefined
            });
          }
        };

        child.stdout?.on('data', handleStdoutChunk);
        child.stderr?.on('data', handleStderrChunk);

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
            const rawErr = stderrText.trim();
            if (/Unsupported URL/i.test(rawErr)) {
              reject(
                new Error(
                  '이 페이지는 직접 추출을 지원하지 않습니다. 브라우저의 [미디어] 패널 새로고침(↻) 또는 [지정 추출]을 이용해 주세요.'
                )
              );
              return;
            }
            reject(new Error(rawErr || `yt-dlp 종료 코드 ${code}`));
          }
        });
      });
    };

    try {
      return await runOnce(Boolean(cookieFilePath));
    } catch (err) {
      if (!canceled && cookieFilePath && isYoutubeUrl(params.url)) {
        return await runOnce(false);
      }
      throw err;
    } finally {
      cleanupCookies();
    }
  })();

  return {
    promise,
    cancel: () => {
      canceled = true;
      child?.kill('SIGTERM');
      cleanupCookies();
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

export async function convertRecordedBufferToMp3(
  audioBytes: Uint8Array,
  destDir: string,
  title?: string
): Promise<{ filePath: string; filename: string }> {
  const ffmpegBin = resolveBinary('ffmpeg');
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0')
  ].join('');
  const cleanTitle = sanitizeFilename((title ?? '').trim()).replace(/\.[^.]+$/, '');
  const baseStem = cleanTitle ? `${cleanTitle}-${stamp}` : `recording-${stamp}`;
  const destPath = uniqueAudioDestPath(join(destDir, `${baseStem}.webm`));
  const tempPath = join(app.getPath('temp'), `snagmedia-rec-${Date.now()}.webm`);

  writeFileSync(tempPath, Buffer.from(audioBytes));

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        ffmpegBin,
        ['-y', '-i', tempPath, '-vn', '-acodec', 'libmp3lame', '-q:a', '2', destPath],
        { windowsHide: true }
      );
      let stderrText = '';
      child.stderr?.on('data', (chunk: Buffer) => {
        stderrText += chunk.toString('utf8');
        if (stderrText.length > 1500) stderrText = stderrText.slice(-1500);
      });
      child.on('error', (err) => reject(new Error(`ffmpeg 실행 실패: ${err.message}`)));
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(stderrText.trim() || `ffmpeg 종료 코드 ${code}`));
      });
    });
  } finally {
    try {
      unlinkSync(tempPath);
    } catch {
      // Ignore temp cleanup errors
    }
  }

  return { filePath: destPath, filename: basename(destPath) };
}

function runFfmpeg(args: string[]): Promise<void> {
  const ffmpegBin = resolveBinary('ffmpeg');
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegBin, args, { windowsHide: true });
    let stderrText = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrText += chunk.toString('utf8');
      if (stderrText.length > 1500) stderrText = stderrText.slice(-1500);
    });
    child.on('error', (err) => reject(new Error(`ffmpeg 실행 실패: ${err.message}`)));
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderrText.trim() || `ffmpeg 종료 코드 ${code}`));
    });
  });
}

export async function pitchShiftWavBuffer(
  wavBytes: Uint8Array,
  sampleRate: number,
  semitones: number
): Promise<Uint8Array> {
  if (semitones === 0) return wavBytes;
  const clampedSemi = Math.max(-12, Math.min(12, semitones));
  const pitchRatio = Math.pow(2, clampedSemi / 12);
  const tempoRatio = Math.pow(2, -clampedSemi / 12);
  const sr = Math.max(8000, Math.round(sampleRate || 44100));

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const inPath = join(app.getPath('temp'), `snagmedia-pitch-in-${stamp}.wav`);
  const outPath = join(app.getPath('temp'), `snagmedia-pitch-out-${stamp}.wav`);

  writeFileSync(inPath, Buffer.from(wavBytes));
  try {
    const filter = `asetrate=${(sr * pitchRatio).toFixed(2)},aresample=${sr},atempo=${tempoRatio.toFixed(6)}`;
    await runFfmpeg(['-y', '-i', inPath, '-af', filter, '-f', 'wav', outPath]);
    return new Uint8Array(readFileSync(outPath));
  } finally {
    try {
      unlinkSync(inPath);
    } catch {}
    try {
      unlinkSync(outPath);
    } catch {}
  }
}

export async function exportWavBufferToMp3(
  wavBytes: Uint8Array,
  destPath: string
): Promise<{ filePath: string; filename: string }> {
  const tempPath = join(app.getPath('temp'), `snagmedia-export-${Date.now()}.wav`);
  writeFileSync(tempPath, Buffer.from(wavBytes));
  try {
    await runFfmpeg(['-y', '-i', tempPath, '-vn', '-acodec', 'libmp3lame', '-q:a', '2', destPath]);
    return { filePath: destPath, filename: basename(destPath) };
  } finally {
    try {
      unlinkSync(tempPath);
    } catch {}
  }
}

export async function decodeMediaFileToWav(filePath: string): Promise<Uint8Array> {
  const outPath = join(
    app.getPath('temp'),
    `snagmedia-decode-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.wav`
  );
  try {
    await runFfmpeg([
      '-y',
      '-i',
      filePath,
      '-vn',
      '-acodec',
      'pcm_s16le',
      '-ar',
      '44100',
      '-ac',
      '2',
      '-f',
      'wav',
      outPath
    ]);
    return new Uint8Array(readFileSync(outPath));
  } finally {
    try {
      unlinkSync(outPath);
    } catch {}
  }
}

export interface VideoKeepSegment {
  start: number;
  end: number;
}

export async function exportEditedVideoMp4(
  sourceVideoPath: string,
  editedAudioWav: Uint8Array,
  segments: VideoKeepSegment[],
  destPath: string
): Promise<{ filePath: string; filename: string }> {
  const tempAudioPath = join(app.getPath('temp'), `snagmedia-v-audio-${Date.now()}.wav`);
  writeFileSync(tempAudioPath, Buffer.from(editedAudioWav));

  try {
    const validSegments = segments.filter((s) => s.end - s.start > 0.02);
    if (validSegments.length === 0) {
      throw new Error('내보낼 비디오 구간이 없습니다.');
    }

    const filterParts: string[] = [];
    const concatInputs: string[] = [];
    validSegments.forEach((seg, idx) => {
      filterParts.push(
        `[0:v]trim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},setpts=PTS-STARTPTS[v${idx}]`
      );
      concatInputs.push(`[v${idx}]`);
    });

    const filterComplex =
      validSegments.length === 1
        ? `${filterParts[0].replace('[v0]', '[vout]')}`
        : `${filterParts.join(';')};${concatInputs.join('')}concat=n=${validSegments.length}:v=1:a=0[vout]`;

    await runFfmpeg([
      '-y',
      '-i',
      sourceVideoPath,
      '-i',
      tempAudioPath,
      '-filter_complex',
      filterComplex,
      '-map',
      '[vout]',
      '-map',
      '1:a:0',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-shortest',
      destPath
    ]);

    return { filePath: destPath, filename: basename(destPath) };
  } finally {
    try {
      unlinkSync(tempAudioPath);
    } catch {}
  }
}
