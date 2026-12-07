interface HelpDialogProps {
    open: boolean;
    version?: string;
    onClose: () => void;
}
export default function HelpDialog({ open, version, onClose }: HelpDialogProps): import("react").JSX.Element;
export {};
