import type { AppMessages } from '../i18n';
export default function ImageEditorPane({ filePath, t, onSelectFilePath, onRequestPickFile }: {
    filePath: string | null;
    t: AppMessages;
    onSelectFilePath: (path: string | null) => void;
    onRequestPickFile?: () => void;
}): import("react").JSX.Element;
