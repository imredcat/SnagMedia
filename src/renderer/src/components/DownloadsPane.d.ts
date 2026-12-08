import type { DownloadTask } from '@shared/types';
import type { AppMessages } from '../i18n';
export default function DownloadsPane({ tasks, t, onPlayDownloaded, onEditDownloaded, onTasksChanged }: {
    tasks: DownloadTask[];
    t: AppMessages;
    onPlayDownloaded: (task: DownloadTask) => void;
    onEditDownloaded: (task: DownloadTask) => void;
    onTasksChanged: (nextTasks: DownloadTask[]) => void;
}): import("react").JSX.Element;
