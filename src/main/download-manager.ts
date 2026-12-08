import { app, BrowserWindow, shell } from 'electron';
import { randomUUID } from 'crypto';
import { existsSync } from 'fs';
import { basename, join } from 'path';
import { cancelDownload as cancelRustDownload, downloadFile, sanitizeFilename } from 'snagmedia-native';
import type { DownloadEngineType, DownloadRequest, DownloadTask } from '../shared/types';
import { runYtdlpDownload } from './ytdlp-runner';

function deriveDefaultFilename(url: string): string {
  try {
    const parsed = new URL(url);
    const segment = parsed.pathname.split('/').filter(Boolean).pop();
    if (segment) return decodeURIComponent(segment);
  } catch {
    // Fallback below
  }
  return `snagmedia-${Date.now()}`;
}

export class DownloadManager {
  private readonly mainWindow: BrowserWindow;
  private readonly tasks = new Map<string, DownloadTask>();
  private readonly ytdlpCancelers = new Map<string, () => void>();

  constructor(mainWindow: BrowserWindow) {
    this.mainWindow = mainWindow;
  }

  listTasks(): DownloadTask[] {
    return Array.from(this.tasks.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  clearCompleted(): DownloadTask[] {
    for (const [id, task] of this.tasks.entries()) {
      if (task.status === 'completed' || task.status === 'canceled' || task.status === 'error') {
        this.tasks.delete(id);
      }
    }
    return this.listTasks();
  }

  async removeTasks(taskIds: string[], deleteFiles?: boolean): Promise<DownloadTask[]> {
    for (const taskId of taskIds) {
      const task = this.tasks.get(taskId);
      if (!task) continue;
      if (task.status === 'downloading') {
        if (task.engine === 'rust') {
          cancelRustDownload(taskId);
        } else {
          this.ytdlpCancelers.get(taskId)?.();
          this.ytdlpCancelers.delete(taskId);
        }
      } else if (
        deleteFiles &&
        task.status === 'completed' &&
        task.filePath &&
        existsSync(task.filePath)
      ) {
        await shell.trashItem(task.filePath).catch(() => {});
      }
      this.tasks.delete(taskId);
    }
    return this.listTasks();
  }

  startDownload(request: DownloadRequest): DownloadTask {
    const id = randomUUID().slice(0, 8);
    const mediaType = request.audioOnly ? 'audio' : (request.mediaType ?? 'page');
    const engine: DownloadEngineType =
      request.audioOnly
        ? 'ytdlp'
        : (request.engine ?? (mediaType === 'stream' || mediaType === 'page' ? 'ytdlp' : 'rust'));

    const rawFilename = request.filename?.trim() || deriveDefaultFilename(request.url);
    const filename = sanitizeFilename(rawFilename);
    const destDir = app.getPath('downloads');

    const task: DownloadTask = {
      id,
      url: request.url,
      filename,
      mediaType,
      engine,
      status: 'downloading',
      downloadedBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      progress: 0,
      filePath: join(destDir, filename),
      createdAt: Date.now()
    };

    this.tasks.set(id, task);
    this.emitTask(task);

    if (engine === 'rust') {
      this.executeRustDownload(task, destDir, request.referer);
    } else {
      this.executeYtdlpDownload(task, destDir, request.audioOnly, request.referer);
    }

    return task;
  }

  cancelTask(taskId: string): void {
    const task = this.tasks.get(taskId);
    if (!task) return;

    if (task.engine === 'rust') {
      cancelRustDownload(taskId);
    } else {
      this.ytdlpCancelers.get(taskId)?.();
    }

    task.status = 'canceled';
    task.speedBps = 0;
    this.emitTask(task);
  }

  private executeRustDownload(task: DownloadTask, destDir: string, referer?: string): void {
    downloadFile(task.id, task.url, destDir, task.filename, referer ?? null, (ev) => {
      const current = this.tasks.get(task.id);
      if (!current) return;

      current.downloadedBytes = ev.downloadedBytes;
      current.totalBytes = ev.totalBytes;
      current.speedBps = ev.speedBps;
      current.progress =
        ev.totalBytes > 0 ? Math.min(100, Math.round((ev.downloadedBytes / ev.totalBytes) * 100)) : 0;

      if (ev.filePath) {
        current.filePath = ev.filePath;
        current.filename = basename(ev.filePath);
      }

      if (ev.status === 'completed') {
        current.status = 'completed';
        current.progress = 100;
        current.speedBps = 0;
      } else if (ev.status === 'canceled') {
        current.status = 'canceled';
        current.speedBps = 0;
      } else if (ev.status === 'error') {
        current.status = 'error';
        current.error = ev.error ?? '다운로드 실패';
        current.speedBps = 0;
      }

      this.emitTask(current);
    }).catch((err) => {
      const current = this.tasks.get(task.id);
      if (!current || current.status === 'canceled' || current.status === 'completed') return;
      current.status = 'error';
      current.error = err instanceof Error ? err.message : String(err);
      current.speedBps = 0;
      this.emitTask(current);
    });
  }

  private executeYtdlpDownload(
    task: DownloadTask,
    destDir: string,
    audioOnly?: boolean,
    referer?: string
  ): void {
    const { promise, cancel } = runYtdlpDownload({
      url: task.url,
      destDir,
      audioOnly,
      referer,
      onProgress: (info) => {
        const current = this.tasks.get(task.id);
        if (!current) return;
        current.progress = Math.round(info.progress);
        current.downloadedBytes = info.downloadedBytes;
        current.totalBytes = info.totalBytes;
        current.speedBps = info.speedBps;
        if (info.filePath) {
          current.filePath = info.filePath;
          current.filename = basename(info.filePath);
        }
        this.emitTask(current);
      }
    });

    this.ytdlpCancelers.set(task.id, cancel);

    promise
      .then((finalPath) => {
        this.ytdlpCancelers.delete(task.id);
        const current = this.tasks.get(task.id);
        if (!current) return;
        current.status = 'completed';
        current.progress = 100;
        current.speedBps = 0;
        current.filePath = finalPath;
        if (finalPath !== destDir) {
          current.filename = basename(finalPath);
        }
        this.emitTask(current);
      })
      .catch((err) => {
        this.ytdlpCancelers.delete(task.id);
        const current = this.tasks.get(task.id);
        if (!current || current.status === 'canceled') return;
        current.status = 'error';
        current.error = err instanceof Error ? err.message : String(err);
        current.speedBps = 0;
        this.emitTask(current);
      });
  }

  private emitTask(task: DownloadTask): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('download:updated', { ...task });
    }
  }
}
