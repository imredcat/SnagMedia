import type { ExplorerFileEntry } from '@shared/types';
export default function QuickMediaDialog({ item, onClose, onOpenInEditor }: {
    item: ExplorerFileEntry | null;
    onClose: () => void;
    onOpenInEditor?: (item: ExplorerFileEntry) => void;
}): import("react").JSX.Element;
