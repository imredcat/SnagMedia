import type { AppMessages } from '../i18n';
export type FilePickerMode = 'media' | 'image';
export default function FilePickerModal({ isOpen, mode, t, onSelect, onClose }: {
    isOpen: boolean;
    mode: FilePickerMode;
    t: AppMessages;
    onSelect: (filePath: string) => void;
    onClose: () => void;
}): import("react").JSX.Element | null;
