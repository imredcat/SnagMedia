import type { AppSettings } from '@shared/types';
interface SettingsDialogProps {
    open: boolean;
    settings: AppSettings;
    onSave: (next: AppSettings) => Promise<void> | void;
    onClose: () => void;
}
export default function SettingsDialog({ open, settings, onSave, onClose }: SettingsDialogProps): import("react").JSX.Element;
export {};
