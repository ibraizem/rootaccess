import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Plus, Trash2, Check } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { solarApi, SolarAssumptions } from '../../services/solar-api';

interface PowerTier {
    max_kwc: number;
    value: number;
}

// Scalars exposed as labeled number inputs, with the i18n key used for the label.
const SCALAR_FIELDS: { key: string; labelKey: string; step: number }[] = [
    { key: 'elec_buy_price_eur_kwh', labelKey: 'solar.settings.elecPrice', step: 0.01 },
    { key: 'self_consumption_ratio', labelKey: 'solar.settings.selfConsumption', step: 0.05 },
    { key: 'horizon_years', labelKey: 'solar.settings.horizon', step: 1 },
    { key: 'elec_inflation_pct', labelKey: 'solar.settings.elecInflation', step: 0.001 },
    { key: 'panel_degradation_pct_year', labelKey: 'solar.settings.panelDegradation', step: 0.001 },
    { key: 'discount_rate_pct', labelKey: 'solar.settings.discountRate', step: 0.001 },
    { key: 'exploitable_factor', labelKey: 'solar.settings.exploitableFactor', step: 0.01 },
    { key: 'kwc_per_m2', labelKey: 'solar.settings.kwcPerM2', step: 0.01 },
    { key: 'grid_factor_kg_per_kwh', labelKey: 'solar.settings.gridFactor', step: 0.001 },
    { key: 'system_loss_pct', labelKey: 'solar.settings.systemLoss', step: 0.5 },
];

// Per-power-tier array fields, each an array of { max_kwc, value }.
const TIER_FIELDS: { key: string; labelKey: string }[] = [
    { key: 'capex_eur_per_kwc', labelKey: 'solar.settings.capex' },
    { key: 'oa_resale_tariff_eur_kwh', labelKey: 'solar.settings.oaTariff' },
    { key: 'prime_autoconso_eur_per_kwc', labelKey: 'solar.settings.prime' },
    { key: 'tva_pct_by_power', labelKey: 'solar.settings.tva' },
];

const numOr0 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const asTiers = (v: unknown): PowerTier[] =>
    Array.isArray(v)
        ? v.map((t) => ({ max_kwc: numOr0((t as PowerTier)?.max_kwc), value: numOr0((t as PowerTier)?.value) }))
        : [];

export default function SolarSettings() {
    const { t } = useTranslation();
    const { success, error } = useToast();
    const [a, setA] = useState<SolarAssumptions | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        let alive = true;
        solarApi
            .getConfig()
            .then((r) => {
                if (alive) setA(r.assumptions);
            })
            .catch(() => {
                if (alive) setLoadError(true);
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, []);

    const setScalar = (key: string, value: number) => {
        setA((prev) => (prev ? { ...prev, [key]: value } : prev));
        setSaved(false);
    };

    const setTiers = (key: string, tiers: PowerTier[]) => {
        setA((prev) => (prev ? { ...prev, [key]: tiers } : prev));
        setSaved(false);
    };

    const save = async () => {
        if (!a) return;
        setSaving(true);
        try {
            const r = await solarApi.putConfig(a);
            setA(r.assumptions);
            setSaved(true);
            success(t('solar.settings.saved'));
        } catch {
            error(t('solar.settings.error'));
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500">
                <Loader2 className="animate-spin" size={16} /> {t('solar.settings.loading')}
            </div>
        );
    }

    if (loadError || !a) {
        return (
            <div className="p-12 text-center text-sm text-red-500">{t('solar.settings.error')}</div>
        );
    }

    return (
        <div className="space-y-4 animate-fadeIn">
            <Card>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 transition-colors uppercase tracking-wider">
                    {t('solar.settings.scalarsSection')}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {SCALAR_FIELDS.map((f) => (
                        <Input
                            key={f.key}
                            type="number"
                            step={f.step}
                            label={t(f.labelKey)}
                            value={numOr0(a[f.key])}
                            onChange={(e) => setScalar(f.key, parseFloat(e.target.value) || 0)}
                        />
                    ))}
                </div>
            </Card>

            <Card>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 transition-colors uppercase tracking-wider">
                    {t('solar.settings.tiersSection')}
                </h3>
                <div className="space-y-5">
                    {TIER_FIELDS.map((f) => (
                        <TierEditor
                            key={f.key}
                            label={t(f.labelKey)}
                            tiers={asTiers(a[f.key])}
                            onChange={(tiers) => setTiers(f.key, tiers)}
                        />
                    ))}
                </div>
            </Card>

            <div className="flex items-center gap-3 justify-end">
                {saved && (
                    <span className="flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        <Check size={14} /> {t('solar.settings.saved')}
                    </span>
                )}
                <Button onClick={save} isLoading={saving} disabled={saving}>
                    {t('solar.settings.save')}
                </Button>
            </div>
        </div>
    );
}

function TierEditor({
    label,
    tiers,
    onChange,
}: {
    label: string;
    tiers: PowerTier[];
    onChange: (tiers: PowerTier[]) => void;
}) {
    const { t } = useTranslation();

    const updateRow = (idx: number, patch: Partial<PowerTier>) => {
        onChange(tiers.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
    };
    const addRow = () => {
        const last = tiers[tiers.length - 1];
        onChange([...tiers, { max_kwc: last ? last.max_kwc : 0, value: last ? last.value : 0 }]);
    };
    const removeRow = (idx: number) => {
        onChange(tiers.filter((_, i) => i !== idx));
    };

    return (
        <div>
            <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">
                    {label}
                </span>
                <Button size="sm" variant="outline" onClick={addRow} className="h-6 px-1.5 text-[10px]">
                    <Plus size={12} className="mr-1" /> {t('solar.settings.addRow')}
                </Button>
            </div>
            <div className="space-y-2">
                {tiers.map((row, idx) => (
                    <div key={idx} className="flex items-end gap-2">
                        <Input
                            type="number"
                            step={1}
                            label={t('solar.settings.maxKwc')}
                            value={row.max_kwc}
                            onChange={(e) => updateRow(idx, { max_kwc: parseFloat(e.target.value) || 0 })}
                        />
                        <Input
                            type="number"
                            step={0.001}
                            label={t('solar.settings.value')}
                            value={row.value}
                            onChange={(e) => updateRow(idx, { value: parseFloat(e.target.value) || 0 })}
                        />
                        <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => removeRow(idx)}
                            title={t('solar.settings.removeRow')}
                            aria-label={t('solar.settings.removeRow')}
                            className="mb-0.5 text-red-500 hover:text-red-600"
                        >
                            <Trash2 size={14} />
                        </Button>
                    </div>
                ))}
            </div>
        </div>
    );
}
