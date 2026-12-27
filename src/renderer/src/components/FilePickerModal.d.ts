export type FilePickerMode = 'media' | 'image';
export default function FilePickerModal({ isOpen, mode, onSelect, onClose }: {
    isOpen: boolean;
    mode: FilePickerMode;
    onSelect: (filePath: string) => void;
    onClose: () => void;
}): import("react").JSX.Element | null;
