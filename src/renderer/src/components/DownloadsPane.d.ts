import type { DownloadTask } from '@shared/types';
export default function DownloadsPane({ tasks, onPlayDownloaded, onEditDownloaded, onTasksChanged }: {
    tasks: DownloadTask[];
    onPlayDownloaded: (task: DownloadTask) => void;
    onEditDownloaded: (task: DownloadTask) => void;
    onTasksChanged: (nextTasks: DownloadTask[]) => void;
}): import("react").JSX.Element;
