import { useEffect, useState } from 'react';
import { Key, Plus, Trash2, Loader2, AlertTriangle, CheckCircle } from 'lucide-react';
import { api } from '../../services/api';

interface ByokKeyMeta {
    id: string;
    provider: string;
    label: string | null;
    use_count: number;
    created_at: string;
    last_used_at: string | null;
}

const PROVIDERS = ['cerebras', 'openai', 'anthropic', 'groq', 'google'] as const;
type Provider = (typeof PROVIDERS)[number];

export function Byok() {
    const [keys, setKeys] = useState<ByokKeyMeta[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [provider, setProvider] = useState<Provider>('cerebras');
    const [apiKey, setApiKey] = useState('');
    const [label, setLabel] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    const load = async () => {
        setLoading(true);
        try {
            const res = await api.get<{ keys: ByokKeyMeta[]; count: number }>('/v1/byok/keys');
            setKeys(res.keys || []);
        } catch (e: any) {
            setError(e?.message || 'Échec chargement des clés BYOK');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSuccess(null);
        if (apiKey.trim().length < 8) {
            setError('La clé API doit faire au moins 8 caractères.');
            return;
        }
        setSubmitting(true);
        try {
            await api.post('/v1/byok/keys', {
                provider,
                api_key: apiKey.trim(),
                label: label.trim() || undefined,
            });
            setApiKey('');
            setLabel('');
            setShowForm(false);
            setSuccess(`Clé ${provider} enregistrée avec succès.`);
            load();
        } catch (e: any) {
            setError(e?.message || 'Échec enregistrement');
        } finally {
            setSubmitting(false);
        }
    };

    const handleRevoke = async (id: string, label: string | null) => {
        if (!confirm(`Révoquer la clé ${label || id.slice(0, 8)} ? Cette action est irréversible.`)) return;
        try {
            await api.delete(`/v1/byok/keys/${id}`);
            setSuccess('Clé révoquée.');
            load();
        } catch (e: any) {
            setError(e?.message || 'Échec révocation');
        }
    };

    return (
        <div className="p-6 max-w-5xl mx-auto">
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h2 className="text-2xl font-black text-white flex items-center gap-3">
                        <Key className="text-purple-400" size={24} />
                        BYOK — Bring Your Own Key
                    </h2>
                    <p className="text-sm text-gray-400 mt-1">
                        Apporte ta propre clé fournisseur. Tu ne paies que 0,001 €/req à RootAccess, le coût d'inférence est sur ton compte fournisseur.
                    </p>
                </div>
                <button
                    onClick={() => { setShowForm(!showForm); setError(null); setSuccess(null); }}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-sm font-bold uppercase tracking-wider flex items-center gap-2 rounded"
                >
                    <Plus size={16} />
                    Nouvelle clé
                </button>
            </div>

            {error && (
                <div className="mb-4 p-3 bg-red-900/20 border border-red-500/30 text-red-300 text-sm flex items-center gap-2 rounded">
                    <AlertTriangle size={16} /> {error}
                </div>
            )}
            {success && (
                <div className="mb-4 p-3 bg-green-900/20 border border-green-500/30 text-green-300 text-sm flex items-center gap-2 rounded">
                    <CheckCircle size={16} /> {success}
                </div>
            )}

            {showForm && (
                <form onSubmit={handleRegister} className="mb-6 p-4 bg-[#0a0a0f] border border-white/10 rounded space-y-4">
                    <div className="grid md:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-1">Provider</label>
                            <select
                                value={provider}
                                onChange={(e) => setProvider(e.target.value as Provider)}
                                className="w-full bg-[#050508] border border-white/10 text-white text-sm px-3 py-2 rounded focus:border-purple-500 focus:outline-none"
                            >
                                {PROVIDERS.map(p => <option key={p} value={p}>{p}</option>)}
                            </select>
                        </div>
                        <div className="md:col-span-2">
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-1">
                                Clé API <span className="text-gray-600">(stockée chiffrée AES-256-GCM)</span>
                            </label>
                            <input
                                type="password"
                                value={apiKey}
                                onChange={(e) => setApiKey(e.target.value)}
                                placeholder={`sk-... (clé ${provider})`}
                                required
                                className="w-full bg-[#050508] border border-white/10 text-white text-sm font-mono px-3 py-2 rounded focus:border-purple-500 focus:outline-none"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-1">Label (optionnel)</label>
                        <input
                            type="text"
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="ex: Compte perso, Compte client X"
                            maxLength={100}
                            className="w-full bg-[#050508] border border-white/10 text-white text-sm px-3 py-2 rounded focus:border-purple-500 focus:outline-none"
                        />
                    </div>
                    <div className="flex gap-2">
                        <button
                            type="submit"
                            disabled={submitting}
                            className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-sm font-bold uppercase tracking-wider flex items-center gap-2 rounded"
                        >
                            {submitting ? <Loader2 size={14} className="animate-spin" /> : <Key size={14} />}
                            Enregistrer
                        </button>
                        <button
                            type="button"
                            onClick={() => { setShowForm(false); setApiKey(''); setLabel(''); }}
                            className="px-4 py-2 bg-transparent border border-white/10 text-gray-300 text-sm font-bold uppercase tracking-wider rounded"
                        >
                            Annuler
                        </button>
                    </div>
                </form>
            )}

            <div className="bg-[#0a0a0f] border border-white/10 rounded">
                <div className="p-3 border-b border-white/5 text-xs font-bold uppercase tracking-wider text-gray-500 grid grid-cols-[100px_1fr_100px_100px_180px_60px] gap-4">
                    <span>provider</span>
                    <span>label</span>
                    <span className="text-right">usages</span>
                    <span>créée</span>
                    <span>dernière utilisation</span>
                    <span></span>
                </div>
                {loading ? (
                    <div className="p-8 text-center text-gray-500"><Loader2 className="inline animate-spin" size={20} /></div>
                ) : keys.length === 0 ? (
                    <div className="p-8 text-center text-gray-500 text-sm">
                        Aucune clé enregistrée. Clique "Nouvelle clé" pour commencer.
                    </div>
                ) : (
                    keys.map(k => (
                        <div key={k.id} className="p-3 border-b border-white/5 grid grid-cols-[100px_1fr_100px_100px_180px_60px] gap-4 items-center text-sm hover:bg-white/[0.02]">
                            <span className="font-mono text-purple-400 uppercase">{k.provider}</span>
                            <span className="text-white">{k.label || <span className="text-gray-600">—</span>}</span>
                            <span className="font-mono text-gray-400 text-right">{k.use_count}</span>
                            <span className="font-mono text-xs text-gray-500">{new Date(k.created_at).toLocaleDateString()}</span>
                            <span className="font-mono text-xs text-gray-500">
                                {k.last_used_at ? new Date(k.last_used_at).toLocaleString() : '—'}
                            </span>
                            <button
                                onClick={() => handleRevoke(k.id, k.label)}
                                className="text-red-400 hover:text-red-300 p-1 rounded"
                                title="Révoquer"
                            >
                                <Trash2 size={14} />
                            </button>
                        </div>
                    ))
                )}
            </div>

            <p className="mt-6 text-xs text-gray-500">
                Sécurité : ta clé est chiffrée AES-256-GCM avec une master key dédiée. Elle n'est jamais loggée ni renvoyée. La révocation est immédiate.
            </p>
        </div>
    );
}
