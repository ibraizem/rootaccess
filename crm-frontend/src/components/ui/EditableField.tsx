import React from 'react';
import { Check, X, Edit2 } from 'lucide-react';
import { cn } from '../../lib/utils';

interface EditableFieldProps {
    label: React.ReactNode;
    value: string;
    field: string;
    onSave: (field: string, value: string) => Promise<void>;
    type?: string;
    placeholder?: string;
    options?: { label: string; value: string }[];
}

export const EditableField: React.FC<EditableFieldProps> = ({
    label,
    value,
    field,
    onSave,
    type = 'text',
    placeholder,
    options
}) => {
    const [isEditing, setIsEditing] = React.useState(false);
    const [currentValue, setCurrentValue] = React.useState(value);
    const [isSaving, setIsSaving] = React.useState(false);

    React.useEffect(() => {
        setCurrentValue(value);
    }, [value]);

    const handleSave = async () => {
        if (currentValue === value) {
            setIsEditing(false);
            return;
        }
        setIsSaving(true);
        try {
            await onSave(field, currentValue);
            setIsEditing(false);
        } catch (error) {
            console.error("Save failed", error);
            setCurrentValue(value);
        } finally {
            setIsSaving(false);
        }
    };

    const handleCancel = () => {
        setCurrentValue(value);
        setIsEditing(false);
    };

    if (isEditing) {
        return (
            <div className="flex flex-col gap-2 w-full animate-in fade-in zoom-in-95 duration-200 bg-slate-50 p-3 rounded-xl border border-blue-200">
                <span className="text-[9px] font-bold uppercase text-blue-600 tracking-wider leading-tight whitespace-normal">
                    {label}
                </span>
                <div className="flex gap-2 items-center">
                    {type === 'select' && options ? (
                        <select
                            autoFocus
                            value={currentValue}
                            onChange={(e) => setCurrentValue(e.target.value)}
                            onBlur={(e) => {
                                // Prevent saving if clicking on buttons
                                if (!e.relatedTarget) handleSave();
                            }}
                            disabled={isSaving}
                            className="flex-1 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-900 outline-none py-1.5 px-2 transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
                        >
                            <option value="">Sélectionner...</option>
                            {options.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    ) : type === 'textarea' ? (
                        <textarea
                            autoFocus
                            value={currentValue}
                            onChange={(e) => setCurrentValue(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSave();
                                if (e.key === 'Escape') handleCancel();
                            }}
                            disabled={isSaving}
                            placeholder={placeholder}
                            className="flex-1 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-900 outline-none py-2 px-3 transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 min-h-[80px] resize-y"
                        />
                    ) : (
                        <input
                            autoFocus
                            type={type}
                            value={currentValue}
                            onChange={(e) => setCurrentValue(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSave();
                                if (e.key === 'Escape') handleCancel();
                            }}
                            disabled={isSaving}
                            placeholder={placeholder}
                            className="flex-1 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-900 outline-none py-1.5 px-3 transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
                        />
                    )}
                    <div className="flex items-center gap-1">
                        <button
                            onMouseDown={(e) => e.preventDefault()} // Prevent blur
                            onClick={handleSave}
                            disabled={isSaving}
                            className="p-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
                            title="Valider"
                        >
                            <Check size={14} />
                        </button>
                        <button
                            onMouseDown={(e) => e.preventDefault()} // Prevent blur
                            onClick={handleCancel}
                            disabled={isSaving}
                            className="p-1.5 bg-slate-200 text-slate-600 rounded-lg hover:bg-slate-300 transition-colors"
                            title="Annuler"
                        >
                            <X size={14} />
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div
            onClick={() => setIsEditing(true)}
            className="flex flex-col items-start gap-1 p-3 rounded-xl bg-slate-50/50 hover:bg-slate-100/80 border border-slate-100 hover:border-slate-200 cursor-pointer transition-all group w-full relative"
        >
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest group-hover:text-blue-600 transition-colors leading-tight whitespace-normal break-words w-full">
                {label}
            </span>
            <div className="flex items-center justify-between w-full gap-2">
                <span className="text-sm text-slate-800 font-bold break-words flex-1 min-w-0">
                    {type === 'select' && options
                        ? options.find((o) => o.value === value)?.label || value || '-'
                        : value || '-'}
                </span>
                <Edit2 size={10} className="text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </div>
        </div>
    );
};
