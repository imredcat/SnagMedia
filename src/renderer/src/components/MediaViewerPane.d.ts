import type { ExplorerFileEntry } from '@shared/types';
export default function MediaViewerPane(props: {
    currentItem: ExplorerFileEntry | null;
    playlist: ExplorerFileEntry[];
    onSelectItem: (item: ExplorerFileEntry) => void;
    onRemoveFromPlaylist: (path: string) => void;
    onAudioExtracted?: (mp3Path: string) => void;
}): import("react").JSX.Element;
