import type { DownloadTask } from '@shared/types';
export default function DownloadsPane({ tasks, onPlayDownloaded }: {
    tasks: DownloadTask[];
    onPlayDownloaded: (task: DownloadTask) => void;
}): import("react").JSX.Element;
