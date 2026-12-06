import type { DownloadTask } from '@shared/types';
export default function BrowserPane({ isActive, downloads, onPlayDownloaded }: {
    isActive: boolean;
    downloads: DownloadTask[];
    onPlayDownloaded: (task: DownloadTask) => void;
}): import("react").JSX.Element;
