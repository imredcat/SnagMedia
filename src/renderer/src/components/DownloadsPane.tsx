import { useState } from 'react';
import { Download, Film, FolderOpen, Music, Play, Trash2, XCircle } from 'lucide-react';
import type { DownloadTask } from '@shared/types';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export default function DownloadsPane({
  tasks,
  onPlayDownloaded
}: {
  tasks: DownloadTask[];
  onPlayDownloaded: (task: DownloadTask) => void;
}) {
  const [directUrl, setDirectUrl] = useState('');
  const [audioOnly, setAudioOnly] = useState(false);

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
        <form className="url-form" onSubmit={handleDirectDownload}>
          <input
            type="text"
            className="url-input"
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
        <button
          className="icon-btn"
          onClick={() => window.snagmedia.clearCompletedDownloads()}
          title="완료/취소 항목 정리"
        >
          <Trash2 size={14} />
        </button>
      </div>

      <div className="downloads-list">
        {tasks.map((task) => (
          <div key={task.id} className="download-card">
            <div className="download-card-top">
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
              </div>
            </div>
          </div>
        ))}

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
