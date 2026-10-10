import { useEffect, useState, Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../../services/api';
import { ToolHeader } from './tool-terminal/ToolHeader';
import { ToolConsole } from './tool-terminal/ToolConsole';
import { ToolPrompt } from './tool-terminal/ToolPrompt';
import { ToolMiniRail } from './tool-terminal/ToolMiniRail';
import { ColorizedJson } from './tool-terminal/ToolOutputBlock';
import {
    FieldInput,
    FieldSelect,
} from './tool-terminal/ToolTerminal';
import './tool-terminal.css';

type Kind = 'scrape' | 'search' | 'map';

function fmtTimestamp(d = new Date()) {
    return d.toTimeString().slice(0, 8);
}

export function MonitorTool() {
    const { t } = useTranslation();
    const [commandLine, setCommandLine] = useState('');
    const [kind, setKind] = useState<Kind>('scrape');
    const [webhookUrl, setWebhookUrl] = useState('');
    // Cadence en MINUTES (backend `CreateMonitorRequest.frequency_minutes`,
    // range validé 5..=1440 — toutes les 5 min à 1 fois/jour).
    const [frequencyMin, setFrequencyMin] = useState(60);

    const [list, setList] = useState<any[]>([]);
    const [created, setCreated] = useState<{ data: any; ts: string } | null>(null);
    const [request, setRequest] = useState<{ payload: unknown; ts: string } | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [latency, setLatency] = useState<number | null>(null);
    const [optsOpen, setOptsOpen] = useState(false);

    const refresh = async () => {
        try {
            const data = await api.monitorList();
            setList((data?.monitors ?? data ?? []) as any[]);
        } catch { /* ignore */ }
    };

    useEffect(() => { refresh(); }, []);

    const handleExecute = async () => {
        // Parse : query principale + flags --webhook --kind --every (minutes)
        const tokens = commandLine.trim().split(/\s+/).filter(t => t && t !== 'monitor');
        let query = '';
        let localWebhook = webhookUrl;
        let localKind: Kind = kind;
        let localFreqMin = frequencyMin;
        const promptParts: string[] = [];
        for (let i = 0; i < tokens.length; i++) {
            const tok = tokens[i];
            if (tok === '--webhook' && tokens[i + 1]) localWebhook = tokens[++i];
            else if (tok === '--kind' && tokens[i + 1]) {
                const v = tokens[++i].toLowerCase();
                if (v === 'scrape' || v === 'search' || v === 'map') localKind = v;
            } else if (tok === '--every' && tokens[i + 1]) {
                // `--every 60` = 60 minutes. Clamp 5..=1440 conforme au backend.
                const v = parseInt(tokens[++i], 10) || 60;
                localFreqMin = Math.min(1440, Math.max(5, v));
            } else if (!tok.startsWith('--')) promptParts.push(tok);
        }
        query = promptParts.join(' ');
        if (!query || !localWebhook) return;

        const payload = {
            kind: localKind,
            query,
            webhook_url: localWebhook,
            frequency_minutes: localFreqMin,
        };
        setRequest({ payload, ts: fmtTimestamp() });
        setCreated(null);
        setError(null);
        setLoading(true);
        const start = performance.now();
        try {
            const data = await api.monitorCreate(payload);
            setCreated({ data, ts: fmtTimestamp() });
            setLatency(Math.round(performance.now() - start));
            await refresh();
        } catch (err: any) {
            setError(err?.message ?? t('tools.monitor.error_failed', 'création du monitor échouée'));
            setLatency(Math.round(performance.now() - start));
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id: string) => {
        try { await api.monitorDelete(id); await refresh(); }
        catch (err: any) { setError(err?.message ?? 'delete failed'); }
    };

    const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [
        { label: kind },
        { label: `every ${frequencyMin}min` },
    ];

    return (
        <div className="tool-terminal">
            <ToolHeader
                command="monitor"
                i18nKey="tools.monitor"
                meta={{ price: '0.0005€/tick', p50: 92, p99: 320, sla: 99.95 }}
            />

            <div className="st-grid">
                <ToolConsole
                    command="monitor"
                    latency={latency}
                    loading={loading}
                    footer={
                        <ToolPrompt
                            i18nKey="tools.monitor"
                            cwdPath="monitor"
                            value={commandLine}
                            onChange={setCommandLine}
                            onSubmit={handleExecute}
                            loading={loading}
                            pills={pills}
                        />
                    }
                >
                    {!request && !error && (
                        <div className="st-console-empty">
                            <pre className="st-ascii">{`
   ╭──────────────────────────────╮
   │   /v1/monitor  ▸  prêt       │
   │   url + --webhook https://…  │
   ╰──────────────────────────────╯
`}</pre>
                            <div className="st-ready">
                                {t('tools.monitor.output.ready', 'tape une URL/query, configure le webhook dans les options, puis Entrée')}
                            </div>
                        </div>
                    )}

                    {request && (
                        <pre className="st-block st-block-req">
                            <span className="st-com">// requête</span>{'\n'}
                            <span className="st-box">{'┌─ POST /v1/monitor ─────────────────── '}</span>
                            <span className="st-warn">{request.ts}</span>
                            <span className="st-box">{' ─┐'}</span>{'\n'}
                            {JSON.stringify(request.payload, null, 2).split('\n').map((line, i) => (
                                <Fragment key={i}>
                                    <span className="st-box">│ </span>
                                    <ColorizedJson value={line} />
                                    {'\n'}
                                </Fragment>
                            ))}
                            <span className="st-box">{'└' + '─'.repeat(78) + '┘'}</span>
                        </pre>
                    )}

                    {created && (
                        <pre className="st-block st-block-res">
                            <span className="st-com">// réponse</span>{'\n'}
                            <span className="st-box">{'┌─ monitor créé ────────────────────── '}</span>
                            <span className="st-ok">201 OK</span>
                            <span className="st-box">{' ─┐'}</span>{'\n'}
                            {JSON.stringify(created.data, null, 2).split('\n').map((line, i) => (
                                <Fragment key={i}>
                                    <span className="st-box">│ </span>
                                    <ColorizedJson value={line} />
                                    {'\n'}
                                </Fragment>
                            ))}
                            <span className="st-box">{'└' + '─'.repeat(78) + '┘'}</span>
                        </pre>
                    )}

                    {error && (
                        <pre className="st-block st-block-err">
                            <span className="st-com">// erreur</span>{'\n'}
                            <span className="st-err">{'┌─ échec d\'exécution '}</span>
                            <span className="st-err">{'─'.repeat(58)}</span>
                            <span className="st-err">{'┐'}</span>{'\n'}
                            <span className="st-err">│ </span>
                            <span className="st-fg-ink">{error}</span>{'\n'}
                            <span className="st-err">{'└' + '─'.repeat(78) + '┘'}</span>
                        </pre>
                    )}

                    {/* Liste des monitors actifs */}
                    {list.length > 0 && (
                        <pre className="st-block st-block-meta">
                            <span className="st-com">// monitors actifs ({list.length})</span>{'\n'}
                            <span className="st-box">{'┌─ surveillance live ─────────────────────────────────────────┐'}</span>{'\n'}
                            {list.map((m: any) => (
                                <Fragment key={m.id}>
                                    <span className="st-box">│ </span>
                                    <span className="st-warn">{m.kind.padEnd(7)}</span>
                                    <span className="st-sep">{' · '}</span>
                                    <span className="st-fg-ink">{(m.query ?? '').slice(0, 50).padEnd(50)}</span>
                                    <span className="st-sep">{' · '}</span>
                                    <span className="st-num">{m.frequency_minutes ?? 60}min</span>
                                    <span className="st-sep">{'  '}</span>
                                    <button
                                        onClick={() => handleDelete(m.id)}
                                        style={{
                                            background: 'transparent',
                                            border: '1px solid var(--ra-error)',
                                            color: 'var(--ra-error)',
                                            fontFamily: 'inherit',
                                            fontSize: 10,
                                            padding: '0 6px',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        rm
                                    </button>
                                    {'\n'}
                                </Fragment>
                            ))}
                            <span className="st-box">{'└' + '─'.repeat(78) + '┘'}</span>
                        </pre>
                    )}
                </ToolConsole>

                <ToolMiniRail i18nKey="tools.monitor" />
            </div>

            <div className="st-opts" data-open={optsOpen}>
                <div className="st-opts-head" onClick={() => setOptsOpen(v => !v)} role="button" tabIndex={0}>
                    <span className="st-opts-caret">▸</span>
                    <span>{t('tools.monitor.options.title', 'options souris')}</span>
                </div>
                <div className="st-opts-body">
                    <FieldSelect<Kind>
                        label={t('tools.monitor.options.kind', 'type')}
                        value={kind}
                        onChange={setKind}
                        options={[
                            { value: 'scrape', label: 'scrape · URL' },
                            { value: 'search', label: 'search · query' },
                            { value: 'map',    label: 'map · domaine' },
                        ]}
                    />
                    <FieldInput
                        label={t('tools.monitor.options.webhook', 'webhook URL')}
                        value={webhookUrl}
                        onChange={setWebhookUrl}
                        placeholder="https://exemple.com/webhook"
                        type="url"
                    />
                    <FieldInput
                        label={t('tools.monitor.options.frequency', 'fréquence (minutes, 5–1440)')}
                        value={String(frequencyMin)}
                        onChange={(v) => {
                            const n = parseInt(v, 10) || 60;
                            setFrequencyMin(Math.min(1440, Math.max(5, n)));
                        }}
                        type="number"
                    />
                </div>
            </div>
        </div>
    );
}
