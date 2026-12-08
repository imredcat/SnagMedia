import type { AppMessages } from '../i18n';
export default function ImageEditorPane({ filePath, t, onSelectFilePath }: {
    filePath: string | null;
    t: AppMessages;
    onSelectFilePath: (path: string | null) => void;
}): import("react").JSX.Element;
