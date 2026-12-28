import { useEffect, useRef, useState } from 'react';
import { Globe, FolderOpen, Download, SlidersHorizontal, RefreshCw, ArrowDownToLine, X, HelpCircle, Settings } from 'lucide-react';
import type { AppSettings, DownloadTask, ExplorerFileEntry, ThemeMode, UpdateState } from '@shared/types';
import EditorPane, { type EditorTabItem, type EditorTabKind } from './components/EditorPane';
import BrowserPane from './components/BrowserPane';
import DownloadsPane from './components/DownloadsPane';
import ExplorerPane from './components/ExplorerPane';
import HelpDialog from './components/HelpDialog';
import QuickMediaDialog from './components/QuickMediaDialog';
import SettingsDialog from './components/SettingsDialog';
import { MESSAGES, resolveLocale } from './i18n';

type ActiveTab = 'browser' | 'downloads' | 'explorer' | 'editor';

function inferMediaType(filename: string, fallback: string): 'video' | 'audio' | 'image' | 'other' {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (['mp4', 'mkv', 'webm', 'mov', 'avi', 'flv', 'm4v'].includes(ext)) return 'video';
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'opus'].includes(ext)) return 'audio';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif', 'bmp'].includes(ext)) return 'image';
  if (fallback === 'video' || fallback === 'stream' || fallback === 'page') return 'video';
  if (fallback === 'audio') return 'audio';
  if (fallback === 'image') return 'image';
  return 'other';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('browser');
  const [currentDir, setCurrentDir] = useState<string>('');
  const [entries, setEntries] = useState<ExplorerFileEntry[]>([]);
  const [downloads, setDownloads] = useState<DownloadTask[]>([]);
  const [previewItem, setPreviewItem] = useState<ExplorerFileEntry | null>(null);
  const [editorTabs, setEditorTabs] = useState<EditorTabItem[]>([]);
  const [activeEditorTabId, setActiveEditorTabId] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>({
    startPage: 'https://www.google.com',
    theme: 'dark',
    language: 'system'
  });
  const locale = resolveLocale(settings.language ?? 'system');
  const t = MESSAGES[locale];
  const [error, setError] = useState<string | null>(null);
  const updateDialogRef = useRef<HTMLDialogElement | null>(null);

  const updateModalOpen = Boolean(
    updateState &&
      !updateDismissed &&
      (updateState.status === 'available' ||
        updateState.status === 'downloading' ||
        updateState.status === 'installing' ||
        (updateState.status === 'error' && updateState.latestVersion))
  );

  useEffect(() => {
    const dialog = updateDialogRef.current;
    if (!dialog) return;
    if (updateModalOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [updateModalOpen]);

  const isMac = window.snagmedia.getPlatform() === 'darwin';

  const loadDirectory = async (dir: string) => {
    try {
      setError(null);
      const list = await window.snagmedia.listDirectory(dir);
      setEntries(list);
      setCurrentDir(dir);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    const applyTheme = (mode: ThemeMode, systemDark: boolean) => {
      const resolved = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;
      document.documentElement.dataset.theme = resolved;
    };

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    applyTheme(settings.theme, mediaQuery.matches);

    const handleSystemChange = (e: MediaQueryListEvent) => {
      if (settings.theme === 'system') {
        applyTheme('system', e.matches);
      }
    };
    mediaQuery.addEventListener('change', handleSystemChange);
    return () => mediaQuery.removeEventListener('change', handleSystemChange);
  }, [settings.theme]);

  useEffect(() => {
    window.snagmedia.getSettings().then(setSettings).catch(() => {});
    window.snagmedia
      .getDefaultDownloadsDir()
      .then((dir) => loadDirectory(dir))
      .catch((e) => setError(String(e)));
    window.snagmedia.listDownloads().then(setDownloads).catch(() => {});
    window.snagmedia.getUpdateState().then(setUpdateState).catch(() => {});

    const unsubSettings = window.snagmedia.onSettingsUpdated(setSettings);

    const unsubUpdate = window.snagmedia.onUpdateStatus((nextState) => {
      setUpdateState(nextState);
      if (nextState.status === 'available') {
        setUpdateDismissed(false);
      }
    });

    const unsubDownload = window.snagmedia.onDownloadUpdated((updated) => {
      setDownloads((prev) => {
        const idx = prev.findIndex((t) => t.id === updated.id);
        if (idx === -1) return [updated, ...prev];
        const next = [...prev];
        next[idx] = updated;
        return next;
      });
    });

    return () => {
      unsubSettings();
      unsubDownload();
      unsubUpdate();
    };
  }, []);

  const activeDownloadCount = downloads.filter((d) => d.status === 'downloading').length;

  const handleOpenMedia = (entry: ExplorerFileEntry, _siblings: ExplorerFileEntry[]) => {
    setPreviewItem(entry);
  };

  const openEditorTab = (kind: EditorTabKind, filePath: string | null, titleOverride?: string) => {
    if (filePath) {
      const existing = editorTabs.find((t) => t.filePath === filePath && t.kind === kind);
      if (existing) {
        setActiveEditorTabId(existing.id);
        setActiveTab('editor');
        return;
      }
    }
    const id = `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const title =
      titleOverride ||
      (filePath ? filePath.split(/[/\\]/).pop() || filePath : null) ||
      (kind === 'image' ? t.editor.newImage : t.editor.newAudio);
    setEditorTabs((prev) => [...prev, { id, kind, filePath, title }]);
    setActiveEditorTabId(id);
    setActiveTab('editor');
  };

  const handleCloseEditorTab = (tabId: string) => {
    setEditorTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      const next = prev.filter((t) => t.id !== tabId);
      if (activeEditorTabId === tabId) {
        const fallback = next[Math.min(idx, next.length - 1)] ?? null;
        setActiveEditorTabId(fallback ? fallback.id : null);
      }
      return next;
    });
  };

  const handleUpdateEditorTabFile = (tabId: string, nextPath: string | null) => {
    setEditorTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== tabId) return tab;
        const title = nextPath
          ? nextPath.split(/[/\\]/).pop() || nextPath
          : tab.kind === 'image'
            ? t.editor.newImage
            : t.editor.newAudio;
        return { ...tab, filePath: nextPath, title };
      })
    );
  };

  const handleEditFile = (filePath: string, filenameOrFallback: string, mediaTypeFallback = '') => {
    const type = inferMediaType(filenameOrFallback, mediaTypeFallback);
    openEditorTab(type === 'image' ? 'image' : 'audio', filePath);
  };

  const handleEditDownloaded = (task: DownloadTask) => {
    if (!task.filePath) return;
    handleEditFile(task.filePath, task.filename, task.mediaType);
  };
  const handlePlayDownloaded = (task: DownloadTask) => {
    if (!task.filePath) return;
    const mediaType = inferMediaType(task.filename, task.mediaType);
    if (mediaType === 'other') {
      window.snagmedia.showItemInFolder(task.filePath);
      return;
    }
    const entry: ExplorerFileEntry = {
      name: task.filename,
      path: task.filePath,
      isDir: false,
      size: task.totalBytes || task.downloadedBytes,
      modifiedMs: task.createdAt,
      mediaType
    };
    setPreviewItem(entry);
  };

  return (
    <div className="app-shell">
      <header className={`titlebar ${isMac ? 'titlebar-mac' : ''}`}>
        <div className="brand">
          <Download size={16} />
          <span>SnagMedia</span>
        </div>

        <nav className="mode-tabs">
          <button
            className={activeTab === 'browser' ? 'active' : ''}
            onClick={() => setActiveTab('browser')}
          >
            <Globe size={15} />
            <span>{t.app.tabBrowser}</span>
          </button>
          <button
            className={activeTab === 'downloads' ? 'active' : ''}
            onClick={() => setActiveTab('downloads')}
          >
            <Download size={15} />
            <span>{t.app.tabDownloads}{activeDownloadCount > 0 ? ` (${activeDownloadCount})` : ''}</span>
          </button>
          <button
            className={activeTab === 'explorer' ? 'active' : ''}
            onClick={() => {
              setActiveTab('explorer');
              if (currentDir) loadDirectory(currentDir);
            }}
          >
            <FolderOpen size={15} />
            <span>{t.app.tabExplorer}</span>
          </button>
          <button
            className={activeTab === 'editor' ? 'active' : ''}
            onClick={() => setActiveTab('editor')}
          >
            <SlidersHorizontal size={15} />
            <span>{t.app.tabEditor}</span>
          </button>
        </nav>

        <div className="titlebar-right">
          <button
            type="button"
            className="help-trigger-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label={t.app.settings}
          >
            <Settings size={14} aria-hidden="true" />
            <span>{t.app.settings}</span>
          </button>
          <button
            type="button"
            className="help-trigger-btn"
            onClick={() => setHelpOpen(true)}
            aria-label={t.app.help}
          >
            <HelpCircle size={14} aria-hidden="true" />
            <span>{t.app.help}</span>
          </button>
        </div>
      </header>

      <main className="workspace">
        <div className={activeTab === 'browser' ? 'pane-visible' : 'pane-hidden'}>
          <BrowserPane
            isActive={
              activeTab === 'browser' &&
              previewItem === null &&
              !updateModalOpen &&
              !helpOpen &&
              !settingsOpen
            }
            downloads={downloads}
            t={t}
            onPlayDownloaded={handlePlayDownloaded}
            onRecordingSaved={(savedPath) => openEditorTab('audio', savedPath)}
            onCaptureSaved={(savedPath) => openEditorTab('image', savedPath)}
          />
        </div>

        {activeTab === 'downloads' && (
          <DownloadsPane
            tasks={downloads}
            t={t}
            onPlayDownloaded={handlePlayDownloaded}
            onEditDownloaded={handleEditDownloaded}
            onTasksChanged={setDownloads}
          />
        )}

        {activeTab === 'explorer' && (
          <ExplorerPane
            currentDir={currentDir}
            entries={entries}
            error={error}
            t={t}
            onNavigateDir={loadDirectory}
            onOpenMedia={handleOpenMedia}
            onEditMedia={(entry) => handleEditFile(entry.path, entry.name, entry.mediaType)}
          />
        )}

        <div className={activeTab === 'editor' ? 'pane-visible' : 'pane-hidden'}>
          <EditorPane
            tabs={editorTabs}
            activeTabId={activeEditorTabId}
            t={t}
            onSelectTab={setActiveEditorTabId}
            onCloseTab={handleCloseEditorTab}
            onAddTab={(kind) => openEditorTab(kind, null)}
            onUpdateTabFile={handleUpdateEditorTabFile}
            onOpenDroppedFile={(kind, path) => openEditorTab(kind, path)}
          />
        </div>
      </main>

      <QuickMediaDialog
        item={previewItem}
        t={t}
        onClose={() => setPreviewItem(null)}
        onOpenInEditor={(item) => handleEditFile(item.path, item.name, item.mediaType)}
      />

      <HelpDialog
        open={helpOpen}
        version={updateState?.currentVersion}
        locale={locale}
        t={t}
        onClose={() => setHelpOpen(false)}
      />

      <SettingsDialog
        open={settingsOpen}
        settings={settings}
        t={t}
        onSave={async (next) => {
          const updated = await window.snagmedia.updateSettings(next);
          setSettings(updated);
        }}
        onClose={() => setSettingsOpen(false)}
      />

      <dialog
        ref={updateDialogRef}
        className="update-dialog"
        aria-labelledby="update-dialog-title"
        onCancel={(e) => {
          if (updateState?.status === 'downloading' || updateState?.status === 'installing') {
            e.preventDefault();
            return;
          }
          setUpdateDismissed(true);
        }}
      >
        {updateState && (
          <div className="update-dialog-box">
            <header className="update-dialog-header">
              <h1 id="update-dialog-title" className="update-dialog-title">
                <ArrowDownToLine size={16} aria-hidden="true" />
                <span>{t.app.newUpdate(updateState.latestVersion ?? '')}</span>
              </h1>
              {updateState.status !== 'downloading' && updateState.status !== 'installing' && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setUpdateDismissed(true)}
                  aria-label={t.app.closeUpdateDialog}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </header>

            <div className="update-dialog-body">
              <p className="update-version-meta">
                {t.app.updateVersionMeta(updateState.currentVersion, updateState.latestVersion ?? '')}
              </p>

              <div className="update-notes-box">
                <h2>{t.app.updateNotesTitle}</h2>
                <pre className="update-notes-text">
                  {updateState.releaseNotes?.trim() || t.app.updateNotesFallback}
                </pre>
              </div>

              {(updateState.status === 'downloading' || updateState.status === 'installing') && (
                <div className="update-progress-wrap">
                  <div className="progress-track">
                    <div
                      className="progress-fill status-downloading"
                      style={{ width: `${updateState.progress ?? 0}%` }}
                    />
                  </div>
                  <p className="update-progress-label">
                    {updateState.status === 'installing'
                      ? t.app.updateInstalling
                      : t.app.updateDownloading(updateState.progress ?? 0)}
                  </p>
                </div>
              )}

              {updateState.status === 'error' && updateState.error && (
                <div className="error-banner">{updateState.error}</div>
              )}
            </div>

            <footer className="update-dialog-footer">
              {updateState.status !== 'downloading' && updateState.status !== 'installing' && (
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => setUpdateDismissed(true)}
                >
                  {t.app.later}
                </button>
              )}
              <button
                type="button"
                className="text-btn editor-save-btn"
                disabled={updateState.status === 'downloading' || updateState.status === 'installing'}
                onClick={() => window.snagmedia.installUpdate()}
                autoFocus
              >
                <ArrowDownToLine size={14} aria-hidden="true" />
                <span>
                  {updateState.status === 'downloading'
                    ? t.app.downloadingBtn(updateState.progress ?? 0)
                    : updateState.status === 'installing'
                      ? t.app.installingBtn
                      : t.app.installNow}
                </span>
              </button>
            </footer>
          </div>
        )}
      </dialog>

      <footer className="statusbar">
        <div className="status-item">
          <span>{t.app.itemsCount(entries.length)}</span>
          <button
            type="button"
            className="status-update-btn"
            disabled={
              updateState?.status === 'checking' ||
              updateState?.status === 'downloading' ||
              updateState?.status === 'installing'
            }
            onClick={() => window.snagmedia.checkForUpdates(false)}
          >
            <RefreshCw
              size={11}
              className={updateState?.status === 'checking' ? 'spin' : ''}
              aria-hidden="true"
            />
            <span>
              {updateState?.status === 'checking'
                ? t.app.updateChecking
                : updateState?.status === 'up-to-date'
                  ? t.app.updateUpToDate(updateState.currentVersion)
                  : updateState?.status === 'error'
                    ? t.app.updateError
                    : t.app.updateCheck(updateState?.currentVersion ?? '0.1.0')}
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
}
