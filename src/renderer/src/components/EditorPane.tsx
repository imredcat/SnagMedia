import { Image as ImageIcon, Music } from 'lucide-react';
import AudioEditorPane from './AudioEditorPane';
import ImageEditorPane from './ImageEditorPane';

export type EditorSubTab = 'audio' | 'image';

export default function EditorPane({
  subTab,
  onChangeSubTab,
  audioFilePath,
  onSelectAudioFilePath,
  imageFilePath,
  onSelectImageFilePath
}: {
  subTab: EditorSubTab;
  onChangeSubTab: (tab: EditorSubTab) => void;
  audioFilePath: string | null;
  onSelectAudioFilePath: (path: string | null) => void;
  imageFilePath: string | null;
  onSelectImageFilePath: (path: string | null) => void;
}) {
  return (
    <section className="editor-container">
      <div className="editor-subtabs" role="tablist" aria-label="편집기 유형">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'audio'}
          className={`editor-subtab-btn ${subTab === 'audio' ? 'active' : ''}`}
          onClick={() => onChangeSubTab('audio')}
        >
          <Music size={14} aria-hidden="true" />
          <span>오디오 / 비디오 편집</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'image'}
          className={`editor-subtab-btn ${subTab === 'image' ? 'active' : ''}`}
          onClick={() => onChangeSubTab('image')}
        >
          <ImageIcon size={14} aria-hidden="true" />
          <span>이미지 편집</span>
        </button>
      </div>

      <div className="editor-subtab-body">
        {subTab === 'audio' ? (
          <AudioEditorPane
            filePath={audioFilePath}
            onSelectFilePath={onSelectAudioFilePath}
          />
        ) : (
          <ImageEditorPane
            filePath={imageFilePath}
            onSelectFilePath={onSelectImageFilePath}
          />
        )}
      </div>
    </section>
  );
}
