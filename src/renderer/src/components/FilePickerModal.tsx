import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Film,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Music,
  X
} from 'lucide-react';
import type { ExplorerFileEntry, QuickDirectory } from '../../../shared/types';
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
  onSelectDir,
  onToggleExpand
}: {
  name: string;
  path: string;
  depth: number;
  selectedDir: string;
  expandedDirs: Set<string>;
  childrenMap: Record<string, ExplorerFileEntry[]>;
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
          aria-label="하위 폴더 펼치기"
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
  onSelect,
  onClose
}: {
  isOpen: boolean;
  mode: FilePickerMode;
  onSelect: (filePath: string) => void;
  onClose: () => void;
}) {
  const [quickDirs, setQuickDirs] = useState<QuickDirectory[]>([]);
  const [selectedDir, setSelectedDir] = useState<string>('');
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set());
  const [childrenMap, setChildrenMap] = useState<Record<string, ExplorerFileEntry[]>>({});
  const [files, setFiles] = useState<ExplorerFileEntry[]>([]);
  const [selectedFile, setSelectedFile] = useState<ExplorerFileEntry | null>(null);
  const [loading, setLoading] = useState(false);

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
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="fp-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fp-header">
          <div className="fp-title">
            {mode === 'image' ? <ImageIcon size={16} /> : <Music size={16} />}
            <span>{mode === 'image' ? '이미지 파일 선택' : '오디오 · 비디오 파일 선택'}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기">
            <X size={15} />
          </button>
        </div>

        <div className="fp-body">
          {/* Left: Folder Tree (Folders only) */}
          <aside className="fp-pane fp-tree-pane">
            <div className="fp-pane-title">폴더</div>
            <div className="fp-tree-scroll">
              {quickDirs.map((q) => (
                <FolderTreeNode
                  key={q.path}
                  name={q.label}
                  path={q.path}
                  depth={0}
                  selectedDir={selectedDir}
                  expandedDirs={expandedDirs}
                  childrenMap={childrenMap}
                  onSelectDir={handleSelectDir}
                  onToggleExpand={handleToggleExpand}
                />
              ))}
            </div>
          </aside>

          {/* Center: Filtered File List */}
          <div className="fp-pane fp-list-pane">
            <div className="fp-pane-title">
              {mode === 'image' ? '이미지 파일' : '오디오 / 비디오 파일'} ({files.length})
            </div>
            <div className="fp-list-scroll">
              {loading ? (
                <div className="fp-empty">불러오는 중...</div>
              ) : files.length === 0 ? (
                <div className="fp-empty">해당 폴더에 표시할 파일이 없습니다.</div>
              ) : (
                files.map((file) => {
                  const isSelected = selectedFile?.path === file.path;
                  return (
                    <button
                      key={file.path}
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
            <div className="fp-pane-title">미리보기</div>
            {!selectedFile ? (
              <div className="fp-empty">파일을 선택하면 미리보기가 표시됩니다.</div>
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
              취소
            </button>
            <button
              type="button"
              className="text-btn editor-save-btn"
              disabled={!selectedFile}
              onClick={() => selectedFile && onSelect(selectedFile.path)}
            >
              열기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
