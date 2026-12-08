import type { AppSettings } from '@shared/types';
import type { AppMessages } from '../i18n';
interface SettingsDialogProps {
    open: boolean;
    settings: AppSettings;
    t: AppMessages;
    onSave: (next: AppSettings) => Promise<void> | void;
    onClose: () => void;
}
export default function SettingsDialog({ open, settings, t, onSave, onClose }: SettingsDialogProps): import("react").JSX.Element;
export {};
