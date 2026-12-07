import type { DownloadTask } from '@shared/types';
export default function BrowserPane({ isActive, downloads, onPlayDownloaded, onRecordingSaved }: {
    isActive: boolean;
    downloads: DownloadTask[];
    onPlayDownloaded: (task: DownloadTask) => void;
    onRecordingSaved?: (filePath: string) => void;
}): import("react").JSX.Element;
