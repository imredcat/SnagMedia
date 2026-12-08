import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Settings, X } from 'lucide-react';
const THEME_META = [
    { id: 'light', bg: '#f6f7f9', accent: '#2563eb' },
    { id: 'dark', bg: '#0f1117', accent: '#4f8cff' },
    { id: 'beige-warm', bg: '#f5efe6', accent: '#b45309' },
    { id: 'dark-gold', bg: '#121210', accent: '#c9a227' },
    { id: 'system', bg: 'linear-gradient(135deg, #f6f7f9 50%, #0f1117 50%)', accent: '#4f8cff' }
];
const LANGUAGE_OPTIONS = ['system', 'ko', 'en', 'ja', 'es'];
export default function SettingsDialog({ open, settings, t, onSave, onClose }) {
    const dialogRef = useRef(null);
    const [startPage, setStartPage] = useState(settings.startPage);
    const [theme, setTheme] = useState(settings.theme);
    const [language, setLanguage] = useState(settings.language ?? 'system');
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        if (open) {
            setStartPage(settings.startPage);
            setTheme(settings.theme);
            setLanguage(settings.language ?? 'system');
        }
    }, [open, settings.startPage, settings.theme, settings.language]);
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
    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await onSave({
                startPage: startPage.trim() || 'https://www.google.com',
                theme,
                language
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
        }, children: _jsxs("form", { className: "settings-dialog-box", onSubmit: handleSubmit, children: [_jsxs("header", { className: "settings-dialog-header", children: [_jsxs("h1", { id: "settings-dialog-title", className: "settings-dialog-title", children: [_jsx(Settings, { size: 16, "aria-hidden": "true" }), _jsx("span", { children: t.settings.title })] }), _jsx("button", { type: "button", className: "icon-btn", onClick: onClose, "aria-label": t.settings.cancel, children: _jsx(X, { size: 14, "aria-hidden": "true" }) })] }), _jsxs("div", { className: "settings-dialog-body", children: [_jsxs("div", { className: "settings-field", children: [_jsx("label", { htmlFor: "settings-start-page", className: "settings-label", children: t.settings.startPage }), _jsx("input", { id: "settings-start-page", type: "text", className: "settings-input", value: startPage, onChange: (e) => setStartPage(e.target.value), placeholder: "https://www.google.com" }), _jsx("span", { className: "settings-hint", children: t.settings.startPageHint })] }), _jsxs("div", { className: "settings-field", children: [_jsx("label", { htmlFor: "settings-language", className: "settings-label", children: t.settings.language }), _jsx("select", { id: "settings-language", className: "settings-input", value: language, onChange: (e) => setLanguage(e.target.value), children: LANGUAGE_OPTIONS.map((lang) => (_jsx("option", { value: lang, children: t.settings.languages[lang] }, lang))) }), _jsx("span", { className: "settings-hint", children: t.settings.languageHint })] }), _jsxs("div", { className: "settings-field", children: [_jsx("span", { className: "settings-label", children: t.settings.theme }), _jsx("div", { className: "settings-theme-grid", role: "radiogroup", "aria-label": t.settings.theme, children: THEME_META.map((opt) => {
                                        const selected = theme === opt.id;
                                        const copy = t.settings.themes[opt.id];
                                        return (_jsxs("button", { type: "button", role: "radio", "aria-checked": selected, className: `settings-theme-card ${selected ? 'active' : ''}`, onClick: () => setTheme(opt.id), children: [_jsx("span", { className: "settings-theme-swatch", style: { background: opt.bg }, "aria-hidden": "true", children: _jsx("span", { className: "settings-theme-swatch-accent", style: { background: opt.accent } }) }), _jsxs("span", { className: "settings-theme-info", children: [_jsx("span", { className: "settings-theme-name", children: copy.name }), _jsx("span", { className: "settings-theme-desc", children: copy.desc })] })] }, opt.id));
                                    }) })] })] }), _jsxs("footer", { className: "settings-dialog-footer", children: [_jsx("button", { type: "button", className: "text-btn", onClick: onClose, children: t.settings.cancel }), _jsx("button", { type: "submit", className: "text-btn settings-save-btn", disabled: saving, children: saving ? t.settings.saving : t.settings.save })] })] }) }));
}
