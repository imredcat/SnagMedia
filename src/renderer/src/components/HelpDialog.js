import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, Globe, HelpCircle, SlidersHorizontal, Sparkles, X } from 'lucide-react';
const HELP_COPY = {
    ko: {
        overviewLead: 'SnagMedia는 내장 웹 브라우저에서 미디어를 탐색·캡쳐·녹음하고, 다운로드·파일 탐색기·다중 탭 편집기까지 한 번에 처리하는 올인원 미디어 도구입니다.',
        overviewCards: [
            {
                title: '1. 웹 브라우저 & 화면 캡쳐',
                body: '웹페이지를 탐색하며 미디어를 자동 감지하고, 전체 페이지 스크롤 캡쳐 또는 영역 선택 캡쳐를 바로 이미지 편집기로 보냅니다.'
            },
            {
                title: '2. 다운로드 & 경로 관리',
                body: '진행 중/완료된 저장 경로를 확인하고, 재생·편집·폴더 열기 및 파일 포함 삭제를 지원합니다.'
            },
            {
                title: '3. 파일 탐색기',
                body: '다운로드 폴더의 영상·음원·이미지를 목록/그리드로 보고 바로 재생하거나 편집기로 보냅니다.'
            },
            {
                title: '4. 다중 탭 편집기 & 설정',
                body: '오디오/비디오와 이미지를 여러 탭으로 동시에 편집하며, 시작 페이지·5종 테마·4개 언어를 설정할 수 있습니다.'
            }
        ],
        overviewTipTitle: '설정 및 테마',
        overviewTipBody: '상단 [설정] 버튼에서 시작 페이지 URL, 테마(밝은/어두운/베이지웜/다크 골드/시스템), 언어(시스템/한국어/영어/일본어/스페인어)를 변경할 수 있습니다.',
        browserTitle: '웹 브라우저 사용법',
        browserItems: [
            {
                label: '주소 입력창 & 즐겨찾기',
                body: '주소창 오른쪽에 붙은 별표(★)로 즐겨찾기를 추가·해제하고, 왼쪽 북마크 버튼으로 사이드바를 엽니다. 탭이 없을 때 북마크를 누르면 새 탭이 생성됩니다.'
            },
            {
                label: '자동 녹음',
                body: '소리가 감지되면 자동으로 녹음을 시작하고 무음이 이어지면 MP3로 저장해 편집기 탭을 엽니다.'
            },
            {
                label: '화면 캡쳐',
                body: '전체 페이지 캡쳐(스크롤 시 고정 헤더는 첫 프레임만 표시) 또는 마우스 드래그 영역 캡쳐 후 이미지 편집기로 바로 이동합니다.'
            },
            {
                label: '미디어 패널 & 화면 스캔',
                body: '우측 미디어 패널의 새로고침(↻) 버튼으로 현재 페이지의 이미지·비디오·오디오를 즉시 스캔할 수 있습니다.'
            }
        ],
        browserTipTitle: '페이지 추출 팁',
        browserTipBody: '일부 웹사이트는 [페이지 추출]을 직접 지원하지 않을 수 있습니다. 이 경우 우측 미디어 패널의 새로고침(↻) 버튼을 눌러 감지된 스트림을 내려받으세요.',
        downloadsTitle: '다운로드 사용법',
        downloadsItems: [
            {
                label: '직접 URL 다운로드',
                body: '상단 URL 입력창에 주소를 붙여넣고 [비디오 (MP4)] 또는 [음원만 (MP3)]을 선택해 다운로드합니다.'
            },
            {
                label: '저장 경로 확인',
                body: '다운로드 중이거나 완료된 항목 카드에서 실제 저장 경로를 바로 확인할 수 있습니다.'
            },
            {
                label: '열기 · 편집 · 파일 포함 삭제',
                body: '완료 항목은 [재생 / 보기], [편집하기], [폴더 열기]가 가능하며, [파일도 함께 삭제] 체크 후 개별·선택·모두 삭제를 실행하면 디스크 파일도 휴지통으로 이동합니다.'
            }
        ],
        explorerTitle: '파일 탐색기 사용법',
        explorerItems: [
            {
                label: '빠른 이동 & 폴더 트리',
                body: '왼쪽 사이드바에서 다운로드·바탕화면·문서·홈 폴더로 빠르게 이동하고 구분선을 드래그해 너비를 조절합니다.'
            },
            {
                label: '필터 · 검색 · 보기 전환',
                body: '전체/비디오/오디오/이미지/폴더 필터와 검색, 리스트/그리드 전환을 지원합니다.'
            },
            {
                label: '재생 · 편집 · MP3 추출',
                body: '영상·음원·이미지 모두 [편집하기] 버튼으로 편집기 탭에서 바로 열 수 있으며, 동영상은 MP3 음원만 추출할 수 있습니다.'
            }
        ],
        editorTitle: '다중 탭 편집기 사용법',
        editorItems: [
            {
                label: '여러 파일 동시 탭 편집',
                body: '오디오/비디오와 이미지를 구분 없이 여러 탭으로 동시에 열어두고 작업 상태를 유지한 채 전환할 수 있습니다.'
            },
            {
                label: '오디오 / 비디오 편집',
                body: '파형 구간 선택, 앞뒤 자르기, 구간 지우기, 높낮이(반음) 조절, 페이드 인/아웃, 볼륨 조절 후 MP3/MP4로 저장합니다.'
            },
            {
                label: '이미지 편집',
                body: '확대·축소·화면 맞춤, 드래그 자르기(크롭), 리사이즈(비율 유지), 텍스트 삽입, 대비·밝기·채도·Abstract 필터, 회전·반전·되돌리기 및 저장을 지원합니다.'
            }
        ],
        editorTipTitle: '작업 보존',
        editorTipBody: '다른 화면(브라우저·다운로드·탐색기)으로 이동했다가 돌아와도 열려 있는 편집기 탭과 작업 내용은 그대로 유지됩니다.'
    },
    en: {
        overviewLead: 'SnagMedia is an all-in-one media workspace with a built-in browser, screen capture, auto audio recording, download manager, file explorer, and multi-tab editor.',
        overviewCards: [
            {
                title: '1. Browser & Screen Capture',
                body: 'Detect page media automatically and capture full scrolling pages or selected areas straight into the image editor.'
            },
            {
                title: '2. Downloads & File Paths',
                body: 'See live save paths, preview or edit completed files, and optionally trash files when removing items.'
            },
            {
                title: '3. File Explorer',
                body: 'Browse videos, audio, and images in list or grid view and open any of them in the previewer or editor.'
            },
            {
                title: '4. Multi-Tab Editor & Settings',
                body: 'Edit multiple audio/video and image tabs side by side, and customize start page, 5 themes, and 4 languages.'
            }
        ],
        overviewTipTitle: 'Settings & Themes',
        overviewTipBody: 'Use [Settings] in the top bar to set your start page URL, theme (Light, Dark, Beige Warm, Dark Gold, System), and language.',
        browserTitle: 'Using the Browser',
        browserItems: [
            {
                label: 'Address Bar & Bookmarks',
                body: 'Click the star attached to the address bar to bookmark pages. Clicking a bookmark when no tabs are open creates a new tab.'
            },
            {
                label: 'Auto Record',
                body: 'Waits for tab audio, records automatically, saves MP3 on silence, and opens it in the editor.'
            },
            {
                label: 'Screen Capture',
                body: 'Capture a full scrolling page (fixed headers shown on frame 1 only) or drag to select an area, then edit immediately.'
            },
            {
                label: 'Media Panel & Scan',
                body: 'Click Refresh (↻) in the right Media panel to scan images, videos, and audio on the current page.'
            }
        ],
        browserTipTitle: 'Page Extraction Tip',
        browserTipBody: 'Some sites do not support direct page extraction. In that case, click Refresh (↻) in the Media panel to download detected streams.',
        downloadsTitle: 'Using Downloads',
        downloadsItems: [
            {
                label: 'Direct URL Download',
                body: 'Paste a URL in the top bar, choose Video (MP4) or Audio (MP3), and start downloading.'
            },
            {
                label: 'Save Path Display',
                body: 'Every downloading or completed card displays its destination file path.'
            },
            {
                label: 'Open · Edit · Delete with File',
                body: 'Open or edit completed items directly. Enable [Also delete file] to move completed files to Trash when deleting.'
            }
        ],
        explorerTitle: 'Using File Explorer',
        explorerItems: [
            {
                label: 'Quick Access & Folder Tree',
                body: 'Jump to Downloads, Desktop, Documents, or Home, and drag the divider to resize the tree.'
            },
            {
                label: 'Filters · Search · View Mode',
                body: 'Filter by Video, Audio, Image, or Folder, search by filename, and toggle between List and Grid view.'
            },
            {
                label: 'Play · Edit · Extract MP3',
                body: 'Click [Edit] on any video, audio, or image file to open it in the editor, or extract MP3 audio from videos.'
            }
        ],
        editorTitle: 'Using the Multi-Tab Editor',
        editorItems: [
            {
                label: 'Multiple Tabs',
                body: 'Keep multiple audio/video and image files open in tabs simultaneously without losing state.'
            },
            {
                label: 'Audio / Video Editing',
                body: 'Select waveform ranges, trim, delete segments, shift pitch, apply fade-in/out and gain, and export MP3 or MP4.'
            },
            {
                label: 'Image Editing',
                body: 'Zoom in/out/fit, drag-crop, resize with aspect lock, insert text, adjust Contrast/Brightness/Saturation/Abstract, rotate, flip, undo, and save.'
            }
        ],
        editorTipTitle: 'State Preservation',
        editorTipBody: 'Switching to Browser, Downloads, or Explorer keeps all open editor tabs and unsaved edits intact.'
    },
    ja: {
        overviewLead: 'SnagMediaは内蔵ブラウザでのメディア検出・画面キャプチャ・自動録音からダウンロード管理、ファイル探索、マルチタブ編集まで一体化したツールです。',
        overviewCards: [
            {
                title: '1. ブラウザ＆画面キャプチャ',
                body: 'ページ上のメディアを自動検出し、ページ全体スクロールまたは範囲選択キャプチャをそのまま画像エディターへ送ります。'
            },
            {
                title: '2. ダウンロード＆保存先表示',
                body: '保存先パスを確認しながら、再生・編集・フォルダ表示やファイルごとの削除が行えます。'
            },
            {
                title: '3. ファイルエクスプローラー',
                body: '動画・音声・画像をリストやグリッドで表示し、再生やエディターでの編集をすぐ開始できます。'
            },
            {
                title: '4. マルチタブ編集＆設定',
                body: '音声/動画と画像を複数タブで同時に編集でき、スタートページ・5種類のテーマ・4言語を設定できます。'
            }
        ],
        overviewTipTitle: '設定とテーマ',
        overviewTipBody: '上部の[設定]からスタートページURL、テーマ(ライト/ダーク/ベージュウォーム/ダークゴールド/システム)、表示言語を変更できます。',
        browserTitle: 'ブラウザの使い方',
        browserItems: [
            {
                label: 'アドレスバー＆ブックマーク',
                body: 'アドレスバー右側の星アイコンでブックマーク登録。タブがない状態でブックマークをクリックすると新しいタブで開きます。'
            },
            {
                label: '自動録音',
                body: '音声を検知すると自動で録音を開始し、無音になるとMP3で保存してエディターを開きます。'
            },
            {
                label: '画面キャプチャ',
                body: 'ページ全体(固定ヘッダーは最初のフレームのみ表示)またはドラッグ範囲をキャプチャして画像エディターへ連携します。'
            },
            {
                label: 'メディアパネル＆スキャン',
                body: '右側のメディアパネルの更新(↻)ボタンで現在のページの画像・動画・音声をスキャンできます。'
            }
        ],
        browserTipTitle: 'ページ抽出のヒント',
        browserTipBody: '一部サイトは[ページ抽出]に直接対応していません。その場合は右側のメディアパネルで更新(↻)を押して検出されたメディアを保存してください。',
        downloadsTitle: 'ダウンロードの使い方',
        downloadsItems: [
            {
                label: 'URL直接ダウンロード',
                body: '上部のURL欄に貼り付け、動画(MP4)または音声のみ(MP3)を選んでダウンロードします。'
            },
            {
                label: '保存先の表示',
                body: 'ダウンロード中・完了済みの各カードに保存先パスが表示されます。'
            },
            {
                label: '開く・編集・ファイルも削除',
                body: '完了項目は再生・編集・フォルダ表示が可能で、[ファイルも削除]をオンにすると削除時に実ファイルもゴミ箱へ移動します。'
            }
        ],
        explorerTitle: 'エクスプローラーの使い方',
        explorerItems: [
            {
                label: 'クイックアクセス＆フォルダツリー',
                body: 'ダウンロード・デスクトップ・書類・ホームへ素早く移動し、境界をドラッグして幅を調整できます。'
            },
            {
                label: 'フィルター・検索・表示切替',
                body: '動画/音声/画像/フォルダで絞り込み、ファイル検索やリスト/グリッド表示を切り替えられます。'
            },
            {
                label: '再生・編集・MP3抽出',
                body: '動画・音声・画像すべてで[編集]ボタンからエディターを開け、動画からMP3音声を抽出できます。'
            }
        ],
        editorTitle: 'マルチタブエディターの使い方',
        editorItems: [
            {
                label: '複数ファイルの同時編集',
                body: '音声/動画と画像をタブで複数同時に開き、作業状態を保ったまま切り替えられます。'
            },
            {
                label: '音声 / 動画編集',
                body: '波形範囲選択、トリミング、区間削除、ピッチ変更、フェード、音量調整を行いMP3/MP4で保存します。'
            },
            {
                label: '画像編集',
                body: '拡大・縮小・画面フィット、ドラッグ切り抜き、リサイズ、テキスト挿入、コントラスト・明るさ・彩度・Abstractフィルター、回転・反転・元に戻すに対応しています。'
            }
        ],
        editorTipTitle: '作業状態の保持',
        editorTipBody: '他の画面へ移動して戻っても、開いている編集タブや作業内容はそのまま維持されます。'
    },
    es: {
        overviewLead: 'SnagMedia reúne navegador integrado, captura de pantalla, grabación automática de audio, gestor de descargas, explorador y editor multipestaña en una sola app.',
        overviewCards: [
            {
                title: '1. Navegador y Captura',
                body: 'Detecta medios automáticamente y captura páginas completas con scroll o áreas seleccionadas directo al editor.'
            },
            {
                title: '2. Descargas y Rutas',
                body: 'Muestra la ruta de guardado en curso o completada y permite abrir, editar o borrar junto con el archivo.'
            },
            {
                title: '3. Explorador de Archivos',
                body: 'Explora vídeos, audios e imágenes en lista o cuadrícula y ábrelos en el visor o editor.'
            },
            {
                title: '4. Editor Multipestaña y Ajustes',
                body: 'Edita varios audios/vídeos e imágenes en pestañas a la vez y configura página de inicio, 5 temas y 4 idiomas.'
            }
        ],
        overviewTipTitle: 'Ajustes y Temas',
        overviewTipBody: 'Desde [Ajustes] en la barra superior puedes cambiar la página de inicio, el tema (Claro, Oscuro, Beige cálido, Oro oscuro, Sistema) y el idioma.',
        browserTitle: 'Uso del Navegador',
        browserItems: [
            {
                label: 'Barra de direcciones y Marcadores',
                body: 'Usa la estrella junto a la barra de direcciones para guardar marcadores. Si no hay pestañas abiertas, hacer clic en un marcador abre una nueva.'
            },
            {
                label: 'Auto Grabar',
                body: 'Espera audio en la pestaña, graba automáticamente, guarda en MP3 al detectar silencio y lo abre en el editor.'
            },
            {
                label: 'Captura de pantalla',
                body: 'Captura la página completa (los elementos fijos solo aparecen en el primer fotograma) o arrastra para capturar un área.'
            },
            {
                label: 'Panel de Medios y Escaneo',
                body: 'Pulsa Actualizar (↻) en el panel derecho para escanear imágenes, vídeos y audios de la página actual.'
            }
        ],
        browserTipTitle: 'Consejo de extracción',
        browserTipBody: 'Algunas webs no admiten extracción directa. En ese caso, pulsa Actualizar (↻) en el panel de Medios para descargar los flujos detectados.',
        downloadsTitle: 'Uso de Descargas',
        downloadsItems: [
            {
                label: 'Descarga directa por URL',
                body: 'Pega una URL arriba, elige Vídeo (MP4) o Audio (MP3) e inicia la descarga.'
            },
            {
                label: 'Ruta de guardado visible',
                body: 'Cada tarjeta muestra la ruta de destino mientras descarga y al completar.'
            },
            {
                label: 'Abrir · Editar · Borrar archivo',
                body: 'Reproduce o edita archivos completados, y marca [Borrar archivo también] para enviar el archivo a la papelera al eliminar.'
            }
        ],
        explorerTitle: 'Uso del Explorador',
        explorerItems: [
            {
                label: 'Acceso rápido y Árbol',
                body: 'Navega a Descargas, Escritorio, Documentos o Inicio y arrastra el divisor para ajustar el ancho.'
            },
            {
                label: 'Filtros · Búsqueda · Vista',
                body: 'Filtra por Vídeo, Audio, Imagen o Carpeta, busca por nombre y alterna entre Lista y Cuadrícula.'
            },
            {
                label: 'Reproducir · Editar · Extraer MP3',
                body: 'Usa [Editar] en vídeos, audios o imágenes para abrirlos en el editor, o extrae audio MP3 de vídeos.'
            }
        ],
        editorTitle: 'Uso del Editor Multipestaña',
        editorItems: [
            {
                label: 'Múltiples pestañas',
                body: 'Abre varios archivos de audio/vídeo e imágenes en pestañas a la vez conservando su estado.'
            },
            {
                label: 'Edición de Audio / Vídeo',
                body: 'Selecciona rangos en la onda, recorta, elimina tramos, cambia el tono, aplica fundidos y exporta a MP3 o MP4.'
            },
            {
                label: 'Edición de Imagen',
                body: 'Zoom acercar/alejar/ajustar, recorte por arrastre, redimensionado, texto, Contraste/Brillo/Saturación/Abstracto, rotación, volteo y guardado.'
            }
        ],
        editorTipTitle: 'Conservación del trabajo',
        editorTipBody: 'Al cambiar entre Navegador, Descargas o Explorador, todas tus pestañas y cambios del editor permanecen intactos.'
    }
};
export default function HelpDialog({ open, version, locale, t, onClose }) {
    const dialogRef = useRef(null);
    const [activeSection, setActiveSection] = useState('overview');
    const copy = HELP_COPY[locale];
    const helpTabs = [
        { id: 'overview', label: t.help.tabs.overview, icon: Sparkles },
        { id: 'browser', label: t.help.tabs.browser, icon: Globe },
        { id: 'downloads', label: t.help.tabs.downloads, icon: Download },
        { id: 'explorer', label: t.help.tabs.explorer, icon: FolderOpen },
        { id: 'editor', label: t.help.tabs.editor, icon: SlidersHorizontal }
    ];
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog)
            return;
        if (open) {
            if (!dialog.open)
                dialog.showModal();
        }
        else if (dialog.open) {
            dialog.close();
        }
    }, [open]);
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog || 'closedBy' in HTMLDialogElement.prototype)
            return;
        let pressedOutside = false;
        const isOutside = (e) => {
            const r = dialog.getBoundingClientRect();
            return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        const handlePointerDown = (e) => {
            pressedOutside = isOutside(e);
        };
        const handlePointerUp = (e) => {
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
    return (_jsx("dialog", { ref: dialogRef, className: "help-dialog", "aria-labelledby": "help-dialog-title", ...{ closedby: 'any' }, onCancel: (e) => {
            e.preventDefault();
            onClose();
        }, children: _jsxs("div", { className: "help-dialog-box", children: [_jsxs("header", { className: "help-dialog-header", children: [_jsxs("div", { className: "help-dialog-title-wrap", children: [_jsxs("h1", { id: "help-dialog-title", className: "help-dialog-title", children: [_jsx(HelpCircle, { size: 16, "aria-hidden": "true" }), _jsx("span", { children: t.help.title })] }), version && _jsxs("span", { className: "help-version-badge", children: ["v", version] })] }), _jsx("button", { type: "button", className: "icon-btn", onClick: onClose, "aria-label": t.help.close, children: _jsx(X, { size: 14, "aria-hidden": "true" }) })] }), _jsxs("div", { className: "help-dialog-body", children: [_jsx("nav", { className: "help-sidebar", children: helpTabs.map((tab) => {
                                const Icon = tab.icon;
                                return (_jsxs("button", { type: "button", className: `help-nav-btn ${activeSection === tab.id ? 'active' : ''}`, onClick: () => setActiveSection(tab.id), children: [_jsx(Icon, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: tab.label })] }, tab.id));
                            }) }), _jsxs("section", { className: "help-content", children: [activeSection === 'overview' && (_jsxs("div", { className: "help-section", children: [_jsx("h2", { children: t.help.tabs.overview }), _jsx("p", { className: "help-lead", children: copy.overviewLead }), _jsx("div", { className: "help-card-grid", children: copy.overviewCards.map((card) => (_jsxs("div", { className: "help-card", children: [_jsx("h3", { children: card.title }), _jsx("p", { children: card.body })] }, card.title))) }), _jsxs("div", { className: "help-tip-box", children: [_jsx("strong", { children: copy.overviewTipTitle }), _jsx("p", { children: copy.overviewTipBody })] })] })), activeSection === 'browser' && (_jsxs("div", { className: "help-section", children: [_jsx("h2", { children: copy.browserTitle }), _jsx("ul", { className: "help-list", children: copy.browserItems.map((item) => (_jsxs("li", { children: [_jsx("strong", { children: item.label }), ": ", item.body] }, item.label))) }), _jsxs("div", { className: "help-tip-box", children: [_jsx("strong", { children: copy.browserTipTitle }), _jsx("p", { children: copy.browserTipBody })] })] })), activeSection === 'downloads' && (_jsxs("div", { className: "help-section", children: [_jsx("h2", { children: copy.downloadsTitle }), _jsx("ul", { className: "help-list", children: copy.downloadsItems.map((item) => (_jsxs("li", { children: [_jsx("strong", { children: item.label }), ": ", item.body] }, item.label))) })] })), activeSection === 'explorer' && (_jsxs("div", { className: "help-section", children: [_jsx("h2", { children: copy.explorerTitle }), _jsx("ul", { className: "help-list", children: copy.explorerItems.map((item) => (_jsxs("li", { children: [_jsx("strong", { children: item.label }), ": ", item.body] }, item.label))) })] })), activeSection === 'editor' && (_jsxs("div", { className: "help-section", children: [_jsx("h2", { children: copy.editorTitle }), _jsx("ul", { className: "help-list", children: copy.editorItems.map((item) => (_jsxs("li", { children: [_jsx("strong", { children: item.label }), ": ", item.body] }, item.label))) }), _jsxs("div", { className: "help-tip-box", children: [_jsx("strong", { children: copy.editorTipTitle }), _jsx("p", { children: copy.editorTipBody })] })] }))] })] }), _jsxs("footer", { className: "help-dialog-footer", children: [_jsx("span", { className: "help-shortcut-hint", children: t.help.shortcut }), _jsx("button", { type: "button", className: "text-btn editor-save-btn", onClick: onClose, children: t.help.close })] })] }) }));
}
