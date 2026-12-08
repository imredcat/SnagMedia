export type EditorSubTab = 'audio' | 'image';
export default function EditorPane({ subTab, onChangeSubTab, audioFilePath, onSelectAudioFilePath, imageFilePath, onSelectImageFilePath }: {
    subTab: EditorSubTab;
    onChangeSubTab: (tab: EditorSubTab) => void;
    audioFilePath: string | null;
    onSelectAudioFilePath: (path: string | null) => void;
    imageFilePath: string | null;
    onSelectImageFilePath: (path: string | null) => void;
}): import("react").JSX.Element;
