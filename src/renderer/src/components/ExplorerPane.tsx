import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderSearch,
  Grid,
  List,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Trash2,
  Film,
  Music,
  Image as ImageIcon,
  File as FileIcon,
  SlidersHorizontal
} from 'lucide-react';
import type { ExplorerFileEntry, QuickDirectory } from '@shared/types';
import type { AppMessages } from '../i18n';

type ExplorerFilter = 'all' | 'video' | 'audio' | 'image' | 'folder';
type ViewMode = 'list' | 'grid';

export function toMediaUrl(filePath: string): string {
  return `snag-media://local?path=${encodeURIComponent(filePath)}`;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '-';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function EntryIcon({ type }: { type: string }) {
  if (type === 'folder') return <FolderOpen size={16} color="#facc15" />;
  if (type === 'video') return <Film size={16} color="#7ab0ff" />;
  if (type === 'audio') return <Music size={16} color="#c084fc" />;
  if (type === 'image') return <ImageIcon size={16} color="#4ade80" />;
  return <FileIcon size={16} color="#8b93a7" />;
}

export default function ExplorerPane(props: {
  currentDir: string;
  entries: ExplorerFileEntry[];
  error: string | null;
  t: AppMessages;
  onNavigateDir: (dir: string) => Promise<void>;
  onOpenMedia: (entry: ExplorerFileEntry, siblings: ExplorerFileEntry[]) => void;
  onEditMedia?: (entry: ExplorerFileEntry) => void;
}) {
  const { currentDir, entries, error, t, onNavigateDir, onOpenMedia, onEditMedia } = props;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ExplorerFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [quickDirs, setQuickDirs] = useState<QuickDirectory[]>([]);
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [treeChildren, setTreeChildren] = useState<Record<string, ExplorerFileEntry[]>>({});
  const [treeWidth, setTreeWidth] = useState(240);
  const [extractingPath, setExtractingPath] = useState<string | null>(null);
  const resizingRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const handleExtractAudio = async (entry: ExplorerFileEntry) => {
    try {
      setExtractingPath(entry.path);
      await window.snagmedia.extractAudioFromVideo(entry.path);
      if (currentDir) await onNavigateDir(currentDir);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setExtractingPath(null);
    }
  };

  useEffect(() => {
    window.snagmedia
      .getQuickDirectories()
      .then((dirs) => {
        setQuickDirs(dirs);
        const home = dirs.find((d) => d.label === '홈') ?? dirs[0];
        if (home) {
          setExpandedDirs((prev) => ({ ...prev, [home.path]: true }));
          window.snagmedia
            .listDirectory(home.path)
            .then((items) => {
              setTreeChildren((prev) => ({
                ...prev,
                [home.path]: items.filter((item) => item.isDir)
              }));
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  const toggleTreeExpand = async (dirPath: string) => {
    const nextExpanded = !expandedDirs[dirPath];
    setExpandedDirs((prev) => ({ ...prev, [dirPath]: nextExpanded }));
    if (nextExpanded && !treeChildren[dirPath]) {
      try {
        const items = await window.snagmedia.listDirectory(dirPath);
        setTreeChildren((prev) => ({
          ...prev,
          [dirPath]: items.filter((item) => item.isDir)
        }));
      } catch {
        // Ignore unreadable directories
      }
    }
  };

  const renderTreeNode = (dirPath: string, label: string, depth: number) => {
    const isExpanded = Boolean(expandedDirs[dirPath]);
    const children = treeChildren[dirPath] ?? [];
    const isCurrent = currentDir === dirPath;

    return (
      <div key={dirPath}>
        <div
          className={`tree-row ${isCurrent ? 'active' : ''}`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
        >
          <button
            className="tree-toggle"
            onClick={(e) => {
              e.stopPropagation();
              toggleTreeExpand(dirPath);
            }}
            title={isExpanded ? t.explorer.collapse : t.explorer.expand}
          >
            {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
          <button className="tree-label" onClick={() => onNavigateDir(dirPath)} title={dirPath}>
            {isExpanded || isCurrent ? (
              <FolderOpen size={14} color="#facc15" />
            ) : (
              <Folder size={14} color="#8b93a7" />
            )}
            <span>{label}</span>
          </button>
        </div>

        {isExpanded &&
          children.map((child) => renderTreeNode(child.path, child.name, depth + 1))}
      </div>
    );
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter !== 'all' && e.mediaType !== filter) return false;
      if (q && !e.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, filter, search]);

  const playableSiblings = useMemo(
    () =>
      filtered.filter(
        (e) => e.mediaType === 'video' || e.mediaType === 'audio' || e.mediaType === 'image'
      ),
    [filtered]
  );

  const handleOpenEntry = (entry: ExplorerFileEntry) => {
    if (entry.isDir) {
      onNavigateDir(entry.path);
      return;
    }
    if (entry.mediaType === 'video' || entry.mediaType === 'audio' || entry.mediaType === 'image') {
      onOpenMedia(entry, playableSiblings);
    } else {
      window.snagmedia.showItemInFolder(entry.path);
    }
  };

  const handleSelectFolder = async () => {
    const picked = await window.snagmedia.selectDirectory();
    if (picked) await onNavigateDir(picked);
  };

  const handleGoUp = async () => {
    if (!currentDir) return;
    const parent = await window.snagmedia.getParentDir(currentDir);
    if (parent && parent !== currentDir) {
      await onNavigateDir(parent);
    }
  };

  const commitRename = async (oldPath: string) => {
    const trimmed = renameValue.trim();
    setRenamingPath(null);
    if (!trimmed) return;
    await window.snagmedia.renameFile(oldPath, trimmed);
    if (currentDir) await onNavigateDir(currentDir);
  };

  const handleTrash = async (entry: ExplorerFileEntry) => {
    await window.snagmedia.trashFile(entry.path);
    if (currentDir) await onNavigateDir(currentDir);
  };

  const getQuickDirLabel = (label: string) => {
    if (label === '다운로드') return t.explorer.quickDirs.downloads;
    if (label === '바탕화면') return t.explorer.quickDirs.desktop;
    if (label === '문서') return t.explorer.quickDirs.documents;
    if (label === '홈') return t.explorer.quickDirs.home;
    return label;
  };

  const homeDir = quickDirs.find((d) => d.label === '홈') ?? quickDirs[0];

  return (
    <section className="explorer-layout">
      <aside className="explorer-tree-panel" style={{ width: `${treeWidth}px` }}>
        <div className="tree-section-title">{t.explorer.quickMove}</div>
        <div className="quick-dir-list">
          {quickDirs.map((dir) => (
            <button
              key={dir.path}
              className={`quick-dir-item ${currentDir === dir.path ? 'active' : ''}`}
              onClick={() => onNavigateDir(dir.path)}
              title={dir.path}
            >
              <FolderOpen size={14} color="#facc15" />
              <span>{getQuickDirLabel(dir.label)}</span>
            </button>
          ))}
        </div>

        <div className="tree-section-title">{t.explorer.folderTree}</div>
        <div className="tree-scroll">
          {homeDir && renderTreeNode(homeDir.path, getQuickDirLabel(homeDir.label), 0)}
        </div>
      </aside>

      <div
        className="tree-resizer"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          resizingRef.current = { startX: e.clientX, startWidth: treeWidth };
          document.body.style.cursor = 'col-resize';
        }}
        onPointerMove={(e) => {
          if (!resizingRef.current) return;
          const delta = e.clientX - resizingRef.current.startX;
          setTreeWidth(Math.min(480, Math.max(160, resizingRef.current.startWidth + delta)));
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          resizingRef.current = null;
          document.body.style.cursor = '';
        }}
        title={t.explorer.resizeDivider}
      />

      <div className="explorer-pane">
      <div className="explorer-toolbar">
        <button className="icon-btn" onClick={handleGoUp} title={t.explorer.up}>
          <ArrowUp size={14} />
        </button>
        <button className="icon-btn" onClick={handleSelectFolder} title={t.explorer.chooseFolder}>
          <FolderSearch size={14} />
        </button>
        <span className="path-pill" title={currentDir}>
          {currentDir || t.explorer.loadingPath}
        </span>
        <div className="search-box">
          <Search size={13} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.explorer.searchPlaceholder}
          />
        </div>
        <button
          className="icon-btn"
          onClick={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}
          title={viewMode === 'list' ? t.explorer.gridView : t.explorer.listView}
        >
          {viewMode === 'list' ? <Grid size={14} /> : <List size={14} />}
        </button>
        <button
          className="icon-btn"
          onClick={() => currentDir && onNavigateDir(currentDir)}
          title={t.explorer.refresh}
        >
          <RefreshCw size={14} />
        </button>
      </div>

      <div className="explorer-filters">
        {(
          [
            ['all', t.explorer.filters.all],
            ['video', t.explorer.filters.video],
            ['audio', t.explorer.filters.audio],
            ['image', t.explorer.filters.image],
            ['folder', t.explorer.filters.folder]
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            className={filter === key ? 'active' : ''}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <div className="error-banner">{error}</div>}

      {viewMode === 'list' ? (
        <div className="file-list">
          {filtered.map((entry) => (
            <div
              key={entry.path}
              className="file-row"
              draggable={!entry.isDir}
              onDragStart={(e) => {
                if (!entry.isDir) {
                  e.dataTransfer.setData('text/snagmedia-path', entry.path);
                  e.dataTransfer.effectAllowed = 'copy';
                }
              }}
              onDoubleClick={() => handleOpenEntry(entry)}
            >
              <EntryIcon type={entry.mediaType} />
              <span className={`badge badge-${entry.mediaType}`}>{entry.mediaType}</span>

              {renamingPath === entry.path ? (
                <input
                  className="rename-input"
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={() => commitRename(entry.path)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename(entry.path);
                    if (e.key === 'Escape') setRenamingPath(null);
                  }}
                />
              ) : (
                <span className="file-name">{entry.name}</span>
              )}

              <span className="file-size">{formatBytes(entry.size)}</span>

              <div className="file-row-actions">
                {(entry.mediaType === 'video' ||
                  entry.mediaType === 'audio' ||
                  entry.mediaType === 'image') && (
                  <button
                    className="icon-btn-sm"
                    onClick={() => handleOpenEntry(entry)}
                    title={t.explorer.openPlay}
                  >
                    <Play size={12} />
                  </button>
                )}
                {(entry.mediaType === 'audio' ||
                  entry.mediaType === 'video' ||
                  entry.mediaType === 'image') &&
                  onEditMedia && (
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => onEditMedia(entry)}
                      title={t.explorer.edit}
                    >
                      <SlidersHorizontal size={12} aria-hidden="true" />
                      <span>{t.explorer.edit}</span>
                    </button>
                  )}
                {entry.mediaType === 'video' && (
                  <button
                    className="icon-btn-sm"
                    disabled={extractingPath === entry.path}
                    onClick={() => handleExtractAudio(entry)}
                    title={t.explorer.extractMp3}
                  >
                    <Music size={12} className={extractingPath === entry.path ? 'spin' : ''} />
                  </button>
                )}
                <button
                  className="icon-btn-sm"
                  onClick={() => {
                    setRenamingPath(entry.path);
                    setRenameValue(entry.name);
                  }}
                  title={t.explorer.rename}
                >
                  <Pencil size={12} />
                </button>
                <button
                  className="icon-btn-sm"
                  onClick={() => handleTrash(entry)}
                  title={t.explorer.trash}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && !error && (
            <div className="empty-state">{t.explorer.empty}</div>
          )}
        </div>
      ) : (
        <div className="file-grid">
          {filtered.map((entry) => (
            <div
              key={entry.path}
              className="grid-card"
              draggable={!entry.isDir}
              onDragStart={(e) => {
                if (!entry.isDir) {
                  e.dataTransfer.setData('text/snagmedia-path', entry.path);
                  e.dataTransfer.effectAllowed = 'copy';
                }
              }}
              onDoubleClick={() => handleOpenEntry(entry)}
            >
              <div className="grid-thumb">
                {entry.mediaType === 'image' ? (
                  <img src={toMediaUrl(entry.path)} alt={entry.name} loading="lazy" />
                ) : (
                  <EntryIcon type={entry.mediaType} />
                )}
              </div>
              <div className="grid-title" title={entry.name}>
                {entry.name}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </section>
  );
}
