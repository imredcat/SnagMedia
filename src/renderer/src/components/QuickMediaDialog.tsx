import { useEffect, useRef } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import type { ExplorerFileEntry } from '@shared/types';
import { toMediaUrl } from './ExplorerPane';
import type { AppMessages } from '../i18n';

export default function QuickMediaDialog({
  item,
  t,
  onClose,
  onOpenInEditor
}: {
  item: ExplorerFileEntry | null;
  t: AppMessages;
  onClose: () => void;
  onOpenInEditor?: (item: ExplorerFileEntry) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (item) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [item]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog?.open) {
      dialog.close();
    }
    onClose();
  };

  const mediaUrl = item ? toMediaUrl(item.path) : '';
  const canEdit =
    item?.mediaType === 'audio' || item?.mediaType === 'video' || item?.mediaType === 'image';

  return (
    <dialog
      ref={dialogRef}
      className="quick-media-dialog"
      aria-labelledby="quick-media-title"
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          handleClose();
        }
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {item && (
        <div className="quick-media-box">
          <header className="quick-media-header">
            <h1 id="quick-media-title" className="quick-media-title" title={item.path}>
              {item.name}
            </h1>
            <div className="quick-media-actions">
              {canEdit && onOpenInEditor && (
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => {
                    const target = item;
                    handleClose();
                    onOpenInEditor(target);
                  }}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  <span>{t.quickMedia.openInEditor}</span>
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                onClick={handleClose}
                aria-label={t.quickMedia.close}
                title={t.quickMedia.close}
                autoFocus
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="quick-media-stage">
            {item.mediaType === 'video' && (
              <video key={item.path} className="quick-media-video" src={mediaUrl} controls autoPlay />
            )}

            {item.mediaType === 'audio' && (
              <div className="quick-media-audio-wrap">
                <p className="quick-media-audio-name">{item.name}</p>
                <audio key={item.path} className="quick-media-audio" src={mediaUrl} controls autoPlay />
              </div>
            )}

            {item.mediaType === 'image' && (
              <img className="quick-media-image" src={mediaUrl} alt={item.name} />
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
