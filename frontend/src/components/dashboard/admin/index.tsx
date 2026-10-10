/**
 * Admin dashboard — refonte 8 tabs design system aligné.
 *
 * Architecture :
 *  - `index.tsx` (ici) : parent compact, gère les tabs + sticky hardware header
 *    + load global du diag (polled 3s) + load global des SystemSettings.
 *  - `tabs/*.tsx` : chaque tab indépendant, reçoit `diag` + `settings` en props.
 *  - `ui/*.tsx` : AdminCard / StatusBadge / StatTile partagés (design system).
 *
 * Backend endpoints utilisés (cf. `crates/neuro-api/src/handlers/admin.rs`) :
 *   GET    /admin/system/diagnostics      → diag (CPU/RAM/engines)
 *   GET    /admin/system/settings         → settings persistés (Redis)
 *   PATCH  /admin/system/settings         → upsert settings
 *   GET    /admin/engines                 → pool LLM local
 *   GET    /admin/apis                    → 19 endpoints + status enabled
 *   POST   /admin/apis/:e/toggle          → kill-switch
 *   GET    /admin/providers               → clés remote chiffrées (status only)
 *   GET    /admin/embedding/slots         → slots embedding (allax_embed_fast / allax_embed_multi)
 *   POST   /admin/embedding/slots/:name   → load (download HF + chargement candle)
 *   DELETE /admin/embedding/slots/:name   → unload
 *   POST   /admin/embedding/default       → set default slot
 *   GET    /admin/pilot/proxies           → ProxyPool stats
 *   GET    /admin/queues                  → Redis Streams + monitor/maps jobs
 *   GET    /admin/users + /admin/orgs     → users/orgs CRUD
 *
 *   ... (Lab : import safetensors → GGUF, scan orphans — cf. legacy)
 */

import { useEffect, useState } from 'react';
import {
    Activity, Cpu, Globe, Search, Boxes, Beaker, Plug, Users,
    Save, Loader2, CheckCircle2, AlertTriangle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '../../../services/api';
import type { TabKey, Diag } from './types';
import { HardwareHeader } from './HardwareHeader';
import { OverviewTab } from './tabs/Overview';
import { LlmsTab } from './tabs/Llms';
import { ScrapingTab } from './tabs/Scraping';
import { EmbeddingsTab } from './tabs/Embeddings';
import { ProxiesTab } from './tabs/Proxies';
import { LabTab } from './tabs/Lab';
import { ApisTab } from './tabs/Apis';
import { UsersJobsTab } from './tabs/UsersJobs';

const TABS: Array<{ key: TabKey; label: string; icon: typeof Cpu }> = [
    { key: 'overview',   label: 'Overview',     icon: Activity },
    { key: 'llms',       label: 'LLMs',         icon: Cpu },
    { key: 'scraping',   label: 'Scraping',     icon: Globe },
    { key: 'embeddings', label: 'Embeddings',   icon: Search },
    { key: 'proxies',    label: 'Proxies',      icon: Plug },
    { key: 'lab',        label: 'Lab',          icon: Beaker },
    { key: 'apis',       label: 'APIs',         icon: Boxes },
    { key: 'usersjobs',  label: 'Users & Jobs', icon: Users },
];

export function Admin() {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState<TabKey>('overview');
    const [diag, setDiag] = useState<Diag | null>(null);
    const [settings, setSettings] = useState<any>(null);
    const [isSavingSettings, setIsSavingSettings] = useState(false);
    const [settingsMsg, setSettingsMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

    // Diag polled 3s pour la sticky header (visible sur tous les tabs).
    useEffect(() => {
        let alive = true;
        const fetchDiag = async () => {
            try {
                const d = await api.getSystemDiagnostics();
                if (alive) setDiag(d);
            } catch (err) {
                console.error('Failed diag', err);
            }
        };
        fetchDiag();
        const id = setInterval(fetchDiag, 3000);
        return () => { alive = false; clearInterval(id); };
    }, []);

    // SystemSettings : 1 fetch initial. Sauvegardé manuellement via le bouton.
    useEffect(() => {
        api.getSystemSettings().then(setSettings).catch((err) =>
            console.error('Failed settings load', err)
        );
    }, []);

    const handleSaveSettings = async () => {
        if (!settings) return;
        setIsSavingSettings(true);
        setSettingsMsg(null);
        try {
            await api.updateSystemSettings(settings);
            setSettingsMsg({ text: 'Paramètres enregistrés', type: 'success' });
            setTimeout(() => setSettingsMsg(null), 3000);
        } catch (err) {
            console.error(err);
            setSettingsMsg({ text: "Échec de l'enregistrement", type: 'error' });
        } finally {
            setIsSavingSettings(false);
        }
    };

    // Seul Scraping édite via SystemSettings (PATCH /admin/system/settings).
    // Embeddings agit directement via les endpoints slots (load / unload / set-default),
    // chaque action est immédiate côté backend → pas de bouton "save" global.
    const showSaveButton = activeTab === 'scraping';

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            maxWidth: '88rem',
            fontFamily: 'var(--ra-font-sans, "Geist", system-ui, sans-serif)',
            color: 'var(--ra-fg-1)',
        }}>
            {/* Sticky hardware header */}
            <HardwareHeader diag={diag} />

            {/* Page title + save button */}
            <header style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: 16,
                flexWrap: 'wrap',
            }}>
                <div>
                    <h1 style={{
                        fontSize: 28,
                        fontWeight: 600,
                        fontFamily: 'var(--ra-font-display, "Fraunces", serif)',
                        letterSpacing: '-0.02em',
                        color: 'var(--ra-fg-0)',
                        margin: 0,
                    }}>
                        {t('admin.title', 'Administration')}
                    </h1>
                    <p style={{
                        fontSize: 13,
                        color: 'var(--ra-fg-3)',
                        marginTop: 4,
                        marginBottom: 0,
                    }}>
                        {t('admin.subtitle', 'Moteurs, scraping, embeddings, proxies, lab, APIs.')}
                    </p>
                </div>
                {showSaveButton && (
                    <button
                        onClick={handleSaveSettings}
                        disabled={isSavingSettings || !settings}
                        style={{
                            background: 'var(--ra-accent)',
                            color: '#000',
                            border: 'none',
                            padding: '10px 18px',
                            cursor: isSavingSettings ? 'wait' : 'pointer',
                            fontWeight: 500,
                            fontSize: 12,
                            fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            opacity: isSavingSettings || !settings ? 0.5 : 1,
                        }}
                    >
                        {isSavingSettings ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        {t('admin.save', 'Save settings')}
                    </button>
                )}
            </header>

            {settingsMsg && (
                <div style={{
                    padding: '10px 14px',
                    border: `1px solid ${settingsMsg.type === 'success' ? 'var(--ra-accent)' : 'var(--ra-error)'}`,
                    background: settingsMsg.type === 'success' ? 'rgba(214,255,58,0.08)' : 'rgba(255,82,82,0.08)',
                    color: settingsMsg.type === 'success' ? 'var(--ra-accent)' : 'var(--ra-error)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    fontSize: 13,
                }}>
                    {settingsMsg.type === 'success' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                    {settingsMsg.text}
                </div>
            )}

            {/* Tabs nav */}
            <nav style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 0,
                borderBottom: '1px solid var(--ra-border)',
            }}>
                {TABS.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            onClick={() => setActiveTab(tab.key)}
                            style={{
                                background: 'transparent',
                                border: 'none',
                                borderBottom: `2px solid ${isActive ? 'var(--ra-accent)' : 'transparent'}`,
                                color: isActive ? 'var(--ra-fg-0)' : 'var(--ra-fg-3)',
                                padding: '10px 16px',
                                fontFamily: 'inherit',
                                fontSize: 13,
                                fontWeight: 500,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                marginBottom: -1,
                                transition: 'color 100ms linear',
                            }}
                        >
                            <Icon size={14} />
                            {tab.label}
                        </button>
                    );
                })}
            </nav>

            {/* Content */}
            <div>
                {activeTab === 'overview'   && <OverviewTab diag={diag} />}
                {activeTab === 'llms'       && <LlmsTab />}
                {activeTab === 'scraping'   && <ScrapingTab settings={settings} setSettings={setSettings} />}
                {activeTab === 'embeddings' && <EmbeddingsTab />}
                {activeTab === 'proxies'    && <ProxiesTab />}
                {activeTab === 'lab'        && <LabTab diag={diag} active />}
                {activeTab === 'apis'       && <ApisTab />}
                {activeTab === 'usersjobs'  && <UsersJobsTab />}
            </div>
        </div>
    );
}
