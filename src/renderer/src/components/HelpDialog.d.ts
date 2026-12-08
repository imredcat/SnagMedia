import type { AppMessages, Locale } from '../i18n';
interface HelpDialogProps {
    open: boolean;
    version?: string;
    locale: Locale;
    t: AppMessages;
    onClose: () => void;
}
export default function HelpDialog({ open, version, locale, t, onClose }: HelpDialogProps): import("react").JSX.Element;
export {};
