import type { ExplorerFileEntry } from '@shared/types';
export declare function toMediaUrl(filePath: string): string;
export default function ExplorerPane(props: {
    currentDir: string;
    entries: ExplorerFileEntry[];
    error: string | null;
    onNavigateDir: (dir: string) => Promise<void>;
    onOpenMedia: (entry: ExplorerFileEntry, siblings: ExplorerFileEntry[]) => void;
    onEditMedia?: (entry: ExplorerFileEntry) => void;
}): import("react").JSX.Element;
