export default function AudioEditorPane({ filePath, onSelectFilePath, onRequestPickFile }: {
    filePath: string | null;
    onSelectFilePath: (path: string) => void;
    onRequestPickFile?: () => void;
}): import("react").JSX.Element;
