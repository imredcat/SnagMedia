import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  Film,
  FolderOpen,
  Music,
  Play,
  SlidersHorizontal,
  Square,
  Trash2,
  XCircle
} from 'lucide-react';
import type { DownloadTask } from '@shared/types';
import type { AppMessages } from '../i18n';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function isEditableDownload(task: DownloadTask): boolean {
  if (task.status !== 'completed' || !task.filePath) return false;
  const ext = task.filename.split('.').pop()?.toLowerCase() ?? '';
  if (
    [
      'mp3',
      'wav',
      'flac',
      'aac',
      'ogg',
      'm4a',
      'opus',
      'mp4',
      'mkv',
      'webm',
      'mov',
      'avi',
      'm4v',
      'png',
      'jpg',
      'jpeg',
      'webp',
      'gif',
      'bmp',
      'avif'
    ].includes(ext)
  ) {
    return true;
  }
  return ['video', 'audio', 'image', 'stream', 'page'].includes(task.mediaType);
}

export default function DownloadsPane({
  tasks,
  t,
  onPlayDownloaded,
  onEditDownloaded,
  onTasksChanged
}: {
  tasks: DownloadTask[];
  t: AppMessages;
  onPlayDownloaded: (task: DownloadTask) => void;
  onEditDownloaded: (task: DownloadTask) => void;
  onTasksChanged: (nextTasks: DownloadTask[]) => void;
}) {
  const [directUrl, setDirectUrl] = useState('');
  const [audioOnly, setAudioOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [deleteWithFile, setDeleteWithFile] = useState(false);

  const validSelectedIds = useMemo(() => {
    const taskIdSet = new Set(tasks.map((task) => task.id));
    return Array.from(selectedIds).filter((id) => taskIdSet.has(id));
  }, [selectedIds, tasks]);

  const allSelected = tasks.length > 0 && validSelectedIds.length === tasks.length;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(tasks.map((task) => task.id)));
    }
  };

  const handleRemoveSelected = async () => {
    if (validSelectedIds.length === 0) return;
    const next = await window.snagmedia.removeDownloads(validSelectedIds, deleteWithFile);
    setSelectedIds(new Set());
    onTasksChanged(next);
  };

  const handleRemoveOne = async (id: string) => {
    const next = await window.snagmedia.removeDownloads([id], deleteWithFile);
    setSelectedIds((prev) => {
      const copy = new Set(prev);
      copy.delete(id);
      return copy;
    });
    onTasksChanged(next);
  };

  const handleDeleteAll = async () => {
    if (tasks.length === 0) return;
    const allIds = tasks.map((task) => task.id);
    const next = await window.snagmedia.removeDownloads(allIds, deleteWithFile);
    setSelectedIds(new Set());
    onTasksChanged(next);
  };

  const handleDirectDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    let url = directUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    await window.snagmedia.startDownload({
      url,
      mediaType: audioOnly ? 'audio' : 'page',
      engine: 'ytdlp',
      audioOnly
    });
    setDirectUrl('');
  };

  return (
    <section className="downloads-pane">
      <div className="downloads-toolbar">
        <form className="url-form downloads-url-form" onSubmit={handleDirectDownload}>
          <input
            type="text"
            className="url-input downloads-url-input"
            aria-label={t.downloads.urlPlaceholder}
            value={directUrl}
            onChange={(e) => setDirectUrl(e.target.value)}
            placeholder={t.downloads.urlPlaceholder}
          />
        </form>
        <div
          className={`download-format-slider ${audioOnly ? 'is-audio' : 'is-video'}`}
          role="radiogroup"
          aria-label={`${t.downloads.videoMp4} / ${t.downloads.audioMp3}`}
        >
          <span className="download-format-slider-thumb" aria-hidden="true" />
          <button
            type="button"
            role="radio"
            aria-checked={!audioOnly}
            className={`download-format-option ${!audioOnly ? 'is-active' : ''}`}
            onClick={() => setAudioOnly(false)}
          >
            <Film size={13} aria-hidden="true" />
            <span>{t.downloads.videoMp4}</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={audioOnly}
            className={`download-format-option ${audioOnly ? 'is-active' : ''}`}
            onClick={() => setAudioOnly(true)}
          >
            <Music size={13} aria-hidden="true" />
            <span>{t.downloads.audioMp3}</span>
          </button>
        </div>
        <button
          type="button"
          className="text-btn"
          disabled={!directUrl.trim()}
          onClick={handleDirectDownload}
        >
          <Download size={14} />
          <span>{t.downloads.download}</span>
        </button>
        {tasks.length > 0 && (
          <>
            <label className="download-with-file-check">
              <input
                type="checkbox"
                checked={deleteWithFile}
                onChange={(e) => setDeleteWithFile(e.target.checked)}
              />
              <span>{t.downloads.deleteWithFile}</span>
            </label>
            <button
              type="button"
              className="text-btn"
              onClick={toggleSelectAll}
            >
              {allSelected ? <CheckSquare size={14} /> : <Square size={14} />}
              <span>{allSelected ? t.downloads.deselectAll : t.downloads.selectAll}</span>
            </button>
          </>
        )}
        {validSelectedIds.length > 0 && (
          <button
            type="button"
            className="text-btn download-delete-selected-btn"
            onClick={handleRemoveSelected}
          >
            <Trash2 size={14} />
            <span>{t.downloads.deleteSelected(validSelectedIds.length)}</span>
          </button>
        )}
        {tasks.length > 0 && (
          <button
            type="button"
            className="text-btn download-delete-selected-btn"
            onClick={handleDeleteAll}
          >
            <Trash2 size={14} />
            <span>{t.downloads.deleteAll}</span>
          </button>
        )}
      </div>

      <div className="downloads-list">
        {tasks.map((task) => {
          const isSelected = selectedIds.has(task.id);
          return (
            <div
              key={task.id}
              className={`download-card ${isSelected ? 'is-selected' : ''}`}
            >
              <div className="download-card-top">
                <input
                  type="checkbox"
                  className="download-select-checkbox"
                  checked={isSelected}
                  onChange={() => toggleSelect(task.id)}
                  aria-label={task.filename}
                />
                <span className={`badge badge-engine-${task.engine}`}>
                  {task.engine === 'rust' ? t.downloads.directEngine : t.downloads.streamEngine}
                </span>
                <span className="download-filename" title={task.filePath || task.url}>
                  {task.filename}
                </span>
                <span className={`download-status status-${task.status}`}>
                  {task.status === 'downloading' && t.downloads.statusDownloading(task.progress)}
                  {task.status === 'completed' && t.downloads.statusCompleted}
                  {task.status === 'canceled' && t.downloads.statusCanceled}
                  {task.status === 'error' && t.downloads.statusError}
                  {task.status === 'queued' && t.downloads.statusQueued}
                </span>
              </div>

              <div className="progress-track">
                <div
                  className={`progress-fill status-${task.status}`}
                  style={{ width: `${task.progress}%` }}
                />
              </div>

              {task.filePath && (
                <div className="download-path" title={task.filePath}>
                  <span>{t.downloads.savePath}:</span> {task.filePath}
                </div>
              )}

              <div className="download-card-bottom">
                <div className="download-meta">
                  <span>
                    {formatBytes(task.downloadedBytes)}
                    {task.totalBytes > 0 ? ` / ${formatBytes(task.totalBytes)}` : ''}
                  </span>
                  {task.status === 'downloading' && task.speedBps > 0 && (
                    <span>{formatBytes(task.speedBps)}/s</span>
                  )}
                  {task.error && <span className="download-error">{task.error}</span>}
                </div>

                <div className="download-actions">
                  {task.status === 'downloading' && (
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => window.snagmedia.cancelDownload(task.id)}
                    >
                      <XCircle size={12} />
                      <span>{t.downloads.cancel}</span>
                    </button>
                  )}
                  {task.status === 'completed' && task.filePath && (
                    <>
                      <button
                        type="button"
                        className="download-action-btn download-action-play"
                        onClick={() => onPlayDownloaded(task)}
                      >
                        <Play size={13} aria-hidden="true" />
                        <span>{t.downloads.playView}</span>
                      </button>
                      {isEditableDownload(task) && (
                        <button
                          type="button"
                          className="download-action-btn"
                          onClick={() => onEditDownloaded(task)}
                        >
                          <SlidersHorizontal size={13} aria-hidden="true" />
                          <span>{t.downloads.edit}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="download-action-btn"
                        onClick={() => window.snagmedia.showItemInFolder(task.filePath)}
                      >
                        <FolderOpen size={13} aria-hidden="true" />
                        <span>{t.downloads.openFolder}</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="download-action-btn download-action-delete"
                    onClick={() => handleRemoveOne(task.id)}
                    aria-label={`${task.filename} ${t.downloads.deleteOne}`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    <span>{t.downloads.deleteOne}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {tasks.length === 0 && (
          <div className="empty-state" style={{ whiteSpace: 'pre-line' }}>
            {t.downloads.empty}
          </div>
        )}
      </div>
    </section>
  );
}
