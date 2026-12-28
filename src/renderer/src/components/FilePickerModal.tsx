import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Film,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Music,
  Search,
  X
} from 'lucide-react';
import type { ExplorerFileEntry, QuickDirectory } from '../../../shared/types';
import type { AppMessages } from '../i18n';
import { toMediaUrl } from './ExplorerPane';

export type FilePickerMode = 'media' | 'image';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function FolderTreeNode({
  name,
  path,
  depth,
  selectedDir,
  expandedDirs,
  childrenMap,
  expandSubfolderLabel,
  onSelectDir,
  onToggleExpand
}: {
  name: string;
  path: string;
  depth: number;
  selectedDir: string;
  expandedDirs: Set<string>;
  childrenMap: Record<string, ExplorerFileEntry[]>;
  expandSubfolderLabel: string;
  onSelectDir: (path: string) => void;
  onToggleExpand: (path: string) => void;
}) {
  const isExpanded = expandedDirs.has(path);
  const isSelected = selectedDir === path;
  const subFolders = childrenMap[path] ?? [];

  return (
    <div className="fp-tree-node">
      <div
        className={`fp-tree-row ${isSelected ? 'is-selected' : ''}`}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        onClick={() => onSelectDir(path)}
      >
        <button
          type="button"
          className="fp-tree-chevron"
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand(path);
          }}
          aria-label={expandSubfolderLabel}
        >
          {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
        {isSelected || isExpanded ? (
          <FolderOpen size={14} className="fp-folder-icon" />
        ) : (
          <Folder size={14} className="fp-folder-icon" />
        )}
        <span className="fp-tree-label" title={path}>
          {name}
        </span>
      </div>
      {isExpanded && subFolders.length > 0 && (
        <div className="fp-tree-children">
          {subFolders.map((sub) => (
            <FolderTreeNode
              key={sub.path}
              name={sub.name}
              path={sub.path}
              depth={depth + 1}
              selectedDir={selectedDir}
              expandedDirs={expandedDirs}
              childrenMap={childrenMap}
              expandSubfolderLabel={expandSubfolderLabel}
              onSelectDir={onSelectDir}
              onToggleExpand={onToggleExpand}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function FilePickerModal({
  isOpen,
  mode,
  t,
  onSelect,
  onClose
}: {
  isOpen: boolean;
  mode: FilePickerMode;
  t: AppMessages;
  onSelect: (filePath: string) => void;
  onClose: () => void;
}) {
  const [quickDirs, setQuickDirs] = useState<QuickDirectory[]>([]);
  const [selectedDir, setSelectedDir] = useState<string>('');
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set());
  const [childrenMap, setChildrenMap] = useState<Record<string, ExplorerFileEntry[]>>({});
  const [files, setFiles] = useState<ExplorerFileEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFile, setSelectedFile] = useState<ExplorerFileEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const fileRowRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.name.toLowerCase().includes(q));
  }, [files, searchQuery]);

  const matchesMode = (entry: ExplorerFileEntry) => {
    if (entry.isDir) return false;
    if (mode === 'image') return entry.mediaType === 'image';
    return entry.mediaType === 'audio' || entry.mediaType === 'video';
  };

  const loadDirectoryEntries = async (dirPath: string, updateFileList: boolean) => {
    if (!dirPath) return;
    if (updateFileList) setLoading(true);
    try {
      const entries = await window.snagmedia.listDirectory(dirPath);
      const dirsOnly = entries.filter((e) => e.isDir);
      setChildrenMap((prev) => ({ ...prev, [dirPath]: dirsOnly }));
      if (updateFileList) {
        const filtered = entries.filter(matchesMode);
        setFiles(filtered);
        setSelectedFile((curr) =>
          curr && filtered.some((f) => f.path === curr.path) ? curr : filtered[0] ?? null
        );
      }
    } catch {
      if (updateFileList) {
        setFiles([]);
        setSelectedFile(null);
      }
    } finally {
      if (updateFileList) setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    let canceled = false;
    window.snagmedia.getQuickDirectories().then((dirs) => {
      if (canceled || dirs.length === 0) return;
      setQuickDirs(dirs);
      const initial = dirs[0].path;
      setSelectedDir(initial);
      setExpandedDirs(new Set([initial]));
      loadDirectoryEntries(initial, true);
    });
    return () => {
      canceled = true;
    };
  }, [isOpen, mode]);

  const handleSelectDir = (dirPath: string) => {
    setSelectedDir(dirPath);
    loadDirectoryEntries(dirPath, true);
  };

  const handleToggleExpand = (dirPath: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) {
        next.delete(dirPath);
      } else {
        next.add(dirPath);
        if (!childrenMap[dirPath]) {
          loadDirectoryEntries(dirPath, false);
        }
      }
      return next;
    });
  };

  useEffect(() => {
    setSelectedFile((curr) =>
      curr && filteredFiles.some((f) => f.path === curr.path) ? curr : filteredFiles[0] ?? null
    );
  }, [filteredFiles]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (filteredFiles.length === 0) return;
        e.preventDefault();
        const currIdx = selectedFile
          ? filteredFiles.findIndex((f) => f.path === selectedFile.path)
          : -1;
        const nextIdx =
          e.key === 'ArrowDown'
            ? currIdx < 0
              ? 0
              : Math.min(filteredFiles.length - 1, currIdx + 1)
            : currIdx < 0
              ? filteredFiles.length - 1
              : Math.max(0, currIdx - 1);
        const nextFile = filteredFiles[nextIdx];
        if (nextFile) {
          setSelectedFile(nextFile);
          requestAnimationFrame(() => {
            fileRowRefs.current[nextFile.path]?.scrollIntoView({ block: 'nearest' });
          });
        }
        return;
      }
      if (e.key === 'Enter' && selectedFile) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'BODY') {
          e.preventDefault();
          onSelect(selectedFile.path);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, filteredFiles, selectedFile, onSelect]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="fp-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fp-header">
          <div className="fp-title">
            {mode === 'image' ? <ImageIcon size={16} /> : <Music size={16} />}
            <span>{mode === 'image' ? t.filePicker.titleImage : t.filePicker.titleMedia}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t.filePicker.close}>
            <X size={15} />
          </button>
        </div>

        <div className="fp-body">
          {/* Left: Folder Tree (Folders only) */}
          <aside className="fp-pane fp-tree-pane">
            <div className="fp-pane-title">{t.filePicker.folders}</div>
            <div className="fp-tree-scroll">
              {quickDirs.map((q) => {
                const label =
                  q.label === '다운로드'
                    ? t.explorer.quickDirs.downloads
                    : q.label === '바탕화면'
                      ? t.explorer.quickDirs.desktop
                      : q.label === '문서'
                        ? t.explorer.quickDirs.documents
                        : q.label === '홈'
                          ? t.explorer.quickDirs.home
                          : q.label;
                return (
                  <FolderTreeNode
                    key={q.path}
                    name={label}
                    path={q.path}
                    depth={0}
                    selectedDir={selectedDir}
                    expandedDirs={expandedDirs}
                    childrenMap={childrenMap}
                    expandSubfolderLabel={t.filePicker.expandSubfolder}
                    onSelectDir={handleSelectDir}
                    onToggleExpand={handleToggleExpand}
                  />
                );
              })}
            </div>
          </aside>

          {/* Center: Filtered File List */}
          <div className="fp-pane fp-list-pane">
            <div className="fp-pane-title">
              {mode === 'image' ? t.filePicker.imageFiles : t.filePicker.mediaFiles} ({filteredFiles.length})
            </div>
            <div className="fp-search-bar">
              <Search size={13} className="fp-search-icon" aria-hidden="true" />
              <input
                type="text"
                className="fp-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.filePicker.searchPlaceholder}
                aria-label={t.filePicker.searchPlaceholder}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="fp-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label={t.filePicker.clearSearch}
                  title={t.filePicker.clearSearch}
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <div className="fp-list-scroll">
              {loading ? (
                <div className="fp-empty">{t.filePicker.loading}</div>
              ) : files.length === 0 ? (
                <div className="fp-empty">{t.filePicker.empty}</div>
              ) : filteredFiles.length === 0 ? (
                <div className="fp-empty">{t.filePicker.searchEmpty}</div>
              ) : (
                filteredFiles.map((file) => {
                  const isSelected = selectedFile?.path === file.path;
                  return (
                    <button
                      key={file.path}
                      ref={(el) => {
                        fileRowRefs.current[file.path] = el;
                      }}
                      type="button"
                      className={`fp-file-row ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => setSelectedFile(file)}
                      onDoubleClick={() => onSelect(file.path)}
                    >
                      {file.mediaType === 'image' ? (
                        <ImageIcon size={14} />
                      ) : file.mediaType === 'video' ? (
                        <Film size={14} />
                      ) : (
                        <Music size={14} />
                      )}
                      <span className="fp-file-name" title={file.name}>
                        {file.name}
                      </span>
                      <span className="fp-file-size">{formatBytes(file.size)}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Live Preview */}
          <aside className="fp-pane fp-preview-pane">
            <div className="fp-pane-title">{t.filePicker.preview}</div>
            {!selectedFile ? (
              <div className="fp-empty">{t.filePicker.previewEmpty}</div>
            ) : (
              <div className="fp-preview-content">
                {selectedFile.mediaType === 'image' && (
                  <img
                    className="fp-preview-img"
                    src={toMediaUrl(selectedFile.path)}
                    alt={selectedFile.name}
                  />
                )}
                {selectedFile.mediaType === 'video' && (
                  <video
                    key={selectedFile.path}
                    className="fp-preview-video"
                    src={toMediaUrl(selectedFile.path)}
                    controls
                    muted
                    playsInline
                  />
                )}
                {selectedFile.mediaType === 'audio' && (
                  <div className="fp-preview-audio-box">
                    <Music size={34} opacity={0.7} />
                    <audio
                      key={selectedFile.path}
                      className="fp-preview-audio"
                      src={toMediaUrl(selectedFile.path)}
                      controls
                    />
                  </div>
                )}
                <div className="fp-preview-meta">
                  <div className="fp-preview-name">{selectedFile.name}</div>
                  <div className="fp-preview-sub">
                    {formatBytes(selectedFile.size)} · {selectedFile.mediaType.toUpperCase()}
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>

        <div className="fp-footer">
          <span className="fp-footer-path" title={selectedFile?.path ?? selectedDir}>
            {selectedFile ? selectedFile.path : selectedDir}
          </span>
          <div className="fp-footer-actions">
            <button type="button" className="text-btn" onClick={onClose}>
              {t.filePicker.cancel}
            </button>
            <button
              type="button"
              className="text-btn editor-save-btn"
              disabled={!selectedFile}
              onClick={() => selectedFile && onSelect(selectedFile.path)}
            >
              {t.filePicker.open}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
