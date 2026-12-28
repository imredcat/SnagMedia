import type { AppMessages } from '../i18n';
export default function AudioEditorPane({ filePath, t, onSelectFilePath, onRequestPickFile }: {
    filePath: string | null;
    t: AppMessages;
    onSelectFilePath: (path: string) => void;
    onRequestPickFile?: () => void;
}): import("react").JSX.Element;
