import type { DownloadTask } from '@shared/types';
import type { AppMessages } from '../i18n';
export default function BrowserPane({ isActive, downloads, t, onPlayDownloaded, onRecordingSaved, onCaptureSaved }: {
    isActive: boolean;
    downloads: DownloadTask[];
    t: AppMessages;
    onPlayDownloaded: (task: DownloadTask) => void;
    onRecordingSaved?: (filePath: string) => void;
    onCaptureSaved?: (filePath: string) => void;
}): import("react").JSX.Element;
