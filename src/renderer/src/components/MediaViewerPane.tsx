import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Music,
  PlaySquare,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import type { ExplorerFileEntry } from '@shared/types';
import { toMediaUrl } from './ExplorerPane';

export default function MediaViewerPane(props: {
  currentItem: ExplorerFileEntry | null;
  playlist: ExplorerFileEntry[];
  onSelectItem: (item: ExplorerFileEntry) => void;
  onRemoveFromPlaylist: (path: string) => void;
  onAudioExtracted?: (mp3Path: string) => void;
}) {
  const { currentItem, playlist, onSelectItem, onRemoveFromPlaylist, onAudioExtracted } = props;
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [extracting, setExtracting] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const currentIndex = currentItem
    ? playlist.findIndex((item) => item.path === currentItem.path)
    : -1;

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < playlist.length - 1;

  const goPrev = () => {
    if (hasPrev) onSelectItem(playlist[currentIndex - 1]);
  };

  const goNext = () => {
    if (hasNext) onSelectItem(playlist[currentIndex + 1]);
  };

  useEffect(() => {
    setZoom(1);
    setRotation(0);
  }, [currentItem?.path]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = playbackRate;
    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
  }, [playbackRate, currentItem?.path]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!currentItem) return;
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!currentItem) {
    return (
      <section className="placeholder-pane">
        <PlaySquare size={40} strokeWidth={1.5} />
        <h2>비디오 · 오디오 플레이어 & 이미지 뷰어</h2>
        <p>파일 탐색기에서 비디오, 오디오 또는 이미지 파일을 더블클릭하면 이곳에서 재생됩니다.</p>
      </section>
    );
  }

  const mediaUrl = toMediaUrl(currentItem.path);

  return (
    <section className="viewer-pane">
      <div className="viewer-toolbar">
        <div className="viewer-nav">
          <button className="icon-btn" disabled={!hasPrev} onClick={goPrev} title="이전 항목 (←)">
            <ChevronLeft size={15} />
          </button>
          <button className="icon-btn" disabled={!hasNext} onClick={goNext} title="다음 항목 (→)">
            <ChevronRight size={15} />
          </button>
          <span className="viewer-title" title={currentItem.path}>
            {currentItem.name}
          </span>
          {playlist.length > 0 && currentIndex >= 0 && (
            <span className="viewer-counter">
              {currentIndex + 1} / {playlist.length}
            </span>
          )}
        </div>

        <div className="viewer-controls">
          {currentItem.mediaType === 'video' && (
            <button
              className="text-btn"
              disabled={extracting}
              onClick={async () => {
                try {
                  setExtracting(true);
                  const mp3Path = await window.snagmedia.extractAudioFromVideo(currentItem.path);
                  onAudioExtracted?.(mp3Path);
                } catch (err) {
                  alert(err instanceof Error ? err.message : String(err));
                } finally {
                  setExtracting(false);
                }
              }}
              title="현재 동영상에서 MP3 음원만 추출"
            >
              <Music size={13} className={extracting ? 'spin' : ''} />
              <span>{extracting ? '추출 중...' : '음원 추출'}</span>
            </button>
          )}
          {(currentItem.mediaType === 'video' || currentItem.mediaType === 'audio') && (
            <div className="speed-group">
              {[0.5, 1, 1.25, 1.5, 2].map((rate) => (
                <button
                  key={rate}
                  className={playbackRate === rate ? 'active' : ''}
                  onClick={() => setPlaybackRate(rate)}
                >
                  {rate}x
                </button>
              ))}
            </div>
          )}

          {currentItem.mediaType === 'image' && (
            <div className="nav-actions">
              <button
                className="icon-btn"
                onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
                title="축소"
              >
                <ZoomOut size={14} />
              </button>
              <span className="zoom-label">{Math.round(zoom * 100)}%</span>
              <button
                className="icon-btn"
                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
                title="확대"
              >
                <ZoomIn size={14} />
              </button>
              <button
                className="icon-btn"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="90도 회전"
              >
                <RotateCw size={14} />
              </button>
              <button
                className="icon-btn"
                onClick={() => {
                  setZoom(1);
                  setRotation(0);
                }}
                title="원본 크기/각도"
              >
                <Maximize2 size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="viewer-body">
        <div className="viewer-stage">
          {currentItem.mediaType === 'video' && (
            <video
              ref={videoRef}
              key={mediaUrl}
              src={mediaUrl}
              controls
              autoPlay
              className="viewer-video"
              onEnded={goNext}
            />
          )}

          {currentItem.mediaType === 'audio' && (
            <div className="audio-stage">
              <div className="audio-artwork">
                <Music size={56} strokeWidth={1.5} />
              </div>
              <div className="audio-title">{currentItem.name}</div>
              <audio
                ref={audioRef}
                key={mediaUrl}
                src={mediaUrl}
                controls
                autoPlay
                className="viewer-audio"
                onEnded={goNext}
              />
            </div>
          )}

          {currentItem.mediaType === 'image' && (
            <div
              className="image-stage"
              onWheel={(e) => {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.1 : -0.1;
                setZoom((z) => Math.min(4, Math.max(0.25, Number((z + delta).toFixed(2)))));
              }}
            >
              <img
                src={mediaUrl}
                alt={currentItem.name}
                className="viewer-image"
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`
                }}
              />
            </div>
          )}
        </div>

        {playlist.length > 0 && (
          <aside className="viewer-playlist">
            <div className="playlist-header">재생목록 ({playlist.length})</div>
            <div className="playlist-items">
              {playlist.map((item) => (
                <div
                  key={item.path}
                  className={`playlist-item ${item.path === currentItem.path ? 'active' : ''}`}
                  onClick={() => onSelectItem(item)}
                  title={item.name}
                >
                  <span className={`badge badge-${item.mediaType}`}>{item.mediaType}</span>
                  <span className="playlist-name">{item.name}</span>
                  <button
                    className="playlist-remove"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveFromPlaylist(item.path);
                    }}
                    title="재생목록에서 삭제"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
