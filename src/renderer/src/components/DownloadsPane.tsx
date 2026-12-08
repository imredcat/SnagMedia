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
  onPlayDownloaded,
  onEditDownloaded,
  onTasksChanged
}: {
  tasks: DownloadTask[];
  onPlayDownloaded: (task: DownloadTask) => void;
  onEditDownloaded: (task: DownloadTask) => void;
  onTasksChanged: (nextTasks: DownloadTask[]) => void;
}) {
  const [directUrl, setDirectUrl] = useState('');
  const [audioOnly, setAudioOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const validSelectedIds = useMemo(() => {
    const taskIdSet = new Set(tasks.map((t) => t.id));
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
      setSelectedIds(new Set(tasks.map((t) => t.id)));
    }
  };

  const handleRemoveSelected = async () => {
    if (validSelectedIds.length === 0) return;
    const next = await window.snagmedia.removeDownloads(validSelectedIds);
    setSelectedIds(new Set());
    onTasksChanged(next);
  };

  const handleRemoveOne = async (id: string) => {
    const next = await window.snagmedia.removeDownloads([id]);
    setSelectedIds((prev) => {
      const copy = new Set(prev);
      copy.delete(id);
      return copy;
    });
    onTasksChanged(next);
  };

  const handleClearCompleted = async () => {
    const next = await window.snagmedia.clearCompletedDownloads();
    setSelectedIds(new Set());
    onTasksChanged(next);
  };

  const handleDirectDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = directUrl.trim();
    if (!url) return;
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
            aria-label="다운로드할 미디어 또는 웹페이지 URL"
            value={directUrl}
            onChange={(e) => setDirectUrl(e.target.value)}
            placeholder="YouTube, SNS 또는 미디어 URL을 붙여넣어 바로 다운로드..."
          />
        </form>
        <div className="download-format-toggle" role="group" aria-label="다운로드 형식 선택">
          <button
            type="button"
            className={`text-btn ${!audioOnly ? 'text-btn-active' : ''}`}
            onClick={() => setAudioOnly(false)}
            aria-pressed={!audioOnly}
            title="비디오(MP4)로 다운로드"
          >
            <Film size={14} aria-hidden="true" />
            <span>비디오 (MP4)</span>
          </button>
          <button
            type="button"
            className={`text-btn ${audioOnly ? 'text-btn-active' : ''}`}
            onClick={() => setAudioOnly(true)}
            aria-pressed={audioOnly}
            title="영상에서 MP3 음원만 추출하여 다운로드"
          >
            <Music size={14} aria-hidden="true" />
            <span>음원만 (MP3)</span>
          </button>
        </div>
        <button
          className="text-btn"
          disabled={!directUrl.trim()}
          onClick={handleDirectDownload}
        >
          <Download size={14} />
          <span>다운로드</span>
        </button>
        {tasks.length > 0 && (
          <button
            type="button"
            className="text-btn"
            onClick={toggleSelectAll}
            title={allSelected ? '전체 선택 해제' : '전체 선택'}
          >
            {allSelected ? <CheckSquare size={14} /> : <Square size={14} />}
            <span>{allSelected ? '선택 해제' : '전체 선택'}</span>
          </button>
        )}
        {validSelectedIds.length > 0 && (
          <button
            type="button"
            className="text-btn download-delete-selected-btn"
            onClick={handleRemoveSelected}
            title="선택한 다운로드 항목 삭제"
          >
            <Trash2 size={14} />
            <span>선택 삭제 ({validSelectedIds.length})</span>
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          onClick={handleClearCompleted}
          title="완료/취소 항목 정리"
        >
          <Trash2 size={14} />
        </button>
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
                  aria-label={`${task.filename} 선택`}
                />
                <span
                  className={`badge badge-engine-${task.engine}`}
                  title={
                    task.engine === 'rust'
                      ? '일반 파일 직접 다운로드'
                      : '영상·음원 스트림 추출 다운로드'
                  }
                >
                  {task.engine === 'rust' ? '직접 받기' : '스트림 추출'}
                </span>
                <span className="download-filename" title={task.filePath || task.url}>
                  {task.filename}
                </span>
                <span className={`download-status status-${task.status}`}>
                  {task.status === 'downloading' && `${task.progress}%`}
                  {task.status === 'completed' && '완료'}
                  {task.status === 'canceled' && '취소됨'}
                  {task.status === 'error' && '오류'}
                  {task.status === 'queued' && '대기 중'}
                </span>
              </div>

              <div className="progress-track">
                <div
                  className={`progress-fill status-${task.status}`}
                  style={{ width: `${task.progress}%` }}
                />
              </div>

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
                      className="mini-btn"
                      onClick={() => window.snagmedia.cancelDownload(task.id)}
                      title="취소"
                    >
                      <XCircle size={12} />
                      <span>취소</span>
                    </button>
                  )}
                  {task.status === 'completed' && task.filePath && (
                    <>
                      <button
                        type="button"
                        className="download-action-btn download-action-play"
                        onClick={() => onPlayDownloaded(task)}
                        title="현재 화면에서 바로 재생 / 보기"
                      >
                        <Play size={13} aria-hidden="true" />
                        <span>재생 / 보기</span>
                      </button>
                      {isEditableDownload(task) && (
                        <button
                          type="button"
                          className="download-action-btn"
                          onClick={() => onEditDownloaded(task)}
                          title="편집기에서 열기"
                        >
                          <SlidersHorizontal size={13} aria-hidden="true" />
                          <span>편집하기</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="download-action-btn"
                        onClick={() => window.snagmedia.showItemInFolder(task.filePath)}
                        title="폴더에서 보기"
                      >
                        <FolderOpen size={13} aria-hidden="true" />
                        <span>폴더 열기</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="download-action-btn download-action-delete"
                    onClick={() => handleRemoveOne(task.id)}
                    title="목록에서 삭제"
                    aria-label={`${task.filename} 삭제`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    <span>삭제</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {tasks.length === 0 && (
          <div className="empty-state">
            진행 중이거나 완료된 다운로드가 없습니다.
            <br />웹 브라우저에서 미디어를 감지하거나 상단에 URL을 입력하세요.
          </div>
        )}
      </div>
    </section>
  );
}
