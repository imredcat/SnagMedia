import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, Globe, HelpCircle, SlidersHorizontal, Sparkles, X } from 'lucide-react';
const HELP_COPY = {
    ko: {
        overviewLead: 'SnagMedia는 내장 웹 브라우저에서 미디어를 탐색·추출·캡쳐·녹음하고, 다운로드·파일 탐색기·다중 탭 편집기(오디오/비디오/이미지)까지 한 번에 처리하는 올인원 미디어 도구입니다.',
        overviewCards: [
            {
                title: '1. 웹 브라우저 & 추출/캡쳐',
                body: '지정 추출·페이지 추출·iframe 스캔으로 미디어를 감지하고, 자동 녹음과 스크롤/영역 화면 캡쳐를 바로 편집기로 보냅니다.'
            },
            {
                title: '2. 다운로드 관리',
                body: '비디오(MP4)/음원(MP3) 슬라이드 전환으로 URL을 받고, 저장 경로 확인·재생·편집·파일 포함 삭제를 지원합니다.'
            },
            {
                title: '3. 파일 탐색기',
                body: '폴더 트리와 빠른 이동으로 영상·음원·이미지를 탐색하고, 리스트/그리드 보기, 재생, 편집, MP3 추출을 실행합니다.'
            },
            {
                title: '4. 다중 탭 편집기',
                body: '오디오/비디오 파형 편집과 레이어·선택·브러시·텍스트·Rust 색보정/필터 30종을 지원하는 이미지 편집기를 여러 탭으로 사용합니다.'
            }
        ],
        overviewTipTitle: '설정, 테마 및 언어',
        overviewTipBody: '상단 [설정] 버튼에서 시작 페이지 URL, 테마(밝은/어두운/베이지웜/다크 골드/시스템), 언어(시스템/한국어/영어/일본어/스페인어)를 변경할 수 있습니다.',
        browserTitle: '웹 브라우저 상세 기능',
        browserItems: [
            {
                label: '다중 탭 · 주소창 · 즐겨찾기',
                body: '여러 웹 탭을 열고 뒤로/앞으로/새로고침/이동/붙여넣기 이동을 사용합니다. 주소창 오른쪽 별(★)로 즐겨찾기를 추가·해제하고 왼쪽 북마크 버튼으로 사이드바를 엽니다.'
            },
            {
                label: '자동 녹음',
                body: '소리 대기 중 탭에서 오디오가 감지되면 자동으로 녹음을 시작하고, 무음이 이어지면 MP3 파일로 저장해 편집기 탭을 엽니다.'
            },
            {
                label: '지정 추출 & 페이지 추출',
                body: '[지정 추출]을 켜고 웹페이지의 영상·음원·이미지 요소를 직접 클릭해 미디어를 추출합니다(ESC 취소). [페이지 추출]은 현재 페이지의 미디어를 한 번에 추출합니다.'
            },
            {
                label: 'iframe 목록 & 페이지 정보',
                body: '[iframe 목록]에서 페이지 내 iframe과 각 iframe의 미디어를 확인·추출합니다. 페이지 정보(i) 버튼에서 Referer와 Cookie를 확인·복사합니다.'
            },
            {
                label: '화면 캡쳐',
                body: '[전체 페이지 캡쳐 (스크롤)] 또는 [영역 선택 캡쳐 (드래그)]를 실행하면 이미지로 저장되고 즉시 이미지 편집기 탭으로 열립니다.'
            },
            {
                label: '우측 미디어 패널 (화면 스캔 · 자동 감지)',
                body: '전체/비디오/오디오/이미지 필터로 감지된 미디어를 보고 URL 복사·재생/보기·다운로드를 실행합니다. 새로고침(↻)으로 화면을 다시 스캔하고, 휴지통 아이콘으로 목록을 비웁니다.'
            }
        ],
        browserTipTitle: '미디어 추출 팁',
        browserTipBody: '일부 사이트는 [페이지 추출]이 제한될 수 있습니다. 이 경우 영상을 잠시 재생하거나 우측 미디어 패널의 새로고침(↻), [지정 추출], [iframe 목록]을 함께 활용하세요.',
        downloadsTitle: '다운로드 상세 기능',
        downloadsItems: [
            {
                label: '직접 URL 다운로드 & 포맷 슬라이드',
                body: '상단 입력창에 YouTube, SNS, 미디어 URL을 붙여넣고 [비디오 (MP4)] / [음원만 (MP3)] 슬라이드 토글로 형식을 고른 뒤 다운로드합니다.'
            },
            {
                label: '엔진 표시 & 진행 상태',
                body: '직접 받기 / 스트림 추출 엔진 구분, 진행률(%), 대기 중·완료·취소됨·오류 상태, 실제 저장 경로를 각 카드에서 바로 확인합니다.'
            },
            {
                label: '선택 관리 & 파일 포함 삭제',
                body: '[전체 선택 / 선택 해제]로 항목을 고른 뒤 [선택 항목 삭제], [목록 전체 삭제], 개별 [삭제]를 실행합니다. [파일도 함께 삭제]를 체크하면 완료된 디스크 파일도 휴지통으로 이동합니다.'
            },
            {
                label: '완료 항목 바로 실행',
                body: '완료된 항목 카드에서 [재생 / 보기], [편집하기](편집기 탭 열기), [폴더 열기]를 바로 실행할 수 있습니다.'
            }
        ],
        explorerTitle: '파일 탐색기 상세 기능',
        explorerItems: [
            {
                label: '빠른 이동 & 폴더 트리',
                body: '왼쪽 사이드바에서 다운로드·바탕화면·문서·홈 폴더로 빠르게 이동하고 폴더 트리를 탐색합니다. [상위 폴더], [폴더 선택]과 구분선 드래그 너비 조절을 지원합니다.'
            },
            {
                label: '필터 · 검색 · 보기 전환',
                body: '전체/비디오/오디오/이미지/폴더 필터, 파일명 실시간 검색, 리스트 보기 / 그리드 보기 전환, 새로고침을 제공합니다.'
            },
            {
                label: '열기 · 편집 · MP3 추출 · 파일 관리',
                body: '영상·음원·이미지를 [열기 / 재생]으로 미리보거나 [편집하기]로 편집기 탭에서 엽니다. 동영상은 [MP3 음원 추출]로 음원만 저장할 수 있으며, 이름 변경과 휴지통 이동도 지원합니다.'
            }
        ],
        editorTitle: '편집기 상세 기능 (오디오/비디오 · 이미지)',
        editorItems: [
            {
                label: '다중 탭 · 파일 선택창 · 드래그 앤 드랍',
                body: '[+ 오디오/비디오], [+ 이미지] 버튼을 누르면 새 탭과 함께 중앙 3단 파일 선택창(폴더 트리 · 파일 목록 · 미리보기)이 열립니다. 파인더/탐색기에서 편집기 영역으로 파일을 드래그 앤 드랍해도 바로 열립니다.'
            },
            {
                label: '오디오 / 비디오 편집',
                body: '파형에서 구간을 마우스로 선택해 앞뒤 자르기, 구간 지우기, 페이드 인/아웃, 높낮이(반음) 조절, 볼륨 조절을 적용하고 MP3 또는 MP4로 저장합니다. 동영상은 시간축에 맞춰 끊김 없이 재생됩니다.'
            },
            {
                label: '이미지 도구 (선택 · 자동선택 · 지우개 · 펜 · 도형 · 채우기 · 자르기)',
                body: '선택/이동(V/M: 사각형·삼각형·원형·직선·자유선택), 자동 선택(W: 허용 오차 조절 후 Del 삭제), 지우개(E: 브러시/선택 지우기), 펜(B), 도형(U), 채우기(G: 허용 오차 조절), 자르기(C), 90° 회전, 좌우 반전을 지원합니다.'
            },
            {
                label: '텍스트 레이어 & 단축키',
                body: '텍스트(T) 클릭 후 캔버스를 클릭해 입력하면 자동으로 신규 텍스트 레이어가 생성됩니다. 레이어를 더블클릭하면 다시 수정할 수 있고, 글꼴·크기·굵게 설정과 Cmd/Ctrl+Z(실행 취소), Cmd/Ctrl+Shift+Z(다시 실행), Cmd/Ctrl+X/C/V, Del, Esc 단축키를 지원합니다.'
            },
            {
                label: '레이어 · RGBA 색상 · Rust 색보정 & 필터 30종',
                body: '레이어 추가·표시/숨김·순서 이동·삭제·병합, 전경색/배경색 RGBA 선택, 밝기·대비·채도·추상(Abstract)·선명도(Sharpness)·톤 커브 보정, Rust 엔진 사진 필터 30종 및 [필터 영구 적용]을 제공합니다.'
            }
        ],
        editorTipTitle: '작업 상태 보존',
        editorTipBody: '웹 브라우저·다운로드·파일 탐색기 탭으로 이동했다가 돌아와도 열려 있는 편집기 탭과 작업 내용은 그대로 유지됩니다.'
    },
    en: {
        overviewLead: 'SnagMedia is an all-in-one media workspace with a built-in browser, media extraction, screen capture, auto recording, download manager, file explorer, and multi-tab audio/video/image editor.',
        overviewCards: [
            {
                title: '1. Browser & Capture',
                body: 'Detect or pick media elements, inspect iframes, auto-record tab audio, and send full scrolling or area captures straight to the image editor.'
            },
            {
                title: '2. Downloads',
                body: 'Switch between Video (MP4) and Audio (MP3) via pill toggle, inspect save paths, play/edit completed files, or delete files with items.'
            },
            {
                title: '3. File Explorer',
                body: 'Navigate folders with Quick Access and folder tree, filter or search media, switch List/Grid views, edit files, or extract MP3 from videos.'
            },
            {
                title: '4. Multi-Tab Editor',
                body: 'Edit audio/video waveforms and multi-layer images with selection tools, text layers, RGBA colors, tone curves, and 30 Rust-powered filters.'
            }
        ],
        overviewTipTitle: 'Settings, Themes & Language',
        overviewTipBody: 'Use [Settings] in the top bar to configure start page URL, theme (Light, Dark, Beige Warm, Dark Gold, System), and language.',
        browserTitle: 'Browser Features',
        browserItems: [
            {
                label: 'Multi-Tab · Address Bar · Bookmarks',
                body: 'Open multiple tabs with Back/Forward/Reload/Go/Paste & Go. Use the star icon in the address bar to bookmark pages and the left bookmark button to toggle the sidebar.'
            },
            {
                label: 'Auto Record',
                body: 'Arms audio detection, starts recording automatically when sound plays, saves MP3 on silence, and opens it in the editor.'
            },
            {
                label: 'Pick Element & Extract Page',
                body: 'Enable [Pick Element] and click any video, audio, or image element on the page to extract media (ESC to cancel). [Extract Page] scans the whole page at once.'
            },
            {
                label: 'iframes & Page Info',
                body: 'Open [iframes] to inspect embedded frames and extract their media. Click the Page Info (i) button to view and copy Referer and Cookie headers.'
            },
            {
                label: 'Screen Capture',
                body: 'Run [Full Page Capture (Scroll)] or [Area Capture (Drag)] to save an image and open it directly in the image editor.'
            },
            {
                label: 'Media Panel (Scan & Auto Detect)',
                body: 'Filter detected items by All/Video/Audio/Image, copy URLs, preview, or download. Click Refresh (↻) to rescan or the trash icon to clear the list.'
            }
        ],
        browserTipTitle: 'Extraction Tip',
        browserTipBody: 'Some sites block direct page extraction. Play the media briefly or combine Media Panel Refresh (↻), [Pick Element], and [iframes].',
        downloadsTitle: 'Downloads Features',
        downloadsItems: [
            {
                label: 'Direct URL & Format Slide Toggle',
                body: 'Paste YouTube, SNS, or direct media URLs, toggle between [Video (MP4)] and [Audio (MP3)], and start downloading.'
            },
            {
                label: 'Engine & Live Status',
                body: 'View download engine (Direct / Stream Extract), progress percentage, status (Queued, Completed, Canceled, Error), and destination path.'
            },
            {
                label: 'Batch Selection & Delete with File',
                body: 'Use [Select All / Deselect All] with [Delete Selected], [Delete All], or single delete. Enable [Also delete file] to move completed files to Trash.'
            },
            {
                label: 'Quick Actions on Completed Items',
                body: 'Open [Play / View], [Edit] in the editor tab, or [Open Folder] directly from each completed card.'
            }
        ],
        explorerTitle: 'File Explorer Features',
        explorerItems: [
            {
                label: 'Quick Access & Folder Tree',
                body: 'Jump to Downloads, Desktop, Documents, or Home, browse the folder tree, use [Up] or [Choose Folder], and drag the divider to resize.'
            },
            {
                label: 'Filters · Search · View Mode',
                body: 'Filter by All, Video, Audio, Image, or Folder, search by filename, refresh, and toggle between List and Grid views.'
            },
            {
                label: 'Open · Edit · Extract MP3 · Manage',
                body: 'Preview files with [Open / Play], click [Edit] to open in the editor, extract MP3 audio from videos, rename files, or move items to Trash.'
            }
        ],
        editorTitle: 'Editor Features (Audio/Video & Image)',
        editorItems: [
            {
                label: 'Multi-Tab · 3-Pane Picker · Drag & Drop',
                body: '[+ Audio/Video] and [+ Image] open a new tab with a centered 3-pane file picker (folder tree, file list, preview). You can also drag and drop files directly onto the editor.'
            },
            {
                label: 'Audio / Video Editing',
                body: 'Select waveform ranges to trim, delete segments, apply fade-in/out, shift pitch (semitones), adjust volume, play video smoothly in sync, and export MP3 or MP4.'
            },
            {
                label: 'Image Tools',
                body: 'Select/Move (V/M: Rect, Triangle, Circle, Line, Freehand), Magic Wand (W: tolerance + Del), Eraser (E: brush or selection), Pen (B), Shapes (U), Fill (G: tolerance), Crop (C), Rotate 90°, and Flip.'
            },
            {
                label: 'Text Layers & Shortcuts',
                body: 'Select Text (T) and click the canvas to create a new text layer automatically. Double-click a text layer to re-edit. Shortcuts: Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Cmd/Ctrl+X/C/V, Del, Esc.'
            },
            {
                label: 'Layers · RGBA Colors · Rust Adjustments & 30 Filters',
                body: 'Add, show/hide, reorder, delete, and merge layers; pick RGBA foreground/background colors; adjust Brightness, Contrast, Saturation, Abstract, Sharpness, and Tone Curves; apply 30 Rust photo filters permanently.'
            }
        ],
        editorTipTitle: 'State Preservation',
        editorTipBody: 'Switching to Browser, Downloads, or Explorer preserves all open editor tabs and unsaved edits.'
    },
    ja: {
        overviewLead: 'SnagMediaは内蔵ブラウザでのメディア抽出・画面キャプチャ・自動録音からダウンロード管理、ファイルエクスプローラー、マルチタブ編集(音声/動画/画像)まで備えた統合ツールです。',
        overviewCards: [
            {
                title: '1. ブラウザ＆抽出・キャプチャ',
                body: '要素指定抽出・ページ抽出・iframe解析・自動録音・スクロール/範囲キャプチャを行い、そのままエディターへ連携します。'
            },
            {
                title: '2. ダウンロード管理',
                body: '動画(MP4)/音声(MP3)スライド切替でURLを保存し、保存先確認・再生・編集・ファイル削除に対応します。'
            },
            {
                title: '3. ファイルエクスプローラー',
                body: 'フォルダツリーやクイックアクセスで動画・音声・画像を探し、再生・編集・MP3抽出を実行します。'
            },
            {
                title: '4. マルチタブエディター',
                body: '音声/動画の波形編集と、レイヤー・選択・テキスト・RGBA色・Rust製30種フィルターを備えた画像編集を複数タブで行えます。'
            }
        ],
        overviewTipTitle: '設定・テーマ・言語',
        overviewTipBody: '上部の[設定]からスタートページURL、テーマ(ライト/ダーク/ベージュウォーム/ダークゴールド/システム)、表示言語を変更できます。',
        browserTitle: 'ウェブブラウザ詳細機能',
        browserItems: [
            {
                label: 'マルチタブ・アドレスバー・ブックマーク',
                body: '複数タブで戻る/進む/更新/移動/貼り付け移動を利用できます。アドレスバー右の星(★)でブックマーク登録し、左ボタンでサイドバーを開閉します。'
            },
            {
                label: '自動録音',
                body: '音声待機中に音が検出されると自動で録音を開始し、無音が続くとMP3として保存してエディターを開きます。'
            },
            {
                label: '指定抽出＆ページ抽出',
                body: '[指定抽出]をオンにしてページ上の動画・音声・画像要素をクリックすると抽出します(ESCで解除)。[ページ抽出]はページ全体を一括抽出します。'
            },
            {
                label: 'iframe一覧＆ページ情報',
                body: '[iframe一覧]で埋め込みフレームと内部メディアを確認・抽出できます。ページ情報(i)でRefererとCookieを確認・コピーできます。'
            },
            {
                label: '画面キャプチャ',
                body: '[ページ全体キャプチャ(スクロール)]または[範囲選択キャプチャ(ドラッグ)]を実行すると画像保存後に画像エディターが開きます。'
            },
            {
                label: 'メディアパネル(スキャン・自動検出)',
                body: 'すべて/動画/音声/画像で絞り込み、URLコピー・再生・ダウンロードを行えます。更新(↻)で再スキャン、ゴミ箱アイコンで一覧を消去します。'
            }
        ],
        browserTipTitle: '抽出のヒント',
        browserTipBody: '一部サイトは直接のページ抽出に対応していません。メディアを再生するか、更新(↻)・[指定抽出]・[iframe一覧]を併用してください。',
        downloadsTitle: 'ダウンロード詳細機能',
        downloadsItems: [
            {
                label: 'URL直接ダウンロード＆形式スライド',
                body: 'YouTubeやSNS等のURLを貼り付け、[動画(MP4)] / [音声のみ(MP3)]のスライドトグルを選んでダウンロードします。'
            },
            {
                label: 'エンジン表示＆進行状況',
                body: '直接取得/ストリーム抽出の別、進捗率(%)、待機/完了/キャンセル/エラー状態、保存先パスを確認できます。'
            },
            {
                label: '選択管理＆ファイルも削除',
                body: '[すべて選択/解除]で項目を選び、[選択項目を削除]・[すべて削除]・個別削除を行います。[ファイルも削除]をオンにすると実ファイルもゴミ箱へ移動します。'
            },
            {
                label: '完了項目の操作',
                body: '完了カードから[再生/表示]・[編集](エディターを開く)・[フォルダを開く]をすぐ実行できます。'
            }
        ],
        explorerTitle: 'ファイルエクスプローラー詳細機能',
        explorerItems: [
            {
                label: 'クイックアクセス＆フォルダツリー',
                body: 'ダウンロード・デスクトップ・書類・ホームへ素早く移動し、フォルダツリーや[上へ]・[フォルダ選択]・境界ドラッグ幅調整を利用できます。'
            },
            {
                label: 'フィルター・検索・表示切替',
                body: '動画/音声/画像/フォルダの絞り込み、ファイル名検索、リスト/グリッド表示切替、更新に対応します。'
            },
            {
                label: '再生・編集・MP3抽出・管理',
                body: '[開く/再生]でプレビュー、[編集]でエディター起動、動画からのMP3音声抽出、名前変更、ゴミ箱への移動が可能です。'
            }
        ],
        editorTitle: 'エディター詳細機能 (音声/動画・画像)',
        editorItems: [
            {
                label: 'マルチタブ・ファイル選択画面・ドラッグ＆ドロップ',
                body: '[+ 音声/動画]・[+ 画像]で新タブと中央3ペインのファイル選択画面(フォルダツリー/ファイル一覧/プレビュー)が開きます。外部からのドラッグ＆ドロップにも対応します。'
            },
            {
                label: '音声 / 動画編集',
                body: '波形で範囲選択し、トリミング・区間削除・フェードイン/アウト・ピッチ調整(半音)・音量調整を行いMP3/MP4で保存します。動画も滑らかに再生されます。'
            },
            {
                label: '画像ツール',
                body: '選択/移動(V/M: 四角・三角・円・直線・自由選択)、自動選択(W: 許容値+Del削除)、消しゴム(E: ブラシ/選択消去)、ペン(B)、図形(U)、塗りつぶし(G)、切り抜き(C)、90°回転、反転に対応。'
            },
            {
                label: 'テキストレイヤー＆ショートカット',
                body: 'テキスト(T)でキャンバスをクリックすると新規テキストレイヤーが自動作成され、レイヤーのダブルクリックで再編集できます。Cmd/Ctrl+Z、Shift+Z、X/C/V、Del、Escに対応。'
            },
            {
                label: 'レイヤー・RGBA色・Rust色補正＆フィルター30種',
                body: 'レイヤー追加/表示切替/並べ替え/削除/統合、RGBA色選択、明るさ・コントラスト・彩度・Abstract・鮮明度・トーンカーブ補正、Rust製フィルター30種の永続適用が可能です。'
            }
        ],
        editorTipTitle: '作業状態の保持',
        editorTipBody: 'ブラウザ・ダウンロード・エクスプローラーへ移動して戻っても、開いている編集タブと作業内容はそのまま保持されます。'
    },
    es: {
        overviewLead: 'SnagMedia reúne navegador integrado, extracción de medios, captura de pantalla, grabación automática, gestor de descargas, explorador y editor multipestaña de audio/vídeo/imagen.',
        overviewCards: [
            {
                title: '1. Navegador y Captura',
                body: 'Extrae medios por elemento o página, inspecciona iframes, graba audio automáticamente y envía capturas completas o de área directo al editor.'
            },
            {
                title: '2. Descargas',
                body: 'Elige Vídeo (MP4) o Audio (MP3) con el selector deslizante, revisa rutas, reproduce, edita o borra archivos junto a la lista.'
            },
            {
                title: '3. Explorador de Archivos',
                body: 'Navega con Acceso rápido y árbol de carpetas, filtra o busca archivos, alterna Lista/Cuadrícula, edita o extrae MP3 de vídeos.'
            },
            {
                title: '4. Editor Multipestaña',
                body: 'Edita ondas de audio/vídeo e imágenes con capas, selección, texto, RGBA, curvas tonales y 30 filtros impulsados por Rust.'
            }
        ],
        overviewTipTitle: 'Ajustes, Temas e Idioma',
        overviewTipBody: 'En [Ajustes] puedes configurar la página de inicio, el tema (Claro, Oscuro, Beige cálido, Oro oscuro, Sistema) y el idioma.',
        browserTitle: 'Funciones del Navegador',
        browserItems: [
            {
                label: 'Pestañas · Barra de direcciones · Marcadores',
                body: 'Abre múltiples pestañas con Atrás/Adelante/Recargar/Ir/Pegar e ir. Guarda favoritos con la estrella (★) y abre el panel lateral con el botón de marcadores.'
            },
            {
                label: 'Auto Grabar',
                body: 'Espera audio en la pestaña, graba al detectar sonido, guarda en MP3 cuando hay silencio y lo abre en el editor.'
            },
            {
                label: 'Elegir elemento y Extraer página',
                body: 'Activa [Elegir elemento] y haz clic en cualquier vídeo, audio o imagen de la web para extraerlo (ESC cancela). [Extraer página] analiza toda la página.'
            },
            {
                label: 'Lista de iframes e Info de página',
                body: 'Abre [iframes] para ver marcos incrustados y extraer sus medios. El botón (i) muestra y copia Referer y Cookie.'
            },
            {
                label: 'Captura de pantalla',
                body: 'Ejecuta [Captura completa (Scroll)] o [Captura de área (Arrastrar)] para guardar la imagen y abrirla de inmediato en el editor.'
            },
            {
                label: 'Panel de Medios (Escaneo y Detección)',
                body: 'Filtra por Todo/Vídeo/Audio/Imagen, copia URLs, previsualiza o descarga. Pulsa Actualizar (↻) para reescanear o la papelera para vaciar.'
            }
        ],
        browserTipTitle: 'Consejo de extracción',
        browserTipBody: 'Si una web bloquea la extracción directa, reproduce el medio brevemente o combina Actualizar (↻), [Elegir elemento] e [iframes].',
        downloadsTitle: 'Funciones de Descargas',
        downloadsItems: [
            {
                label: 'URL directa y Selector deslizante',
                body: 'Pega enlaces de YouTube, redes o medios directos, desliza entre [Vídeo (MP4)] y [Solo audio (MP3)] e inicia la descarga.'
            },
            {
                label: 'Motor y Estado en vivo',
                body: 'Muestra el motor (Directo / Extractor), porcentaje, estado (En cola, Completado, Cancelado, Error) y ruta de guardado.'
            },
            {
                label: 'Selección múltiple y Borrar archivo',
                body: 'Usa [Seleccionar todo / Deseleccionar] con [Borrar seleccionados], [Borrar todo] o borrado individual. Marca [Borrar archivo también] para enviarlo a la papelera.'
            },
            {
                label: 'Acciones rápidas al completar',
                body: 'Desde cada tarjeta completada puedes [Reproducir / Ver], [Editar] en el editor o [Abrir carpeta].'
            }
        ],
        explorerTitle: 'Funciones del Explorador',
        explorerItems: [
            {
                label: 'Acceso rápido y Árbol de carpetas',
                body: 'Ve a Descargas, Escritorio, Documentos o Inicio, explora el árbol, usa [Subir] o [Elegir carpeta] y ajusta el ancho arrastrando el divisor.'
            },
            {
                label: 'Filtros · Búsqueda · Vista',
                body: 'Filtra por Vídeo, Audio, Imagen o Carpeta, busca por nombre, actualiza y alterna entre vista Lista y Cuadrícula.'
            },
            {
                label: 'Abrir · Editar · Extraer MP3 · Gestionar',
                body: 'Previsualiza con [Abrir / Reproducir], abre en el editor con [Editar], extrae audio MP3 de vídeos, renombra o envía a la papelera.'
            }
        ],
        editorTitle: 'Funciones del Editor (Audio/Vídeo e Imagen)',
        editorItems: [
            {
                label: 'Multipestaña · Selector 3 paneles · Arrastrar y soltar',
                body: '[+ Audio/Vídeo] y [+ Imagen] abren una pestaña con un selector central de 3 paneles (carpetas, archivos, vista previa). También puedes arrastrar archivos al editor.'
            },
            {
                label: 'Edición de Audio / Vídeo',
                body: 'Selecciona rangos en la onda para recortar, eliminar tramos, aplicar fundidos, ajustar tono (semitonos) y volumen, reproducir vídeo fluido y exportar MP3 o MP4.'
            },
            {
                label: 'Herramientas de Imagen',
                body: 'Selección/Mover (V/M: Rectángulo, Triángulo, Círculo, Línea, Libre), Selección automática (W: tolerancia + Del), Borrador (E: pincel o selección), Lápiz (B), Formas (U), Relleno (G), Recorte (C), Rotar 90° y Voltear.'
            },
            {
                label: 'Capas de Texto y Atajos',
                body: 'Con Texto (T), haz clic en el lienzo para crear una capa de texto automática; haz doble clic en la capa para editarla. Atajos: Cmd/Ctrl+Z, Shift+Z, X/C/V, Del, Esc.'
            },
            {
                label: 'Capas · Color RGBA · Ajustes y 30 Filtros Rust',
                body: 'Añade, oculta, reordena, elimina o fusiona capas; elige colores RGBA; ajusta Brillo, Contraste, Saturación, Abstracto, Nitidez y Curvas; aplica 30 filtros Rust de forma permanente.'
            }
        ],
        editorTipTitle: 'Conservación del trabajo',
        editorTipBody: 'Al cambiar entre Navegador, Descargas o Explorador, todas las pestañas y cambios del editor permanecen intactos.'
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
