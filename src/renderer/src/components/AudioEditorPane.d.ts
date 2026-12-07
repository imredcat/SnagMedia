export default function AudioEditorPane({ filePath, onSelectFilePath }: {
    filePath: string | null;
    onSelectFilePath: (path: string) => void;
}): import("react").JSX.Element;
