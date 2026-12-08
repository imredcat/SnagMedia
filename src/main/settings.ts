import { app } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { AppSettings, LanguageMode, ThemeMode } from '../shared/types';

export const DEFAULT_START_PAGE = 'https://www.google.com';

const VALID_THEMES: ThemeMode[] = ['light', 'dark', 'beige-warm', 'dark-gold', 'system'];
const VALID_LANGUAGES: LanguageMode[] = ['system', 'ko', 'en', 'ja', 'es'];

const DEFAULT_SETTINGS: AppSettings = {
  startPage: DEFAULT_START_PAGE,
  theme: 'dark',
  language: 'system'
};

function settingsFilePath(): string {
  return join(app.getPath('userData'), 'settings.json');
}

function normalizeStartPage(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_START_PAGE;
  const trimmed = raw.trim();
  if (!trimmed) return DEFAULT_START_PAGE;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return DEFAULT_START_PAGE;
}

function sanitizeSettings(raw: Partial<AppSettings>): AppSettings {
  return {
    startPage: normalizeStartPage(raw.startPage),
    theme: VALID_THEMES.includes(raw.theme as ThemeMode) ? (raw.theme as ThemeMode) : 'dark',
    language: VALID_LANGUAGES.includes(raw.language as LanguageMode)
      ? (raw.language as LanguageMode)
      : 'system'
  };
}

export function getSettings(): AppSettings {
  const filePath = settingsFilePath();
  if (!existsSync(filePath)) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return sanitizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function updateSettings(partial: Partial<AppSettings>): AppSettings {
  const current = getSettings();
  const next = sanitizeSettings({
    ...current,
    ...partial
  });
  writeFileSync(settingsFilePath(), JSON.stringify(next, null, 2), 'utf8');
  return next;
}
