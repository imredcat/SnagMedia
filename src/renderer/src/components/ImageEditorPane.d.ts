export default function ImageEditorPane({ filePath, onSelectFilePath }: {
    filePath: string | null;
    onSelectFilePath: (path: string | null) => void;
}): import("react").JSX.Element;
