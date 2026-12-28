import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Music, Plus, X } from 'lucide-react';
import AudioEditorPane from './AudioEditorPane';
import FilePickerModal, { type FilePickerMode } from './FilePickerModal';
import ImageEditorPane from './ImageEditorPane';
import type { AppMessages } from '../i18n';

export type EditorTabKind = 'audio' | 'image';

export interface EditorTabItem {
  id: string;
  kind: EditorTabKind;
  filePath: string | null;
  title: string;
}

const IMAGE_DROP_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg']);
const MEDIA_DROP_EXTS = new Set([
  'mp3', 'm4a', 'wav', 'aac', 'ogg', 'flac', 'opus',
  'mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v'
]);

function classifyDroppedKind(path: string): EditorTabKind | null {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  if (IMAGE_DROP_EXTS.has(ext)) return 'image';
  if (MEDIA_DROP_EXTS.has(ext)) return 'audio';
  return null;
}

export default function EditorPane({
  tabs,
  activeTabId,
  t,
  onSelectTab,
  onCloseTab,
  onAddTab,
  onUpdateTabFile,
  onOpenDroppedFile
}: {
  tabs: EditorTabItem[];
  activeTabId: string | null;
  t: AppMessages;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onAddTab: (kind: EditorTabKind) => void;
  onUpdateTabFile: (tabId: string, filePath: string | null) => void;
  onOpenDroppedFile?: (kind: EditorTabKind, filePath: string) => void;
}) {
  const [pickerTarget, setPickerTarget] = useState<{ tabId: string; mode: FilePickerMode } | null>(
    null
  );
  const [isDragOver, setIsDragOver] = useState(false);
  const prevTabIdsRef = useRef<Set<string>>(new Set(tabs.map((tab) => tab.id)));

  useEffect(() => {
    const prevIds = prevTabIdsRef.current;
    const newlyAddedEmpty = tabs.find((tab) => !prevIds.has(tab.id) && !tab.filePath);
    prevTabIdsRef.current = new Set(tabs.map((tab) => tab.id));
    if (newlyAddedEmpty) {
      setPickerTarget({
        tabId: newlyAddedEmpty.id,
        mode: newlyAddedEmpty.kind === 'image' ? 'image' : 'media'
      });
    }
  }, [tabs]);

  const handleDropFiles = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    let droppedPath = e.dataTransfer.getData('text/snagmedia-path');
    if (!droppedPath && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const f = e.dataTransfer.files[0];
      try {
        droppedPath = window.snagmedia.getPathForFile(f);
      } catch {
        droppedPath = (f as File & { path?: string }).path ?? '';
      }
    }
    if (!droppedPath) return;

    const kind = classifyDroppedKind(droppedPath);
    if (!kind) return;

    setPickerTarget(null);
    const activeTab = tabs.find((tab) => tab.id === activeTabId);
    if (activeTab && !activeTab.filePath && activeTab.kind === kind) {
      onUpdateTabFile(activeTab.id, droppedPath);
    } else if (onOpenDroppedFile) {
      onOpenDroppedFile(kind, droppedPath);
    } else if (activeTab) {
      onUpdateTabFile(activeTab.id, droppedPath);
    }
  };

  return (
    <section
      className={`editor-container ${isDragOver ? 'is-drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragOver(false);
        }
      }}
      onDrop={handleDropFiles}
    >
      <div className="browser-tabbar editor-tabbar">
        <div className="browser-tabs" role="tablist" aria-label={t.editor.tabsAria}>
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                className={`browser-tab-item ${isActive ? 'is-active' : ''}`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className="browser-tab"
                  onClick={() => onSelectTab(tab.id)}
                  title={tab.filePath ?? tab.title}
                >
                  <span className="browser-tab-indicator" aria-hidden="true" />
                  {tab.kind === 'image' ? (
                    <ImageIcon size={13} aria-hidden="true" />
                  ) : (
                    <Music size={13} aria-hidden="true" />
                  )}
                  <span className="browser-tab-title">{tab.title}</span>
                </button>
                <button
                  type="button"
                  className="browser-tab-close"
                  onClick={() => onCloseTab(tab.id)}
                  aria-label={t.editor.closeTabAria(tab.title)}
                  title={t.editor.closeTabTitle}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="editor-tabbar-actions">
          <button
            type="button"
            className="text-btn"
            onClick={() => onAddTab('audio')}
          >
            <Plus size={13} aria-hidden="true" />
            <span>{t.editor.audioTab}</span>
          </button>
          <button
            type="button"
            className="text-btn"
            onClick={() => onAddTab('image')}
          >
            <Plus size={13} aria-hidden="true" />
            <span>{t.editor.imageTab}</span>
          </button>
        </div>
      </div>

      <div className="editor-subtab-body">
        {tabs.length === 0 ? (
          <div className="empty-state editor-empty-state">
            <p>{t.editor.noTabs}</p>
            <div className="editor-empty-actions">
              <button type="button" className="text-btn" onClick={() => onAddTab('audio')}>
                <Music size={14} aria-hidden="true" />
                <span>{t.editor.openNewAudio}</span>
              </button>
              <button type="button" className="text-btn" onClick={() => onAddTab('image')}>
                <ImageIcon size={14} aria-hidden="true" />
                <span>{t.editor.openNewImage}</span>
              </button>
            </div>
          </div>
        ) : (
          tabs.map((tab) => (
            <div
              key={tab.id}
              className={tab.id === activeTabId ? 'pane-visible' : 'pane-hidden'}
            >
              {tab.kind === 'audio' ? (
                <AudioEditorPane
                  filePath={tab.filePath}
                  t={t}
                  onSelectFilePath={(nextPath) => onUpdateTabFile(tab.id, nextPath)}
                  onRequestPickFile={() => setPickerTarget({ tabId: tab.id, mode: 'media' })}
                />
              ) : (
                <ImageEditorPane
                  filePath={tab.filePath}
                  t={t}
                  onSelectFilePath={(nextPath) => onUpdateTabFile(tab.id, nextPath)}
                  onRequestPickFile={() => setPickerTarget({ tabId: tab.id, mode: 'image' })}
                />
              )}
            </div>
          ))
        )}
      </div>

      <FilePickerModal
        isOpen={Boolean(pickerTarget)}
        mode={pickerTarget?.mode ?? 'media'}
        t={t}
        onClose={() => setPickerTarget(null)}
        onSelect={(selectedPath) => {
          if (pickerTarget) {
            onUpdateTabFile(pickerTarget.tabId, selectedPath);
          }
          setPickerTarget(null);
        }}
      />
    </section>
  );
}
