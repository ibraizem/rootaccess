import React from 'react';
import { Badge } from './Badge';
import {
    CheckCircle2,
    Clock,
    XCircle,
    AlertCircle,
    PlayCircle,
    FileText,
    Ban,
    PauseCircle
} from 'lucide-react';
import { TaskStatus, SLAStatus, InvoiceStatus } from '../../types';
import { LeadStatus, CampaignStatus } from '../../services/api';

type AnyStatus = TaskStatus | SLAStatus | InvoiceStatus | LeadStatus | CampaignStatus | string;

interface StatusBadgeProps {
    status: AnyStatus;
    className?: string;
    showIcon?: boolean;
    size?: 'sm' | 'md' | 'lg';
}

const statusConfig: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'info'; icon?: React.ElementType }> = {
    // TASKS / UR
    'PENDING': { label: 'En Attente', variant: 'secondary', icon: Clock },
    'IN_PROGRESS': { label: 'En Cours', variant: 'info', icon: PlayCircle },
    'COMPLETED': { label: 'Terminé', variant: 'info', icon: CheckCircle2 },
    'VALIDATED': { label: 'Validé', variant: 'success', icon: CheckCircle2 },
    'REJECTED': { label: 'Rejeté', variant: 'destructive', icon: XCircle },
    'CANCELLED': { label: 'Annulé', variant: 'outline', icon: Ban },
    'OVERDUE': { label: 'En Retard', variant: 'destructive', icon: AlertCircle },

    // SLA
    'OK': { label: 'SLA OK', variant: 'success', icon: CheckCircle2 },
    'KO': { label: 'SLA KO', variant: 'destructive', icon: AlertCircle },

    // INVOICES
    'DRAFT': { label: 'Brouillon', variant: 'secondary', icon: FileText },
    'SENT': { label: 'Envoyée', variant: 'warning', icon: PlayCircle },
    'PAID': { label: 'Payée', variant: 'success', icon: CheckCircle2 },

    // LEADS
    'NEW': { label: 'Nouveau', variant: 'info', icon: PlayCircle },
    'CONTACTED': { label: 'Contacté', variant: 'warning', icon: Clock },
    'QUALIFIED': { label: 'Qualifié', variant: 'success', icon: CheckCircle2 },
    'CONVERTED': { label: 'Converti', variant: 'success', icon: CheckCircle2 },
    'LOST': { label: 'Perdu', variant: 'destructive', icon: XCircle },

    // CAMPAIGNS
    'ACTIVE': { label: 'Active', variant: 'success', icon: PlayCircle },
    'PAUSED': { label: 'En Pause', variant: 'warning', icon: PauseCircle },
    'ARCHIVED': { label: 'Archivée', variant: 'secondary', icon: FileText },
    'DRAFT_CAMPAIGN': { label: 'Brouillon', variant: 'secondary', icon: FileText }, // Custom mapping if needed
};

// Default fallback
const defaultConfig = { label: 'Inconnu', variant: 'secondary' as const, icon: AlertCircle };

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, className, showIcon = true, size = 'sm' }) => {
    const config = statusConfig[status as string] || { ...defaultConfig, label: status as string };
    const Icon = config.icon;

    // Map internal variants to Badge variants
    // Note: Badge only has default, secondary, destructive, outline. We need to style success/warning manually or extend Badge.
    // For now, extending usage via className

    let colorClasses = '';

    switch (config.variant) {
        case 'success':
            colorClasses = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/50';
            break;
        case 'warning':
            colorClasses = 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-900/50';
            break;
        case 'info':
            colorClasses = 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-900/50';
            break;
        case 'destructive':
            // Ensure destructive matches design system (red)
            break;
        default:
            break;
    }

    const sizeClasses = {
        sm: 'text-[10px] px-2 py-0.5',
        md: 'text-xs px-2.5 py-0.5',
        lg: 'text-sm px-3 py-1',
    };

    return (
        <Badge
            variant={config.variant === 'destructive' ? 'destructive' : config.variant === 'secondary' ? 'secondary' : 'outline'} // Use outline as base for custom colors
            className={`${sizeClasses[size]} ${colorClasses} ${className} border`}
        >
            {showIcon && Icon && <Icon size={size === 'sm' ? 12 : 14} className="mr-1.5" />}
            {config.label}
        </Badge>
    );
};
