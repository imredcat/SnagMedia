import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  FolderOpen,
  Globe,
  HelpCircle,
  Mic,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  X
} from 'lucide-react';

type HelpSectionId = 'overview' | 'browser' | 'downloads' | 'explorer' | 'editor';

interface HelpDialogProps {
  open: boolean;
  version?: string;
  onClose: () => void;
}

const HELP_TABS: { id: HelpSectionId; label: string; icon: typeof BookOpen }[] = [
  { id: 'overview', label: '시작하기', icon: Sparkles },
  { id: 'browser', label: '웹 브라우저', icon: Globe },
  { id: 'downloads', label: '다운로드', icon: Download },
  { id: 'explorer', label: '파일 탐색기', icon: FolderOpen },
  { id: 'editor', label: '오디오 편집기', icon: SlidersHorizontal }
];

export default function HelpDialog({ open, version, onClose }: HelpDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [activeSection, setActiveSection] = useState<HelpSectionId>('overview');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss for runtimes without native <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        onClose();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      className="help-dialog"
      aria-labelledby="help-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="help-dialog-box">
        <header className="help-dialog-header">
          <div className="help-dialog-title-wrap">
            <h1 id="help-dialog-title" className="help-dialog-title">
              <HelpCircle size={16} aria-hidden="true" />
              <span>SnagMedia 사용 도움말</span>
            </h1>
            {version && <span className="help-version-badge">v{version}</span>}
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="도움말 창 닫기"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </header>

        <div className="help-dialog-body">
          <nav className="help-sidebar" aria-label="도움말 목차">
            {HELP_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`help-nav-btn ${activeSection === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveSection(tab.id)}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <section className="help-content" aria-live="polite">
            {activeSection === 'overview' && (
              <div className="help-section">
                <h2>SnagMedia 소개</h2>
                <p className="help-lead">
                  SnagMedia는 내장 웹 브라우저에서 미디어를 탐지·저장하고, 녹음 및 오디오 편집까지 한 번에 처리할 수 있는 통합 미디어 도구입니다.
                </p>

                <div className="help-card-grid">
                  <div className="help-card">
                    <h3>1. 웹 브라우저에서 찾기</h3>
                    <p>원하는 사이트에 접속하면 페이지 내 동영상·오디오·스트림을 자동으로 감지해 바로 다운로드하거나 탭 오디오를 녹음할 수 있습니다.</p>
                  </div>
                  <div className="help-card">
                    <h3>2. URL 직접 다운로드</h3>
                    <p>다운로드 탭에서 동영상/음원 주소를 붙여넣어 MP4(비디오) 또는 MP3(오디오) 형식으로 저장할 수 있습니다.</p>
                  </div>
                  <div className="help-card">
                    <h3>3. 파일 탐색기 &amp; MP3 추출</h3>
                    <p>저장된 파일을 미리보기로 재생하거나, 동영상에서 MP3 음원을 추출하고 파일 이름을 정리할 수 있습니다.</p>
                  </div>
                  <div className="help-card">
                    <h3>4. 오디오 편집기</h3>
                    <p>파형을 보며 구간을 자르거나 삭제하고, 페이드 인/아웃과 볼륨을 조절한 뒤 새 파일로 저장할 수 있습니다.</p>
                  </div>
                </div>

                <div className="help-tip-box">
                  <strong>업데이트 확인</strong>
                  <p>
                    하단 상태 표시줄 오른쪽의 <code>업데이트 확인</code> 버튼을 누르면 최신 버전을 확인하고 앱 내에서 바로 업데이트할 수 있습니다.
                  </p>
                </div>
              </div>
            )}

            {activeSection === 'browser' && (
              <div className="help-section">
                <h2>웹 브라우저 사용법</h2>
                <ul className="help-list">
                  <li>
                    <strong>멀티 탭 &amp; 주소창:</strong> 상단 <code>+</code> 버튼으로 새 탭을 열고, 주소창에 URL 또는 검색어를 입력해 이동할 수 있습니다.
                  </li>
                  <li>
                    <strong>북마크 관리:</strong> 좌측 북마크 버튼을 눌러 북마크 사이드바를 열고 자주 방문하는 사이트를 저장·관리하세요.
                  </li>
                  <li>
                    <strong>미디어 자동 감지:</strong> 페이지에서 재생되거나 포함된 동영상·오디오·이미지·스트림이 감지되면 도구 모음의 미디어 패널에서 선택해 바로 다운로드할 수 있습니다.
                  </li>
                  <li>
                    <strong>
                      <Mic size={13} className="help-inline-icon" aria-hidden="true" /> 탭 오디오 녹음:
                    </strong>{' '}
                    현재 브라우저 탭에서 재생 중인 소리를 실시간으로 녹음할 수 있습니다. 녹음을 마치고 저장하면 자동으로 <strong>편집기</strong> 탭으로 열립니다.
                  </li>
                </ul>
                <div className="help-tip-box">
                  <strong>팁</strong>
                  <p>
                    동영상 스트림이나 대용량 미디어가 감지되지 않을 때는 페이지에서 영상을 잠시 재생한 뒤 다시 확인해 보세요.
                  </p>
                </div>
              </div>
            )}

            {activeSection === 'downloads' && (
              <div className="help-section">
                <h2>다운로드 관리</h2>
                <ul className="help-list">
                  <li>
                    <strong>URL 직접 다운로드:</strong> 상단 입력란에 동영상 또는 페이지 주소를 입력해 다운로드를 시작합니다.
                  </li>
                  <li>
                    <strong>형식 선택 (MP4 / MP3):</strong> 다운로드 시작 전에 <code>비디오(MP4)</code> 또는 <code>오디오(MP3)</code> 형식을 선택할 수 있습니다.
                  </li>
                  <li>
                    <strong>작업 제어:</strong> 진행 중인 항목은 일시정지·재개·취소가 가능하며, 완료된 항목은 바로 재생하거나 저장 폴더를 열 수 있습니다.
                  </li>
                </ul>
                <div className="help-tip-box">
                  <strong>기본 저장 위치</strong>
                  <p>
                    내려받은 파일은 운영체제의 기본 다운로드 폴더에 저장되며, 파일 탐색기 탭에서 즉시 확인할 수 있습니다.
                  </p>
                </div>
              </div>
            )}

            {activeSection === 'explorer' && (
              <div className="help-section">
                <h2>파일 탐색기</h2>
                <ul className="help-list">
                  <li>
                    <strong>폴더 트리 &amp; 보기 전환:</strong> 왼쪽 트리에서 폴더를 탐색하고, 오른쪽 상단 버튼으로 리스트 보기와 그리드 보기를 전환할 수 있습니다.
                  </li>
                  <li>
                    <strong>빠른 미리보기:</strong> 동영상·오디오·이미지 파일을 클릭하면 내장 미리보기 창에서 바로 재생·확인할 수 있습니다.
                  </li>
                  <li>
                    <strong>동영상 → MP3 추출:</strong> 동영상 파일 항목의 음원 추출 버튼을 누르면 오디오만 MP3 파일로 변환해 저장합니다.
                  </li>
                  <li>
                    <strong>파일 정리:</strong> 항목마다 이름 변경 및 휴지통으로 이동 기능을 제공합니다.
                  </li>
                </ul>
              </div>
            )}

            {activeSection === 'editor' && (
              <div className="help-section">
                <h2>
                  <Scissors size={15} className="help-inline-icon" aria-hidden="true" /> 오디오 편집기
                </h2>
                <ul className="help-list">
                  <li>
                    <strong>파일 열기:</strong> 상단 파일 열기 버튼으로 오디오 파일을 선택하거나, 파일 탐색기/녹음 완료 화면에서 바로 보낼 수 있습니다.
                  </li>
                  <li>
                    <strong>파형 구간 선택:</strong> 파형 위를 드래그하거나 시작·끝 조절 버튼으로 편집할 구간을 정밀하게 지정합니다.
                  </li>
                  <li>
                    <strong>구간 자르기 / 삭제:</strong> <code>앞뒤 자르기</code>로 선택한 구간만 남기거나, <code>선택 구간 삭제</code>로 불필요한 부분을 제거할 수 있습니다.
                  </li>
                  <li>
                    <strong>효과 적용:</strong> 전체 또는 선택 구간에 페이드 인/아웃과 볼륨 조절을 적용할 수 있습니다.
                  </li>
                  <li>
                    <strong>되돌리기 &amp; 저장:</strong> 직전 편집 실행 취소(Undo)와 원본 복원을 지원하며, 편집이 끝나면 파일로 저장할 수 있습니다.
                  </li>
                </ul>
              </div>
            )}
          </section>
        </div>

        <footer className="help-dialog-footer">
          <span className="help-shortcut-hint">Esc 또는 바깥 영역을 클릭해 닫을 수 있습니다</span>
          <button type="button" className="text-btn editor-save-btn" onClick={onClose} autoFocus>
            닫기
          </button>
        </footer>
      </div>
    </dialog>
  );
}
