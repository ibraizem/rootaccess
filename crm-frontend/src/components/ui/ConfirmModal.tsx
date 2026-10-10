import React from 'react';
import { AlertTriangle, Trash2, Info } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';

export interface ConfirmModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    extraActionText?: string;
    onExtraAction?: () => void;
    variant?: 'danger' | 'warning' | 'info';
    isLoading?: boolean;
}

const variantStyles = {
    danger: {
        icon: Trash2,
        iconBg: 'bg-red-100 dark:bg-red-900/30',
        iconColor: 'text-red-600 dark:text-red-400',
        buttonVariant: 'danger' as const,
    },
    warning: {
        icon: AlertTriangle,
        iconBg: 'bg-amber-100 dark:bg-amber-900/30',
        iconColor: 'text-amber-600 dark:text-amber-400',
        buttonVariant: 'primary' as const,
    },
    info: {
        icon: Info,
        iconBg: 'bg-blue-100 dark:bg-blue-900/30',
        iconColor: 'text-blue-600 dark:text-blue-400',
        buttonVariant: 'primary' as const,
    },
};

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    confirmText = 'Confirmer',
    cancelText = 'Annuler',
    extraActionText,
    onExtraAction,
    variant = 'danger',
    isLoading = false,
}) => {
    const styles = variantStyles[variant];
    const Icon = styles.icon;

    const handleConfirm = () => {
        onConfirm();
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="max-w-sm">
            <div className="flex flex-col items-center text-center">
                <div className={`p-4 rounded-full ${styles.iconBg} mb-4`}>
                    <Icon size={32} className={styles.iconColor} />
                </div>
                <p className="text-slate-600 dark:text-slate-400 mb-6">
                    {message}
                </p>
                <div className="flex flex-col gap-2 w-full">
                    <div className="flex gap-3 w-full">
                        <Button
                            variant="secondary"
                            className="flex-1 text-[11px] font-black uppercase"
                            onClick={onClose}
                            disabled={isLoading}
                        >
                            {cancelText}
                        </Button>
                        <Button
                            variant={styles.buttonVariant}
                            className="flex-1 text-[11px] font-black uppercase"
                            onClick={handleConfirm}
                            disabled={isLoading}
                        >
                            {isLoading ? (
                                <div className="flex items-center gap-2">
                                    <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent" />
                                    <span>...</span>
                                </div>
                            ) : (
                                confirmText
                            )}
                        </Button>
                    </div>
                    {extraActionText && onExtraAction && (
                        <Button
                            variant="ghost"
                            className="w-full text-[10px] font-bold text-slate-500 hover:text-primary-600 hover:bg-primary-50 border border-transparent hover:border-primary-100 transition-all"
                            onClick={() => {
                                onExtraAction();
                                onClose();
                            }}
                            disabled={isLoading}
                        >
                            {extraActionText}
                        </Button>
                    )}
                </div>
            </div>
        </Modal>
    );
};
