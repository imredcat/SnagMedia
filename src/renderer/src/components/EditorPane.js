import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Music, Plus, X } from 'lucide-react';
import AudioEditorPane from './AudioEditorPane';
import FilePickerModal from './FilePickerModal';
import ImageEditorPane from './ImageEditorPane';
const IMAGE_DROP_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg']);
const MEDIA_DROP_EXTS = new Set([
    'mp3', 'm4a', 'wav', 'aac', 'ogg', 'flac', 'opus',
    'mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v'
]);
function classifyDroppedKind(path) {
    const ext = path.split('.').pop()?.toLowerCase() ?? '';
    if (IMAGE_DROP_EXTS.has(ext))
        return 'image';
    if (MEDIA_DROP_EXTS.has(ext))
        return 'audio';
    return null;
}
export default function EditorPane({ tabs, activeTabId, t, onSelectTab, onCloseTab, onAddTab, onUpdateTabFile, onOpenDroppedFile }) {
    const [pickerTarget, setPickerTarget] = useState(null);
    const [isDragOver, setIsDragOver] = useState(false);
    const prevTabIdsRef = useRef(new Set(tabs.map((tab) => tab.id)));
    useEffect(() => {
        const prevIds = prevTabIdsRef.current;
        const newlyAddedEmpty = tabs.find((tab) => !prevIds.has(tab.id) && !tab.filePath);
        prevTabIdsRef.current = new Set(tabs.map((tab) => tab.id));
        if (newlyAddedEmpty) {
            setPickerTarget({
                tabId: newlyAddedEmpty.id,
                mode: newlyAddedEmpty.kind === 'image' ? 'image' : 'media'
            });
        }
    }, [tabs]);
    const handleDropFiles = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        let droppedPath = e.dataTransfer.getData('text/snagmedia-path');
        if (!droppedPath && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const f = e.dataTransfer.files[0];
            try {
                droppedPath = window.snagmedia.getPathForFile(f);
            }
            catch {
                droppedPath = f.path ?? '';
            }
        }
        if (!droppedPath)
            return;
        const kind = classifyDroppedKind(droppedPath);
        if (!kind)
            return;
        setPickerTarget(null);
        const activeTab = tabs.find((tab) => tab.id === activeTabId);
        if (activeTab && !activeTab.filePath && activeTab.kind === kind) {
            onUpdateTabFile(activeTab.id, droppedPath);
        }
        else if (onOpenDroppedFile) {
            onOpenDroppedFile(kind, droppedPath);
        }
        else if (activeTab) {
            onUpdateTabFile(activeTab.id, droppedPath);
        }
    };
    return (_jsxs("section", { className: `editor-container ${isDragOver ? 'is-drag-over' : ''}`, onDragOver: (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!isDragOver)
                setIsDragOver(true);
        }, onDragLeave: (e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) {
                setIsDragOver(false);
            }
        }, onDrop: handleDropFiles, children: [_jsxs("div", { className: "browser-tabbar editor-tabbar", children: [_jsx("div", { className: "browser-tabs", role: "tablist", "aria-label": t.editor.tabsAria, children: tabs.map((tab) => {
                            const isActive = tab.id === activeTabId;
                            return (_jsxs("div", { className: `browser-tab-item ${isActive ? 'is-active' : ''}`, children: [_jsxs("button", { type: "button", role: "tab", "aria-selected": isActive, className: "browser-tab", onClick: () => onSelectTab(tab.id), title: tab.filePath ?? tab.title, children: [_jsx("span", { className: "browser-tab-indicator", "aria-hidden": "true" }), tab.kind === 'image' ? (_jsx(ImageIcon, { size: 13, "aria-hidden": "true" })) : (_jsx(Music, { size: 13, "aria-hidden": "true" })), _jsx("span", { className: "browser-tab-title", children: tab.title })] }), _jsx("button", { type: "button", className: "browser-tab-close", onClick: () => onCloseTab(tab.id), "aria-label": t.editor.closeTabAria(tab.title), title: t.editor.closeTabTitle, children: _jsx(X, { size: 12, "aria-hidden": "true" }) })] }, tab.id));
                        }) }), _jsxs("div", { className: "editor-tabbar-actions", children: [_jsxs("button", { type: "button", className: "text-btn", onClick: () => onAddTab('audio'), children: [_jsx(Plus, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.editor.audioTab })] }), _jsxs("button", { type: "button", className: "text-btn", onClick: () => onAddTab('image'), children: [_jsx(Plus, { size: 13, "aria-hidden": "true" }), _jsx("span", { children: t.editor.imageTab })] })] })] }), _jsx("div", { className: "editor-subtab-body", children: tabs.length === 0 ? (_jsxs("div", { className: "empty-state editor-empty-state", children: [_jsx("p", { children: t.editor.noTabs }), _jsxs("div", { className: "editor-empty-actions", children: [_jsxs("button", { type: "button", className: "text-btn", onClick: () => onAddTab('audio'), children: [_jsx(Music, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: t.editor.openNewAudio })] }), _jsxs("button", { type: "button", className: "text-btn", onClick: () => onAddTab('image'), children: [_jsx(ImageIcon, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: t.editor.openNewImage })] })] })] })) : (tabs.map((tab) => (_jsx("div", { className: tab.id === activeTabId ? 'pane-visible' : 'pane-hidden', children: tab.kind === 'audio' ? (_jsx(AudioEditorPane, { filePath: tab.filePath, t: t, onSelectFilePath: (nextPath) => onUpdateTabFile(tab.id, nextPath), onRequestPickFile: () => setPickerTarget({ tabId: tab.id, mode: 'media' }) })) : (_jsx(ImageEditorPane, { filePath: tab.filePath, t: t, onSelectFilePath: (nextPath) => onUpdateTabFile(tab.id, nextPath), onRequestPickFile: () => setPickerTarget({ tabId: tab.id, mode: 'image' }) })) }, tab.id)))) }), _jsx(FilePickerModal, { isOpen: Boolean(pickerTarget), mode: pickerTarget?.mode ?? 'media', t: t, onClose: () => setPickerTarget(null), onSelect: (selectedPath) => {
                    if (pickerTarget) {
                        onUpdateTabFile(pickerTarget.tabId, selectedPath);
                    }
                    setPickerTarget(null);
                } })] }));
}
