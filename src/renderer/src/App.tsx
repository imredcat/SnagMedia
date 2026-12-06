import { useEffect, useState } from 'react';
import { Globe, FolderOpen, PlaySquare, Download, Cpu } from 'lucide-react';
import type { DownloadTask, ExplorerFileEntry, NativeRuntimeInfo } from '@shared/types';
import BrowserPane from './components/BrowserPane';
import DownloadsPane from './components/DownloadsPane';
import ExplorerPane from './components/ExplorerPane';
import MediaViewerPane from './components/MediaViewerPane';

type ActiveTab = 'browser' | 'downloads' | 'explorer' | 'viewer';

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
  const [nativeInfo, setNativeInfo] = useState<NativeRuntimeInfo | null>(null);
  const [currentDir, setCurrentDir] = useState<string>('');
  const [entries, setEntries] = useState<ExplorerFileEntry[]>([]);
  const [downloads, setDownloads] = useState<DownloadTask[]>([]);
  const [viewerItem, setViewerItem] = useState<ExplorerFileEntry | null>(null);
  const [viewerPlaylist, setViewerPlaylist] = useState<ExplorerFileEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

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
    window.snagmedia.getNativeInfo().then(setNativeInfo).catch((e) => setError(String(e)));
    window.snagmedia
      .getDefaultDownloadsDir()
      .then((dir) => loadDirectory(dir))
      .catch((e) => setError(String(e)));
    window.snagmedia.listDownloads().then(setDownloads).catch(() => {});

    const unsubDownload = window.snagmedia.onDownloadUpdated((updated) => {
      setDownloads((prev) => {
        const idx = prev.findIndex((t) => t.id === updated.id);
        if (idx === -1) return [updated, ...prev];
        const next = [...prev];
        next[idx] = updated;
        return next;
      });
    });

    const handleRemoveFromPlaylist = (path: string) => {
    setViewerPlaylist((prev) => {
      const idx = prev.findIndex((item) => item.path === path);
      const next = prev.filter((item) => item.path !== path);
      if (viewerItem?.path === path) {
        const replacement = next[idx] ?? next[idx - 1] ?? null;
        setViewerItem(replacement);
      }
      return next;
    });
  };

  const handleAudioExtracted = (mp3Path: string) => {
    const name = mp3Path.split(/[\\/]/).pop() || 'extracted.mp3';
    const mp3Entry: ExplorerFileEntry = {
      name,
      path: mp3Path,
      isDir: false,
      size: 0,
      modifiedMs: Date.now(),
      mediaType: 'audio'
    };
    setViewerPlaylist((prev) =>
      prev.some((p) => p.path === mp3Path) ? prev : [...prev, mp3Entry]
    );
    setViewerItem(mp3Entry);
  };

  return () => unsubDownload();
  }, []);

  const activeDownloadCount = downloads.filter((d) => d.status === 'downloading').length;

  const handleOpenMedia = (entry: ExplorerFileEntry, siblings: ExplorerFileEntry[]) => {
    setViewerItem(entry);
    setViewerPlaylist(siblings);
    setActiveTab('viewer');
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
    const completedMediaPlaylist: ExplorerFileEntry[] = downloads
      .filter((d) => d.status === 'completed' && d.filePath)
      .map((d) => ({
        name: d.filename,
        path: d.filePath,
        isDir: false,
        size: d.totalBytes || d.downloadedBytes,
        modifiedMs: d.createdAt,
        mediaType: inferMediaType(d.filename, d.mediaType)
      }))
      .filter((item) => item.mediaType !== 'other');

    setViewerItem(entry);
    setViewerPlaylist(completedMediaPlaylist.length > 0 ? completedMediaPlaylist : [entry]);
    setActiveTab('viewer');
  };

  const handleRemoveFromPlaylist = (path: string) => {
    setViewerPlaylist((prev) => {
      const idx = prev.findIndex((item) => item.path === path);
      const next = prev.filter((item) => item.path !== path);
      if (viewerItem?.path === path) {
        const replacement = next[idx] ?? next[idx - 1] ?? null;
        setViewerItem(replacement);
      }
      return next;
    });
  };

  const handleAudioExtracted = (mp3Path: string) => {
    const name = mp3Path.split(/[\\/]/).pop() || 'extracted.mp3';
    const mp3Entry: ExplorerFileEntry = {
      name,
      path: mp3Path,
      isDir: false,
      size: 0,
      modifiedMs: Date.now(),
      mediaType: 'audio'
    };
    setViewerPlaylist((prev) =>
      prev.some((p) => p.path === mp3Path) ? prev : [...prev, mp3Entry]
    );
    setViewerItem(mp3Entry);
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
            <span>웹 브라우저</span>
          </button>
          <button
            className={activeTab === 'downloads' ? 'active' : ''}
            onClick={() => setActiveTab('downloads')}
          >
            <Download size={15} />
            <span>다운로드{activeDownloadCount > 0 ? ` (${activeDownloadCount})` : ''}</span>
          </button>
          <button
            className={activeTab === 'explorer' ? 'active' : ''}
            onClick={() => {
              setActiveTab('explorer');
              if (currentDir) loadDirectory(currentDir);
            }}
          >
            <FolderOpen size={15} />
            <span>파일 탐색기</span>
          </button>
          <button
            className={activeTab === 'viewer' ? 'active' : ''}
            onClick={() => setActiveTab('viewer')}
          >
            <PlaySquare size={15} />
            <span>플레이어 · 뷰어</span>
          </button>
        </nav>

        <div className="titlebar-right" />
      </header>

      <main className="workspace">
        <div className={activeTab === 'browser' ? 'pane-visible' : 'pane-hidden'}>
          <BrowserPane
            isActive={activeTab === 'browser'}
            downloads={downloads}
            onPlayDownloaded={handlePlayDownloaded}
          />
        </div>

        {activeTab === 'downloads' && (
          <DownloadsPane tasks={downloads} onPlayDownloaded={handlePlayDownloaded} />
        )}

        {activeTab === 'explorer' && (
          <ExplorerPane
            currentDir={currentDir}
            entries={entries}
            error={error}
            onNavigateDir={loadDirectory}
            onOpenMedia={handleOpenMedia}
          />
        )}

        {activeTab === 'viewer' && (
          <MediaViewerPane
            currentItem={viewerItem}
            playlist={viewerPlaylist}
            onSelectItem={setViewerItem}
            onRemoveFromPlaylist={handleRemoveFromPlaylist}
            onAudioExtracted={handleAudioExtracted}
          />
        )}
      </main>

      <footer className="statusbar">
        <div className="status-item">
          <Cpu size={13} />
          <span>
            Rust Core:{' '}
            {nativeInfo ? `v${nativeInfo.version} (${nativeInfo.os}/${nativeInfo.arch})` : '연결 중...'}
          </span>
        </div>
        <div className="status-item">
          <span>항목 {entries.length}개</span>
        </div>
      </footer>
    </div>
  );
}
