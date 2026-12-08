import { useEffect, useRef, useState } from 'react';
import { Settings, X } from 'lucide-react';
import type { AppSettings, LanguageMode, ThemeMode } from '@shared/types';
import type { AppMessages } from '../i18n';

interface SettingsDialogProps {
  open: boolean;
  settings: AppSettings;
  t: AppMessages;
  onSave: (next: AppSettings) => Promise<void> | void;
  onClose: () => void;
}

const THEME_META: Array<{ id: ThemeMode; bg: string; accent: string }> = [
  { id: 'light', bg: '#f6f7f9', accent: '#2563eb' },
  { id: 'dark', bg: '#0f1117', accent: '#4f8cff' },
  { id: 'beige-warm', bg: '#f5efe6', accent: '#b45309' },
  { id: 'dark-gold', bg: '#121210', accent: '#c9a227' },
  { id: 'system', bg: 'linear-gradient(135deg, #f6f7f9 50%, #0f1117 50%)', accent: '#4f8cff' }
];

const LANGUAGE_OPTIONS: LanguageMode[] = ['system', 'ko', 'en', 'ja', 'es'];

export default function SettingsDialog({
  open,
  settings,
  t,
  onSave,
  onClose
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [startPage, setStartPage] = useState(settings.startPage);
  const [theme, setTheme] = useState<ThemeMode>(settings.theme);
  const [language, setLanguage] = useState<LanguageMode>(settings.language ?? 'system');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStartPage(settings.startPage);
      setTheme(settings.theme);
      setLanguage(settings.language ?? 'system');
    }
  }, [open, settings.startPage, settings.theme, settings.language]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        onClose();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        startPage: startPage.trim() || 'https://www.google.com',
        theme,
        language
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog"
      aria-labelledby="settings-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <form className="settings-dialog-box" onSubmit={handleSubmit}>
        <header className="settings-dialog-header">
          <h1 id="settings-dialog-title" className="settings-dialog-title">
            <Settings size={16} aria-hidden="true" />
            <span>{t.settings.title}</span>
          </h1>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={t.settings.cancel}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </header>

        <div className="settings-dialog-body">
          <div className="settings-field">
            <label htmlFor="settings-start-page" className="settings-label">
              {t.settings.startPage}
            </label>
            <input
              id="settings-start-page"
              type="text"
              className="settings-input"
              value={startPage}
              onChange={(e) => setStartPage(e.target.value)}
              placeholder="https://www.google.com"
            />
            <span className="settings-hint">{t.settings.startPageHint}</span>
          </div>

          <div className="settings-field">
            <label htmlFor="settings-language" className="settings-label">
              {t.settings.language}
            </label>
            <select
              id="settings-language"
              className="settings-input"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageMode)}
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang} value={lang}>
                  {t.settings.languages[lang]}
                </option>
              ))}
            </select>
            <span className="settings-hint">{t.settings.languageHint}</span>
          </div>

          <div className="settings-field">
            <span className="settings-label">{t.settings.theme}</span>
            <div className="settings-theme-grid" role="radiogroup" aria-label={t.settings.theme}>
              {THEME_META.map((opt) => {
                const selected = theme === opt.id;
                const copy = t.settings.themes[opt.id];
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`settings-theme-card ${selected ? 'active' : ''}`}
                    onClick={() => setTheme(opt.id)}
                  >
                    <span
                      className="settings-theme-swatch"
                      style={{ background: opt.bg }}
                      aria-hidden="true"
                    >
                      <span
                        className="settings-theme-swatch-accent"
                        style={{ background: opt.accent }}
                      />
                    </span>
                    <span className="settings-theme-info">
                      <span className="settings-theme-name">{copy.name}</span>
                      <span className="settings-theme-desc">{copy.desc}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <footer className="settings-dialog-footer">
          <button type="button" className="text-btn" onClick={onClose}>
            {t.settings.cancel}
          </button>
          <button type="submit" className="text-btn settings-save-btn" disabled={saving}>
            {saving ? t.settings.saving : t.settings.save}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
