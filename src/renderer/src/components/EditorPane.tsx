import { Image as ImageIcon, Music, Plus, X } from 'lucide-react';
import AudioEditorPane from './AudioEditorPane';
import ImageEditorPane from './ImageEditorPane';
import type { AppMessages } from '../i18n';

export type EditorTabKind = 'audio' | 'image';

export interface EditorTabItem {
  id: string;
  kind: EditorTabKind;
  filePath: string | null;
  title: string;
}

export default function EditorPane({
  tabs,
  activeTabId,
  t,
  onSelectTab,
  onCloseTab,
  onAddTab,
  onUpdateTabFile
}: {
  tabs: EditorTabItem[];
  activeTabId: string | null;
  t: AppMessages;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onAddTab: (kind: EditorTabKind) => void;
  onUpdateTabFile: (tabId: string, filePath: string | null) => void;
}) {
  return (
    <section className="editor-container">
      <div className="browser-tabbar editor-tabbar">
        <div className="browser-tabs" role="tablist" aria-label="편집기 탭">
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
                  aria-label={`${tab.title} 탭 닫기`}
                  title="탭 닫기"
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
                  onSelectFilePath={(nextPath) => onUpdateTabFile(tab.id, nextPath)}
                />
              ) : (
                <ImageEditorPane
                  filePath={tab.filePath}
                  t={t}
                  onSelectFilePath={(nextPath) => onUpdateTabFile(tab.id, nextPath)}
                />
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
