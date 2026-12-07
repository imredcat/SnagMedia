import { existsSync, mkdirSync, createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { get } from 'node:https';

const TARGET_DIR = join(process.cwd(), 'resources', 'bin', 'win32-x64');
const FILES = [
  {
    name: 'yt-dlp.exe',
    url: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
  },
  {
    name: 'ffmpeg.exe',
    url: 'https://github.com/eugeneware/ffmpeg-static/releases/latest/download/ffmpeg-win32-x64'
  }
];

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
    console.log(`[done] ${dest}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
