import type { DownloadTask } from '@shared/types';
export default function BrowserPane({ isActive, downloads, onPlayDownloaded, onRecordingSaved, onCaptureSaved }: {
    isActive: boolean;
    downloads: DownloadTask[];
    onPlayDownloaded: (task: DownloadTask) => void;
    onRecordingSaved?: (filePath: string) => void;
    onCaptureSaved?: (filePath: string) => void;
}): import("react").JSX.Element;
