import type { ExplorerFileEntry } from '@shared/types';
import { type AppMessages } from '../i18n';
export default function MediaViewerPane(props: {
    currentItem: ExplorerFileEntry | null;
    playlist: ExplorerFileEntry[];
    t?: AppMessages;
    onSelectItem: (item: ExplorerFileEntry) => void;
    onRemoveFromPlaylist: (path: string) => void;
    onAudioExtracted?: (mp3Path: string) => void;
}): import("react").JSX.Element;
