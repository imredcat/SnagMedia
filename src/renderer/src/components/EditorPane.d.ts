import type { AppMessages } from '../i18n';
export type EditorTabKind = 'audio' | 'image';
export interface EditorTabItem {
    id: string;
    kind: EditorTabKind;
    filePath: string | null;
    title: string;
}
export default function EditorPane({ tabs, activeTabId, t, onSelectTab, onCloseTab, onAddTab, onUpdateTabFile }: {
    tabs: EditorTabItem[];
    activeTabId: string | null;
    t: AppMessages;
    onSelectTab: (tabId: string) => void;
    onCloseTab: (tabId: string) => void;
    onAddTab: (kind: EditorTabKind) => void;
    onUpdateTabFile: (tabId: string, filePath: string | null) => void;
}): import("react").JSX.Element;
