import type { ExplorerFileEntry } from '@shared/types';
import type { AppMessages } from '../i18n';
export default function QuickMediaDialog({ item, t, onClose, onOpenInEditor }: {
    item: ExplorerFileEntry | null;
    t: AppMessages;
    onClose: () => void;
    onOpenInEditor?: (item: ExplorerFileEntry) => void;
}): import("react").JSX.Element;
