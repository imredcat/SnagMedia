import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Settings, X } from 'lucide-react';
const THEME_OPTIONS = [
    {
        id: 'light',
        name: '밝은 테마',
        desc: '깔끔한 라이트 모드',
        bg: '#f6f7f9',
        accent: '#2563eb'
    },
    {
        id: 'dark',
        name: '어두운 테마',
        desc: '기본 다크 모드',
        bg: '#0f1117',
        accent: '#4f8cff'
    },
    {
        id: 'beige-warm',
        name: '베이지웜 테마',
        desc: '눈이 편안한 웜 베이지',
        bg: '#f5efe6',
        accent: '#b45309'
    },
    {
        id: 'dark-gold',
        name: '다크 골드 테마',
        desc: 'ToolsInbox 다크 + 골드',
        bg: '#121210',
        accent: '#c9a227'
    },
    {
        id: 'system',
        name: '시스템 테마',
        desc: 'OS 설정에 따라 자동 전환',
        bg: 'linear-gradient(135deg, #f6f7f9 50%, #0f1117 50%)',
        accent: '#4f8cff'
    }
];
export default function SettingsDialog({ open, settings, onSave, onClose }) {
    const dialogRef = useRef(null);
    const [startPage, setStartPage] = useState(settings.startPage);
    const [theme, setTheme] = useState(settings.theme);
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        if (open) {
            setStartPage(settings.startPage);
            setTheme(settings.theme);
        }
    }, [open, settings.startPage, settings.theme]);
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
    // Fallback light-dismiss for runtimes without native <dialog closedby="any">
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
    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await onSave({
                startPage: startPage.trim() || 'https://www.google.com',
                theme
            });
            onClose();
        }
        finally {
            setSaving(false);
        }
    };
    return (_jsx("dialog", { ref: dialogRef, className: "settings-dialog", "aria-labelledby": "settings-dialog-title", ...{ closedby: 'any' }, onCancel: (e) => {
            e.preventDefault();
            onClose();
        }, children: _jsxs("form", { className: "settings-dialog-box", onSubmit: handleSubmit, children: [_jsxs("header", { className: "settings-dialog-header", children: [_jsxs("h1", { id: "settings-dialog-title", className: "settings-dialog-title", children: [_jsx(Settings, { size: 16, "aria-hidden": "true" }), _jsx("span", { children: "\uC124\uC815" })] }), _jsx("button", { type: "button", className: "icon-btn", onClick: onClose, "aria-label": "\uC124\uC815 \uCC3D \uB2EB\uAE30", children: _jsx(X, { size: 14, "aria-hidden": "true" }) })] }), _jsxs("div", { className: "settings-dialog-body", children: [_jsxs("div", { className: "settings-field", children: [_jsx("label", { htmlFor: "settings-start-page", className: "settings-label", children: "\uC2DC\uC791 \uD398\uC774\uC9C0" }), _jsx("input", { id: "settings-start-page", type: "text", className: "settings-input", value: startPage, onChange: (e) => setStartPage(e.target.value), placeholder: "https://www.google.com" }), _jsx("span", { className: "settings-hint", children: "\uC571 \uC2E4\uD589 \uC2DC \uB610\uB294 \uC0C8 \uD0ED\uC744 \uC5F4 \uB54C \uC6F9 \uBE0C\uB77C\uC6B0\uC800\uC5D0 \uD45C\uC2DC\uB418\uB294 URL\uC785\uB2C8\uB2E4." })] }), _jsxs("div", { className: "settings-field", children: [_jsx("span", { className: "settings-label", children: "\uD14C\uB9C8" }), _jsx("div", { className: "settings-theme-grid", role: "radiogroup", "aria-label": "\uD14C\uB9C8 \uC120\uD0DD", children: THEME_OPTIONS.map((opt) => {
                                        const selected = theme === opt.id;
                                        return (_jsxs("button", { type: "button", role: "radio", "aria-checked": selected, className: `settings-theme-card ${selected ? 'active' : ''}`, onClick: () => setTheme(opt.id), children: [_jsx("span", { className: "settings-theme-swatch", style: { background: opt.bg }, "aria-hidden": "true", children: _jsx("span", { className: "settings-theme-swatch-accent", style: { background: opt.accent } }) }), _jsxs("span", { className: "settings-theme-info", children: [_jsx("span", { className: "settings-theme-name", children: opt.name }), _jsx("span", { className: "settings-theme-desc", children: opt.desc })] })] }, opt.id));
                                    }) })] })] }), _jsxs("footer", { className: "settings-dialog-footer", children: [_jsx("button", { type: "button", className: "text-btn", onClick: onClose, children: "\uCDE8\uC18C" }), _jsx("button", { type: "submit", className: "text-btn settings-save-btn", disabled: saving, children: saving ? '저장 중...' : '저장' })] })] }) }));
}
