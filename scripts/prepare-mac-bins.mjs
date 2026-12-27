import { existsSync, mkdirSync, createWriteStream, chmodSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { get } from 'node:https';
import { execFileSync } from 'node:child_process';

// macOS(arm64)용 yt-dlp / ffmpeg / deno 바이너리를 resources/bin/darwin-arm64 에 준비한다.
// 앱(ytdlp-runner)은 이 폴더를 먼저 찾고, 없으면 Homebrew 경로로 폴백한다.
const TARGET_DIR = join(process.cwd(), 'resources', 'bin', 'darwin-arm64');
const FILES = [
  {
    name: 'yt-dlp',
    url: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos'
  },
  {
    name: 'ffmpeg',
    url: 'https://github.com/eugeneware/ffmpeg-static/releases/latest/download/ffmpeg-darwin-arm64'
  }
];
const DENO = {
  name: 'deno',
  zipName: 'deno.zip',
  url: 'https://github.com/denoland/deno/releases/latest/download/deno-aarch64-apple-darwin.zip'
};

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const req = get(url, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        download(res.headers.location, dest).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        return;
      }
      const file = createWriteStream(dest);
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
      file.on('error', reject);
    });
    req.on('error', reject);
  });
}

async function main() {
  mkdirSync(TARGET_DIR, { recursive: true });
  for (const item of FILES) {
    const dest = join(TARGET_DIR, item.name);
    if (existsSync(dest)) {
      console.log(`[skip] ${item.name} already exists`);
      continue;
    }
    console.log(`[download] ${item.name}...`);
    await download(item.url, dest);
    chmodSync(dest, 0o755);
    console.log(`[done] ${dest}`);
  }

  const denoDest = join(TARGET_DIR, DENO.name);
  if (existsSync(denoDest)) {
    console.log(`[skip] ${DENO.name} already exists`);
  } else {
    const zipDest = join(TARGET_DIR, DENO.zipName);
    console.log(`[download] ${DENO.name}...`);
    await download(DENO.url, zipDest);
    execFileSync('ditto', ['-x', '-k', zipDest, TARGET_DIR]);
    rmSync(zipDest, { force: true });
    chmodSync(denoDest, 0o755);
    console.log(`[done] ${denoDest}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
