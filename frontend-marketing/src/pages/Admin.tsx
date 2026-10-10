import { useState } from 'react';
import {
  Activity, Cpu, Database, Boxes, Globe, Search, Plug, Beaker, Users,
  Power, Star, Trash2, AlertTriangle, CheckCircle2, Shield,
  Zap, Server, Key, Terminal, Eye, Save,
} from 'lucide-react';

type TabKey = 'overview' | 'llms' | 'scraping' | 'embeddings' | 'proxies' | 'lab' | 'apis' | 'usersjobs';

interface Diag {
  cpu_arch: string; simd_active: boolean; avx512_support: boolean; avx2_support: boolean;
  total_memory_mb: number; used_memory_mb: number; gpu_detected: boolean; uptime_seconds: number;
  engines_loaded_count: number; default_model_name: string | null;
  total_active_seqs: number; total_seq_capacity: number;
}

const MOCK_DIAG: Diag = {
  cpu_arch: 'i7-7700 (4C/8T)', simd_active: true, avx512_support: false, avx2_support: true,
  total_memory_mb: 65536, used_memory_mb: 18432, gpu_detected: false, uptime_seconds: 864000,
  engines_loaded_count: 4, default_model_name: 'rax_alax_v1', total_active_seqs: 3, total_seq_capacity: 16,
};

const MOCK_SLOTS = [
  { name: 'rax_alax_v1', public_name: 'ra_rapide', model_path: '/models/Mini_Allax_1.7-Thinking-q8_0.gguf', loaded: true, n_ctx: 4096, n_seq_max: 8, active_seqs: 2, draft_model: null as string|null, total_served: 12847 },
  { name: 'rax_equilibre', public_name: 'ra_equilibre', model_path: '/models/Mini_Allax_3.1-Q6_K.gguf', loaded: true, n_ctx: 8192, n_seq_max: 4, active_seqs: 1, draft_model: '/models/Mini_Allax_1.7-Thinking-q4_0.gguf', total_served: 8234 },
  { name: 'rax_profonde', public_name: 'ra_profonde', model_path: null, loaded: false, n_ctx: 0, n_seq_max: 0, active_seqs: 0, draft_model: null, total_served: 0 },
  { name: 'rax_max', public_name: 'ra_max', model_path: null, loaded: false, n_ctx: 0, n_seq_max: 0, active_seqs: 0, draft_model: null, total_served: 0 },
];

const MOCK_PROVIDERS = [
  { provider: 'cerebras', configured: false, default_model: null as string|null, last_test_ok: null as boolean|null, last_ping_ms: null as number|null },
  { provider: 'groq', configured: false, default_model: null, last_test_ok: null, last_ping_ms: null },
  { provider: 'gemini', configured: false, default_model: null, last_test_ok: null, last_ping_ms: null },
  { provider: 'openai', configured: false, default_model: null, last_test_ok: null, last_ping_ms: null },
  { provider: 'anthropic', configured: false, default_model: null, last_test_ok: null, last_ping_ms: null },
];

const MOCK_APIS = [
  { key: 'search', path: '/v1/search', method: 'POST', pricing: '0.001', enabled: true, desc: 'Multi-engine web search' },
  { key: 'scrape', path: '/v1/scrape', method: 'POST', pricing: '0.0005', enabled: true, desc: 'Single page scrape' },
  { key: 'crawl', path: '/v1/crawl', method: 'POST', pricing: '0.0005', enabled: true, desc: 'BFS web crawl' },
  { key: 'map', path: '/v1/map', method: 'POST', pricing: '0.001', enabled: true, desc: 'Sitemap discovery' },
  { key: 'answer', path: '/v1/answer', method: 'POST', pricing: '0.0035', enabled: true, desc: 'RAG Q&A' },
  { key: 'chat', path: '/v1/chat', method: 'POST', pricing: '0.001', enabled: true, desc: 'LLM chat' },
  { key: 'translate', path: '/v1/translate', method: 'POST', pricing: '0.005', enabled: true, desc: 'Translation' },
  { key: 'rephrase', path: '/v1/rephrase', method: 'POST', pricing: '0.005', enabled: true, desc: 'Text rephrasing' },
  { key: 'embed', path: '/v1/embed', method: 'POST', pricing: '0.0001', enabled: true, desc: 'Embeddings' },
  { key: 'brand', path: '/v1/brand', method: 'POST', pricing: '0.003', enabled: true, desc: 'Brand extraction' },
  { key: 'diff', path: '/v1/diff', method: 'POST', pricing: '0.004', enabled: true, desc: 'Content diff' },
  { key: 'batch', path: '/v1/batch', method: 'POST', pricing: '0.002', enabled: true, desc: 'Batch scrape' },
  { key: 'transcript', path: '/v1/transcript', method: 'POST', pricing: '0.0015', enabled: true, desc: 'Video transcript' },
  { key: 'maps', path: '/v1/maps/search', method: 'POST', pricing: '0.005', enabled: true, desc: 'Maps POI search' },
  { key: 'monitor', path: '/v1/monitor', method: 'POST', pricing: '0.0005', enabled: true, desc: 'Content monitoring' },
  { key: 'route', path: '/v1/route/classify', method: 'POST', pricing: 'free', enabled: true, desc: 'Route classification' },
  { key: 'leads', path: '/v1/leads/discover', method: 'POST', pricing: 'free', enabled: true, desc: 'Leads discovery' },
];

const MOCK_EMBED = [
  { name: 'allax_embed_fast', configured: true, hf_repo: 'BAAI/bge-small-en-v1.5', dim: 384, is_default: false },
  { name: 'allax_embed_multi', configured: true, hf_repo: 'BAAI/bge-m3', dim: 1024, is_default: true },
  { name: 'ra_embed', configured: false, hf_repo: null as string|null, dim: null as number|null, is_default: false },
];

const MOCK_PROXIES = [
  { url: 'proxy-1.obscura.io:8888', blacklisted: false, ok: 12847, err: 23 },
  { url: 'proxy-2.obscura.io:8888', blacklisted: false, ok: 11203, err: 45 },
  { url: 'proxy-3.obscura.io:8888', blacklisted: true, ok: 892, err: 892 },
  { url: 'proxy-4.obscura.io:8888', blacklisted: false, ok: 9834, err: 12 },
];

const MOCK_USERS = [
  { id: 'u1', email: 'admin@rootaccess.dev', role: 'super_admin', credits: 999.00, org: 'RootAccess', created: '2026-01-01' },
  { id: 'u2', email: 'dev@startup.io', role: 'user', credits: 12.50, org: 'StartupInc', created: '2026-03-15' },
  { id: 'u3', email: 'team@agency.com', role: 'user', credits: 45.80, org: 'AgencyX', created: '2026-05-20' },
  { id: 'u4', email: 'bot@saas.ai', role: 'user', credits: 0.00, org: 'SaaSify', created: '2026-07-01' },
];

const MOCK_SETTINGS = {
  fetch_browser_profile: 'chrome', fetch_timeout_sec: 30, fetch_follow_redirects: true,
  spider_max_depth: 3, spider_max_pages: 50,
  pilot_js_enabled: true, pilot_js_headless: true, pilot_js_timeout_sec: 45,
};

/* ═══ Shared UI ═══ */

function Badge({ icon, label, value, tone = 'normal' }: { icon: React.ReactNode; label: string; value: string; tone?: string }) {
  const cls = tone === 'error' ? 'text-[#ef4444]' : tone === 'accent' ? 'text-[#22c55e]' : 'text-[#71717a]';
  return <span className="flex items-center gap-1.5">{icon}<span className="text-[#71717a]">{label}:</span><span className={cls}>{value}</span></span>;
}

function StatTile({ label, value, sub, icon, pct }: { label: string; value: string|number; sub: string; icon: React.ReactNode; pct?: number }) {
  return (
    <div className="border border-[#27272a] bg-[#09090b] p-3">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] uppercase tracking-widest text-[#71717a]">{label}</span>
        <span className="text-[#71717a]">{icon}</span>
      </div>
      <div className="text-lg font-bold text-[#fafafa]">{value}</div>
      <div className="text-[11px] text-[#71717a] mt-0.5">{sub}</div>
      {pct !== undefined && (
        <div className="mt-2 h-1 bg-[#27272a] rounded-full overflow-hidden">
          <div className={`h-full rounded-full ${pct > 85 ? 'bg-[#ef4444]' : pct > 70 ? 'bg-[#eab308]' : 'bg-[#22c55e]'}`} style={{ width: `${Math.min(pct, 100)}%` }} />
        </div>
      )}
    </div>
  );
}

function SBadge({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider ${ok ? 'bg-[#22c55e]/10 text-[#22c55e] border border-[#22c55e]/30' : 'bg-[#ef4444]/10 text-[#ef4444] border border-[#ef4444]/30'}`}>
      {ok ? <CheckCircle2 size={10} /> : <AlertTriangle size={10} />}{children}
    </span>
  );
}

function Card({ icon, title, subtitle, actions, children }: { icon: React.ReactNode; title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="border border-[#27272a] bg-[#09090b]">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#27272a] bg-[#18181b]">
        <div className="flex items-center gap-2">
          <span className="text-[#22c55e]">{icon}</span>
          <div>
            <div className="text-xs font-bold text-[#fafafa]">{title}</div>
            {subtitle && <div className="text-[10px] text-[#71717a] mt-0.5">{subtitle}</div>}
          </div>
        </div>
        {actions}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

/* ═══ Tabs ═══ */

function HardwareHeader({ diag }: { diag: Diag }) {
  const memPct = Math.round((diag.used_memory_mb / Math.max(1, diag.total_memory_mb)) * 100);
  const cbPct = diag.total_seq_capacity > 0 ? Math.round((diag.total_active_seqs / diag.total_seq_capacity) * 100) : 0;
  const d = Math.floor(diag.uptime_seconds / 86400);
  const h = Math.floor((diag.uptime_seconds % 86400) / 3600);
  return (
    <div className="flex-shrink-0 flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 bg-[#18181b] border-b border-[#27272a] text-[11px] font-mono">
      <Badge icon={<Cpu size={12} className="text-[#60a5fa]" />} label="CPU" value={`${diag.cpu_arch} · ${diag.simd_active ? 'AVX2' : '—'}`} />
      <Badge icon={<Database size={12} className={memPct > 85 ? 'text-[#ef4444]' : 'text-[#22c55e]'} />} label="MEM" value={`${memPct}% (${Math.round(diag.used_memory_mb/1024)}G/${Math.round(diag.total_memory_mb/1024)}G)`} tone={memPct > 85 ? 'error' : 'normal'} />
      <Badge icon={<Boxes size={12} className="text-[#22c55e]" />} label="ENGINES" value={`${diag.engines_loaded_count}`} />
      <Badge icon={<Activity size={12} className="text-[#c084fc]" />} label="CB" value={`${diag.total_active_seqs}/${diag.total_seq_capacity} (${cbPct}%)`} />
      <Badge icon={<Star size={12} className="text-[#eab308]" />} label="DEFAULT" value={diag.default_model_name ?? '—'} />
      <Badge icon={<Server size={12} className="text-[#71717a]" />} label="UPTIME" value={d > 0 ? `${d}d ${h}h` : `${h}h`} />
    </div>
  );
}

function OverviewTab({ diag }: { diag: Diag }) {
  const memPct = Math.round((diag.used_memory_mb / Math.max(1, diag.total_memory_mb)) * 100);
  const cbPct = diag.total_seq_capacity > 0 ? Math.round((diag.total_active_seqs / diag.total_seq_capacity) * 100) : 0;
  const caps = [
    { label: 'SIMD (AVX2)', ok: diag.avx2_support }, { label: 'AVX-512', ok: diag.avx512_support },
    { label: 'GPU', ok: diag.gpu_detected }, { label: 'Inference LLM', ok: diag.engines_loaded_count > 0 },
    { label: 'Embeddings', ok: true }, { label: 'Web Scraping', ok: true },
    { label: 'Proxy Pool', ok: true }, { label: 'Background Jobs', ok: true },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatTile label="CPU" value={diag.cpu_arch} sub={diag.simd_active ? 'SIMD active (AVX2)' : 'no SIMD'} icon={<Cpu size={14} />} />
        <StatTile label="Memory" value={`${memPct}%`} sub={`${Math.round(diag.used_memory_mb/1024)}G / ${Math.round(diag.total_memory_mb/1024)}G`} icon={<Database size={14} />} pct={memPct} />
        <StatTile label="Engines" value={diag.engines_loaded_count} sub={diag.default_model_name ? `default: ${diag.default_model_name}` : 'no default'} icon={<Activity size={14} />} />
        <StatTile label="Batching" value={`${diag.total_active_seqs}/${diag.total_seq_capacity}`} sub={`${cbPct}% utilized`} icon={<Zap size={14} />} pct={cbPct} />
      </div>
      <Card icon={<Shield size={14} />} title="Capabilities matrix" subtitle="hardware + features detected at runtime">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#27272a]">
          {caps.map(c => (
            <div key={c.label} className="bg-[#09090b] px-3 py-2 flex items-center justify-between">
              <span className="text-[11px] text-[#71717a]">{c.label}</span>
              <SBadge ok={c.ok}>{c.ok ? 'active' : 'off'}</SBadge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function LlmsTab() {
  const [slots] = useState(MOCK_SLOTS);
  const [providers] = useState(MOCK_PROVIDERS);
  return (
    <div className="flex flex-col gap-4">
      <Card icon={<Cpu size={14} />} title="Local LLM Slots" subtitle="V3 slots via oul-c (llama.cpp) FFI native">
        <div className="flex flex-col gap-2">
          {slots.map(s => (
            <div key={s.name} className="flex items-center justify-between p-3 border border-[#27272a] bg-[#09090b]">
              <div className="flex items-center gap-3">
                <SBadge ok={s.loaded}>{s.loaded ? 'loaded' : 'off'}</SBadge>
                <div>
                  <div className="text-xs font-bold text-[#fafafa]"><span className="text-[#22c55e]">/v1/answer</span> <span className="text-[#71717a]">→</span> {s.public_name}</div>
                  <div className="text-[10px] text-[#71717a] mt-0.5">{s.model_path ? s.model_path.split('/').pop() : 'no model'}{s.draft_model && ` · draft: ${s.draft_model.split('/').pop()}`}</div>
                </div>
              </div>
              <div className="flex items-center gap-4 text-[10px] text-[#71717a]">
                <span>ctx: <b className="text-[#71717a]">{s.n_ctx}</b></span>
                <span>seq: <b className="text-[#71717a]">{s.active_seqs}/{s.n_seq_max}</b></span>
                <span>served: <b className="text-[#71717a]">{s.total_served.toLocaleString()}</b></span>
                <button className="px-2 py-0.5 text-[10px] font-mono border border-[#27272a] hover:border-[#71717a] text-[#71717a] hover:text-[#fafafa] transition-colors">config</button>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card icon={<Key size={14} />} title="Remote Providers" subtitle="BYOK — encrypted API keys for fallback/remote inference">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {providers.map(p => (
            <div key={p.provider} className="flex items-center justify-between p-3 border border-[#27272a] bg-[#09090b]">
              <div className="flex items-center gap-2">
                <SBadge ok={p.configured}>{p.configured ? 'configured' : 'not set'}</SBadge>
                <span className="text-xs font-bold text-[#fafafa] capitalize">{p.provider}</span>
              </div>
              <button className="px-2 py-0.5 text-[10px] font-mono border border-[#27272a] hover:border-[#71717a] text-[#71717a] hover:text-[#fafafa] transition-colors">set key</button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function ScrapingTab() {
  const [s, setS] = useState(MOCK_SETTINGS);
  const set = (k: string, v: any) => setS({ ...s, [k]: v });
  return (
    <div className="flex flex-col gap-4">
      <Card icon={<Globe size={14} />} title="ra-pilot-fetch · HTTP wreq" subtitle="TLS fingerprint spoofing · /v1/scrape, /v1/batch tier 1" actions={<SBadge ok={true}>tier 1</SBadge>}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div><label className="text-[10px] uppercase tracking-widest text-[#71717a] block mb-1">Browser TLS profile</label>
            <select value={s.fetch_browser_profile} onChange={e => set('fetch_browser_profile', e.target.value)} className="w-full px-3 py-2 bg-[#09090b] border border-[#27272a] text-xs text-[#fafafa] font-mono focus:outline-none focus:border-[#22c55e]">
              <option value="chrome">Chrome (Linux)</option><option value="chrome-macos">Chrome (macOS)</option><option value="firefox">Firefox</option><option value="safari-ios">Safari iOS</option><option value="edge">Edge</option>
            </select>
          </div>
          <div><label className="text-[10px] uppercase tracking-widest text-[#71717a] block mb-1">Timeout (sec)</label>
            <input type="number" value={s.fetch_timeout_sec} onChange={e => set('fetch_timeout_sec', +e.target.value)} className="w-full px-3 py-2 bg-[#09090b] border border-[#27272a] text-xs text-[#fafafa] font-mono focus:outline-none focus:border-[#22c55e]" />
          </div>
        </div>
        <label className="flex items-center gap-2 mt-3 text-xs text-[#71717a] cursor-pointer">
          <input type="checkbox" checked={s.fetch_follow_redirects} onChange={e => set('fetch_follow_redirects', e.target.checked)} className="accent-[#22c55e]" /> Follow redirects
        </label>
      </Card>
      <Card icon={<Boxes size={14} />} title="spider · BFS Crawler" subtitle="/v1/crawl tier 2 — JS fallback">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div><label className="text-[10px] uppercase tracking-widest text-[#71717a] block mb-1">Max depth</label>
            <input type="number" value={s.spider_max_depth} onChange={e => set('spider_max_depth', +e.target.value)} className="w-full px-3 py-2 bg-[#09090b] border border-[#27272a] text-xs text-[#fafafa] font-mono focus:outline-none focus:border-[#22c55e]" />
          </div>
          <div><label className="text-[10px] uppercase tracking-widest text-[#71717a] block mb-1">Max pages</label>
            <input type="number" value={s.spider_max_pages} onChange={e => set('spider_max_pages', +e.target.value)} className="w-full px-3 py-2 bg-[#09090b] border border-[#27272a] text-xs text-[#fafafa] font-mono focus:outline-none focus:border-[#22c55e]" />
          </div>
        </div>
      </Card>
      <Card icon={<Terminal size={14} />} title="ra-pilot · V8 JS Render" subtitle="Playwright stealth · /v1/scrape tier 3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex items-center gap-2 text-xs text-[#71717a] cursor-pointer">
            <input type="checkbox" checked={s.pilot_js_enabled} onChange={e => set('pilot_js_enabled', e.target.checked)} className="accent-[#22c55e]" /> JS rendering enabled
          </label>
          <label className="flex items-center gap-2 text-xs text-[#71717a] cursor-pointer">
            <input type="checkbox" checked={s.pilot_js_headless} onChange={e => set('pilot_js_headless', e.target.checked)} className="accent-[#22c55e]" /> Headless mode
          </label>
          <div><label className="text-[10px] uppercase tracking-widest text-[#71717a] block mb-1">Timeout (sec)</label>
            <input type="number" value={s.pilot_js_timeout_sec} onChange={e => set('pilot_js_timeout_sec', +e.target.value)} className="w-full px-3 py-2 bg-[#09090b] border border-[#27272a] text-xs text-[#fafafa] font-mono focus:outline-none focus:border-[#22c55e]" />
          </div>
        </div>
      </Card>
    </div>
  );
}

function EmbeddingsTab() {
  const [slots] = useState(MOCK_EMBED);
  return (
    <div className="flex flex-col gap-4">
      {slots.map(s => (
        <Card key={s.name} icon={<Search size={14} />} title={s.name} subtitle={s.hf_repo ? `HF: ${s.hf_repo}` : 'not configured'} actions={<SBadge ok={s.configured}>{s.configured ? 'loaded' : 'off'}</SBadge>}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4 text-[11px] text-[#71717a]">
              <span>dim: <b className="text-[#71717a]">{s.dim ?? '—'}</b></span>
              {s.is_default && <span className="text-[#22c55e]">● default</span>}
            </div>
            <div className="flex gap-2">
              <button className="px-2 py-0.5 text-[10px] font-mono border border-[#27272a] hover:border-[#71717a] text-[#71717a] hover:text-[#fafafa] transition-colors">
                {s.configured ? 'unload' : 'load'}
              </button>
              {!s.is_default && s.configured && <button className="px-2 py-0.5 text-[10px] font-mono border border-[#27272a] hover:border-[#71717a] text-[#71717a] hover:text-[#fafafa] transition-colors">set default</button>}
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

function ProxiesTab() {
  const [proxies] = useState(MOCK_PROXIES);
  const active = proxies.filter(p => !p.blacklisted).length;
  const total = proxies.length;
  const totalOk = proxies.reduce((a, p) => a + p.ok, 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatTile label="Pool" value={`${active}/${total}`} sub="active proxies" icon={<Plug size={14} />} />
        <StatTile label="Total requests" value={totalOk.toLocaleString()} sub="all proxies combined" icon={<Activity size={14} />} />
        <StatTile label="Blacklisted" value={proxies.filter(p => p.blacklisted).length} sub="temporarily blocked" icon={<AlertTriangle size={14} />} />
        <StatTile label="Status" value={active > 0 ? 'operational' : 'degraded'} sub="proxy pool health" icon={active > 0 ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />} />
      </div>
      <Card icon={<Plug size={14} />} title="Proxy Pool" subtitle="ra-pilot rotation · country routing">
        <div className="flex flex-col gap-1.5">
          {proxies.map((p, i) => (
            <div key={i} className="flex items-center justify-between px-3 py-2 border border-[#27272a] bg-[#09090b] text-[11px]">
              <div className="flex items-center gap-3">
                <SBadge ok={!p.blacklisted}>{p.blacklisted ? 'blocked' : 'active'}</SBadge>
                <span className="font-mono text-[#71717a]">{p.url}</span>
              </div>
              <div className="flex items-center gap-4 text-[#71717a]">
                <span><b className="text-[#22c55e]">{p.ok.toLocaleString()}</b> ok</span>
                <span><b className="text-[#ef4444]">{p.err}</b> err</span>
                <button className="px-2 py-0.5 text-[10px] font-mono border border-[#27272a] hover:border-[#71717a] text-[#71717a] hover:text-[#fafafa] transition-colors">
                  {p.blacklisted ? 'unblock' : 'blacklist'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function LabTab() {
  return (
    <div className="flex flex-col gap-4">
      <Card icon={<Beaker size={14} />} title="Model Conversion" subtitle="safetensors → GGUF via oul-c">
        <div className="text-[11px] text-[#71717a] mb-3">Upload safetensors weights + config.json → convert to GGUF (Q4_K_M, Q6_K, Q8_0)</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
          <div><label className="text-[10px] uppercase tracking-widest text-[#71717a] block mb-1">Name</label>
            <input placeholder="my-model" className="w-full px-3 py-2 bg-[#09090b] border border-[#27272a] text-xs text-[#fafafa] font-mono focus:outline-none focus:border-[#22c55e]" />
          </div>
          <div><label className="text-[10px] uppercase tracking-widest text-[#71717a] block mb-1">Target</label>
            <select className="w-full px-3 py-2 bg-[#09090b] border border-[#27272a] text-xs text-[#fafafa] font-mono focus:outline-none focus:border-[#22c55e]">
              <option>main</option><option>draft</option>
            </select>
          </div>
          <div><label className="text-[10px] uppercase tracking-widest text-[#71717a] block mb-1">Precision</label>
            <select className="w-full px-3 py-2 bg-[#09090b] border border-[#27272a] text-xs text-[#fafafa] font-mono focus:outline-none focus:border-[#22c55e]">
              <option>q6_k</option><option>q8_0</option><option>q5_k_m</option><option>q4_k_m</option>
            </select>
          </div>
        </div>
        <div className="border border-dashed border-[#27272a] p-6 text-center text-[11px] text-[#71717a] cursor-pointer hover:border-[#71717a] transition-colors">
          drop weights + config.json here
        </div>
      </Card>
      <Card icon={<Database size={14} />} title="Model Inventory" subtitle="registered GGUF models in DB">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between px-3 py-2 border border-[#27272a] bg-[#09090b] text-[11px]">
            <div className="flex items-center gap-3">
              <SBadge ok={true}>registered</SBadge>
              <span className="font-mono text-[#fafafa]">Mini_Allax_1.7-Thinking-q8_0.gguf</span>
            </div>
            <div className="flex gap-2">
              <button className="px-2 py-0.5 text-[10px] font-mono border border-[#27272a] hover:border-[#71717a] text-[#71717a] hover:text-[#fafafa] transition-colors"><span className="flex items-center gap-1"><Zap size={9}/> load</span></button>
              <button className="px-2 py-0.5 text-[10px] font-mono border border-[#ef4444]/30 hover:border-[#ef4444] text-[#ef4444] transition-colors"><span className="flex items-center gap-1"><Trash2 size={9}/> del</span></button>
            </div>
          </div>
          <div className="flex items-center justify-between px-3 py-2 border border-[#27272a] bg-[#09090b] text-[11px]">
            <div className="flex items-center gap-3">
              <SBadge ok={true}>registered</SBadge>
              <span className="font-mono text-[#fafafa]">Mini_Allax_3.1-Q6_K.gguf</span>
            </div>
            <div className="flex gap-2">
              <button className="px-2 py-0.5 text-[10px] font-mono border border-[#27272a] hover:border-[#71717a] text-[#71717a] hover:text-[#fafafa] transition-colors"><span className="flex items-center gap-1"><Zap size={9}/> load</span></button>
              <button className="px-2 py-0.5 text-[10px] font-mono border border-[#ef4444]/30 hover:border-[#ef4444] text-[#ef4444] transition-colors"><span className="flex items-center gap-1"><Trash2 size={9}/> del</span></button>
            </div>
          </div>
        </div>
      </Card>
      <Card icon={<Eye size={14} />} title="Orphan Scan" subtitle="GGUF files on disk not in DB">
        <div className="text-center py-4 text-[11px] text-[#71717a]">
          <span className="text-[#22c55e]">0</span> orphan files detected — filesystem in sync
        </div>
      </Card>
    </div>
  );
}

function ApisTab() {
  const [apis, setApis] = useState(MOCK_APIS);
  const disabled = apis.filter(a => !a.enabled).length;
  const toggle = (key: string) => setApis(prev => prev.map(a => a.key === key ? { ...a, enabled: !a.enabled } : a));
  return (
    <Card icon={<Boxes size={14} />} title="API Endpoints" subtitle={`${apis.length} public primitives · ${disabled} suspended`} actions={<SBadge ok={disabled === 0}>{disabled === 0 ? 'all operational' : `${disabled} off`}</SBadge>}>
      <div className="flex flex-col gap-1">
        {apis.map(a => (
          <div key={a.key} className="flex items-center justify-between px-3 py-2 border border-[#27272a] bg-[#09090b] text-[11px]">
            <div className="flex items-center gap-3">
              <SBadge ok={a.enabled}>{a.enabled ? 'on' : 'off'}</SBadge>
              <span className="font-mono text-[#22c55e] w-20">{a.method}</span>
              <span className="font-mono text-[#fafafa]">{a.path}</span>
              <span className="text-[#71717a] hidden sm:inline">{a.desc}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[#71717a]">{a.pricing === 'free' ? 'free' : `€${a.pricing}`}</span>
              <button onClick={() => toggle(a.key)} className={`px-2 py-0.5 text-[10px] font-mono border transition-colors ${a.enabled ? 'border-[#eab308]/30 text-[#eab308] hover:border-[#eab308]' : 'border-[#22c55e]/30 text-[#22c55e] hover:border-[#22c55e]'}`}>
                <span className="flex items-center gap-1"><Power size={9}/>{a.enabled ? 'kill' : 'enable'}</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function UsersJobsTab() {
  const [users] = useState(MOCK_USERS);
  const jobs = [
    { queue: 'scrape_worker', pending: 3, processing: 1, completed: 12847 },
    { queue: 'monitor_checks', pending: 0, processing: 0, completed: 4521 },
    { queue: 'maps_enrichment', pending: 1, processing: 0, completed: 892 },
  ];
  return (
    <div className="flex flex-col gap-4">
      <Card icon={<Users size={14} />} title="Users" subtitle="manage user accounts + credits">
        <div className="flex flex-col gap-1">
          {users.map(u => (
            <div key={u.id} className="flex items-center justify-between px-3 py-2 border border-[#27272a] bg-[#09090b] text-[11px]">
              <div className="flex items-center gap-3">
                <SBadge ok={u.role === 'super_admin'}>{u.role}</SBadge>
                <span className="font-mono text-[#fafafa]">{u.email}</span>
                <span className="text-[#71717a]">({u.org ?? 'no org'})</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-[#71717a]">€{u.credits.toFixed(2)}</span>
                <span className="text-[#71717a]">joined {u.created}</span>
                <button className="px-2 py-0.5 text-[10px] font-mono border border-[#27272a] hover:border-[#71717a] text-[#71717a] hover:text-[#fafafa] transition-colors">credits</button>
                <button className="px-2 py-0.5 text-[10px] font-mono border border-[#27272a] hover:border-[#71717a] text-[#71717a] hover:text-[#fafafa] transition-colors">role</button>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card icon={<Activity size={14} />} title="Background Jobs" subtitle="Redis Streams + monitor + maps queues">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {jobs.map(j => (
            <div key={j.queue} className="p-3 border border-[#27272a] bg-[#09090b]">
              <div className="text-[11px] font-bold text-[#fafafa] font-mono mb-2">{j.queue}</div>
              <div className="flex flex-col gap-1 text-[10px] text-[#71717a]">
                <div className="flex justify-between"><span>pending</span><span className="text-[#71717a]">{j.pending}</span></div>
                <div className="flex justify-between"><span>processing</span><span className="text-[#71717a]">{j.processing}</span></div>
                <div className="flex justify-between"><span>completed</span><span className="text-[#22c55e]">{j.completed.toLocaleString()}</span></div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ═══ MAIN EXPORT ═══ */

const TABS: Array<{ key: TabKey; label: string; icon: typeof Cpu }> = [
  { key: 'overview', label: 'Overview', icon: Activity },
  { key: 'llms', label: 'LLMs', icon: Cpu },
  { key: 'scraping', label: 'Scraping', icon: Globe },
  { key: 'embeddings', label: 'Embeddings', icon: Search },
  { key: 'proxies', label: 'Proxies', icon: Plug },
  { key: 'lab', label: 'Lab', icon: Beaker },
  { key: 'apis', label: 'APIs', icon: Boxes },
  { key: 'usersjobs', label: 'Users & Jobs', icon: Users },
];

export function AdminPage() {
  const [tab, setTab] = useState<TabKey>('overview');
  return (
    <div className="pt-14 min-h-screen bg-[#09090b] text-[#fafafa]">
      <div className="flex flex-col gap-5 max-w-[88rem] font-mono text-[13px]">
        <HardwareHeader diag={MOCK_DIAG} />
        <header className="flex justify-between items-end gap-4 flex-wrap px-6 pt-2">
          <div>
            <h1 className="text-2xl font-bold text-[#fafafa] tracking-tight" style={{ fontFamily: 'Outfit, sans-serif' }}>Administration</h1>
            <p className="text-[13px] text-[#71717a] mt-1">Engines, scraping, embeddings, proxies, lab, APIs.</p>
          </div>
          {tab === 'scraping' && (
            <button className="px-4 py-2 text-[11px] font-mono font-bold bg-[#22c55e] text-[#000] hover:bg-[#22c55e]/90 transition-colors uppercase tracking-widest flex items-center gap-2">
              <Save size={12}/> Save settings
            </button>
          )}
        </header>
        <nav className="flex flex-wrap gap-0 border-b border-[#27272a] px-6">
          {TABS.map(t => {
            const I = t.icon;
            const active = tab === t.key;
            return (
              <button key={t.key} onClick={() => setTab(t.key)} className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium transition-colors border-b-2 -mb-px ${active ? 'border-[#22c55e] text-[#fafafa]' : 'border-transparent text-[#71717a] hover:text-[#71717a]'}`}>
                <I size={14} />{t.label}
              </button>
            );
          })}
        </nav>
        <div className="px-6 pb-8">
          {tab === 'overview' && <OverviewTab diag={MOCK_DIAG} />}
          {tab === 'llms' && <LlmsTab />}
          {tab === 'scraping' && <ScrapingTab />}
          {tab === 'embeddings' && <EmbeddingsTab />}
          {tab === 'proxies' && <ProxiesTab />}
          {tab === 'lab' && <LabTab />}
          {tab === 'apis' && <ApisTab />}
          {tab === 'usersjobs' && <UsersJobsTab />}
        </div>
      </div>
    </div>
  );
}
