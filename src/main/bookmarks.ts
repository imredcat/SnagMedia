import { app } from 'electron';
import { randomUUID } from 'crypto';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { BookmarkItem } from '../shared/types';

function bookmarksFilePath(): string {
  return join(app.getPath('userData'), 'bookmarks.json');
}

export function listBookmarks(): BookmarkItem[] {
  const filePath = bookmarksFilePath();
  if (!existsSync(filePath)) return [];
  try {
    const raw = readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBookmarks(items: BookmarkItem[]): void {
  writeFileSync(bookmarksFilePath(), JSON.stringify(items, null, 2), 'utf8');
}

export function addBookmark(title: string, url: string): BookmarkItem[] {
  const current = listBookmarks();
  if (current.some((b) => b.url === url)) {
    return current;
  }
  const next: BookmarkItem[] = [
    {
      id: randomUUID().slice(0, 8),
      title: title.trim() || url,
      url,
      createdAt: Date.now()
    },
    ...current
  ];
  saveBookmarks(next);
  return next;
}

export function removeBookmark(idOrUrl: string): BookmarkItem[] {
  const next = listBookmarks().filter((b) => b.id !== idOrUrl && b.url !== idOrUrl);
  saveBookmarks(next);
  return next;
}
