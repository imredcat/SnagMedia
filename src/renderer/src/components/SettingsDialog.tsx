import { useEffect, useRef, useState } from 'react';
import { Settings, X } from 'lucide-react';
import type { AppSettings, ThemeMode } from '@shared/types';

interface SettingsDialogProps {
  open: boolean;
  settings: AppSettings;
  onSave: (next: AppSettings) => Promise<void> | void;
  onClose: () => void;
}

const THEME_OPTIONS: Array<{
  id: ThemeMode;
  name: string;
  desc: string;
  bg: string;
  accent: string;
}> = [
  {
    id: 'light',
    name: '밝은 테마',
    desc: '깔끔한 라이트 모드',
    bg: '#f6f7f9',
    accent: '#2563eb'
  },
  {
    id: 'dark',
    name: '어두운 테마',
    desc: '기본 다크 모드',
    bg: '#0f1117',
    accent: '#4f8cff'
  },
  {
    id: 'beige-warm',
    name: '베이지웜 테마',
    desc: '눈이 편안한 웜 베이지',
    bg: '#f5efe6',
    accent: '#b45309'
  },
  {
    id: 'dark-gold',
    name: '다크 골드 테마',
    desc: 'ToolsInbox 다크 + 골드',
    bg: '#121210',
    accent: '#c9a227'
  },
  {
    id: 'system',
    name: '시스템 테마',
    desc: 'OS 설정에 따라 자동 전환',
    bg: 'linear-gradient(135deg, #f6f7f9 50%, #0f1117 50%)',
    accent: '#4f8cff'
  }
];

export default function SettingsDialog({
  open,
  settings,
  onSave,
  onClose
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [startPage, setStartPage] = useState(settings.startPage);
  const [theme, setTheme] = useState<ThemeMode>(settings.theme);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStartPage(settings.startPage);
      setTheme(settings.theme);
    }
  }, [open, settings.startPage, settings.theme]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss for runtimes without native <dialog closedby="any">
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
        theme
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
            <span>설정</span>
          </h1>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="설정 창 닫기"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </header>

        <div className="settings-dialog-body">
          <div className="settings-field">
            <label htmlFor="settings-start-page" className="settings-label">
              시작 페이지
            </label>
            <input
              id="settings-start-page"
              type="text"
              className="settings-input"
              value={startPage}
              onChange={(e) => setStartPage(e.target.value)}
              placeholder="https://www.google.com"
            />
            <span className="settings-hint">
              앱 실행 시 또는 새 탭을 열 때 웹 브라우저에 표시되는 URL입니다.
            </span>
          </div>

          <div className="settings-field">
            <span className="settings-label">테마</span>
            <div className="settings-theme-grid" role="radiogroup" aria-label="테마 선택">
              {THEME_OPTIONS.map((opt) => {
                const selected = theme === opt.id;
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
                      <span className="settings-theme-name">{opt.name}</span>
                      <span className="settings-theme-desc">{opt.desc}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <footer className="settings-dialog-footer">
          <button type="button" className="text-btn" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="text-btn settings-save-btn" disabled={saving}>
            {saving ? '저장 중...' : '저장'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
