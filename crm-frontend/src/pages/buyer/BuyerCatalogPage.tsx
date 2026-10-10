import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, Store, ShoppingCart, Loader2, ArrowUp, ArrowDown, ArrowUpDown,
  ChevronsLeft, ChevronsRight, Filter, Star, ShieldCheck, FileCheck,
  LayoutGrid, List, X, MapPin, Award, Eye, Star as StarIcon,
  Building2, BadgeCheck, ExternalLink, Users, Phone,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/PageHeader';
import { Drawer } from '@/components/ui/Drawer';
import { buyerApi, CatalogArtisan, METIERS } from '@/services/buyer-api';
import { cn } from '@/lib/utils';

const METIER_MAP = new Map(METIERS.map(m => [m.code, m.label]));
const metierLabel = (code: string) => METIER_MAP.get(code) || code;

const cleanDept = (d: string | null) => {
  if (!d) return null;
  const match = d.match(/\b\d{2,3}\b/);
  return match ? match[0] : d.trim();
};

const formatPhone = (p: string | null) => {
  if (!p) return null;
  let digits = p.replace(/\D/g, '');
  if (digits.startsWith('33') && digits.length >= 11) digits = '0' + digits.slice(2);
  if (digits.length === 10) return digits.replace(/(\d{2})(?=\d)/g, '$1 ');
  return p;
};

type SortKey = 'company' | 'contactName' | 'email' | 'phone' | 'department' | 'noteGoogle';
type ViewMode = 'table' | 'cards';

const ACCENT_MAP = {
  blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500' },
  green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500' },
  indigo: { border: 'border-l-indigo-500', iconBg: 'bg-indigo-50 dark:bg-indigo-950', iconText: 'text-indigo-500' },
  amber: { border: 'border-l-amber-500', iconBg: 'bg-amber-50 dark:bg-amber-950', iconText: 'text-amber-500' },
};

const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  accent?: keyof typeof ACCENT_MAP;
}> = ({ label, value, sub, icon, accent = 'indigo' }) => {
  const a = ACCENT_MAP[accent];
  return (
    <div className={cn('border-l-4 transition-all rounded-xl', a.border)}>
      <Card noPadding className="border-l-0 rounded-l-none">
        <div className="py-1.5 px-2 flex justify-between items-start gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">{label}</p>
            <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">{value}</h3>
            {sub && <p className="text-[9px] text-slate-400 font-medium mt-0.5 leading-tight">{sub}</p>}
          </div>
          <div className={cn('p-1 rounded bg-opacity-50', a.iconBg, a.iconText)}>{icon}</div>
        </div>
      </Card>
    </div>
  );
};

export function BuyerCatalogPage() {
  const navigate = useNavigate();

  const [rows, setRows] = useState<CatalogArtisan[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [metier, setMetier] = useState('');
  const [department, setDepartment] = useState('');
  const [isRge, setIsRge] = useState(false);
  const [minRating, setMinRating] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [detailArtisan, setDetailArtisan] = useState<CatalogArtisan | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortConfig, setSortConfig] = useState<{ key: SortKey | null; direction: 'asc' | 'desc' }>({ key: null, direction: 'asc' });

  const searchParams = useMemo(() => ({
    search: search || undefined,
    metier: metier || undefined,
    department: department || undefined,
    isRge: isRge || undefined,
    minRating: minRating || undefined,
    page: currentPage,
    pageSize,
  }), [search, metier, department, isRge, minRating, currentPage, pageSize]);

  const doSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await buyerApi.catalog(searchParams);
      setRows(res.items);
      setTotal(res.total);
      setSelected(new Set());
    } catch (e: any) {
      setError(e?.response?.data?.message || e.message || 'Erreur de recherche');
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => { doSearch(); }, [doSearch]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const sorted = useMemo(() => {
    if (!sortConfig.key) return rows;
    return [...rows].sort((a, b) => {
      let aVal = '', bVal = '';
      if (sortConfig.key === 'noteGoogle') {
        aVal = a.noteGoogle || '0'; bVal = b.noteGoogle || '0';
      } else {
        aVal = String((a as any)[sortConfig.key!] ?? '');
        bVal = String((b as any)[sortConfig.key!] ?? '');
      }
      const cmp = aVal.localeCompare(bVal, 'fr', { numeric: true });
      return sortConfig.direction === 'asc' ? cmp : -cmp;
    });
  }, [rows, sortConfig]);

  const rgeCount = useMemo(() => rows.filter(r => r.isRge).length, [rows]);
  const withPhone = useMemo(() => rows.filter(r => r.phone).length, [rows]);
  const avgRating = useMemo(() => {
    const rated = rows.filter(r => r.noteGoogle && parseFloat(r.noteGoogle) > 0);
    if (!rated.length) return '—';
    return (rated.reduce((s, r) => s + parseFloat(r.noteGoogle || '0'), 0) / rated.length).toFixed(1);
  }, [rows]);

  function handleSort(key: SortKey) {
    setSortConfig(prev => {
      if (prev.key === key) {
        if (prev.direction === 'asc') return { key, direction: 'desc' };
        return { key: null, direction: 'asc' };
      }
      return { key, direction: 'asc' };
    });
  }

  function toggleSelectAll() {
    if (selected.size === sorted.length) setSelected(new Set());
    else setSelected(new Set(sorted.map(r => r.id)));
  }

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function goToCompose() {
    navigate('/buyer/compose', { state: { artisanIds: [...selected], metier, department } });
  }

  function hasActiveFilters() { return search || metier || department || isRge || minRating > 0; }

  function clearFilters() {
    setSearch(''); setMetier(''); setDepartment(''); setIsRge(false); setMinRating(0); setCurrentPage(1);
  }

  const hasCertifications = (r: CatalogArtisan) => {
    if (!r.certifications) return 0;
    if (Array.isArray(r.certifications)) return r.certifications.length;
    if (typeof r.certifications === 'object') return Object.keys(r.certifications).length;
    return 0;
  };

  const googleStars = (note: string | null) => {
    const n = parseFloat(note || '0');
    if (!n) return null;
    return (
      <span className="inline-flex items-center gap-1 text-amber-500" title={`${n.toFixed(1)}/5`}>
        <StarIcon size={12} fill="currentColor" />
        <span className="text-[11px] font-semibold text-slate-600">{n.toFixed(1)}</span>
      </span>
    );
  };

  const docCount = (r: CatalogArtisan) => {
    const certs = hasCertifications(r);
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-500" title="Pièces vérifiées">
        <FileCheck size={12} className="text-indigo-400" />
        {certs > 0 ? `${certs} pièces` : '-'}
      </span>
    );
  };

  function SortHeader({ key: k, label }: { key: SortKey; label: string }) {
    const active = sortConfig.key === k;
    return (
      <div className="flex items-center gap-1 cursor-pointer hover:bg-indigo-50 px-1 -ml-1 rounded transition-colors select-none"
        onClick={() => handleSort(k)} title="Cliquez pour trier">
        <span className="font-bold text-[11px] text-slate-600 uppercase tracking-wider whitespace-nowrap">{label}</span>
        {active ? (
          sortConfig.direction === 'asc'
            ? <ArrowUp size={12} strokeWidth={3} className="text-indigo-500" />
            : <ArrowDown size={12} strokeWidth={3} className="text-indigo-500" />
        ) : (
          <ArrowUpDown size={12} className="opacity-0 group-hover:opacity-40 text-slate-400 transition-opacity" />
        )}
      </div>
    );
  }

  function ArtisanAvatar({ name, className }: { name: string; className?: string }) {
    const initial = (name || '?').charAt(0).toUpperCase();
    const colors = ['bg-indigo-500', 'bg-violet-500', 'bg-blue-500', 'bg-purple-500', 'bg-pink-500', 'bg-cyan-500', 'bg-teal-500', 'bg-rose-500'];
    const colorIdx = name ? name.charCodeAt(0) % colors.length : 0;
    return (
      <div className={`w-9 h-9 rounded-xl ${colors[colorIdx]} flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0 ${className || ''}`}>
        {initial}
      </div>
    );
  }

  function RgeBadge({ isRge: rge }: { isRge: boolean }) {
    if (!rge) return null;
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700">
        <BadgeCheck size={10} /> RGE
      </span>
    );
  }

  function ArtisanCard({ r, compact }: { r: CatalogArtisan; compact?: boolean }) {
    const isSelected = selected.has(r.id);
    return (
      <div onClick={() => compact ? toggle(r.id) : setDetailArtisan(r)}
        className={cn(
          "bg-white/80 backdrop-blur-sm rounded-xl border transition-all cursor-pointer",
          isSelected
            ? "border-indigo-400 ring-2 ring-indigo-200 shadow-lg shadow-indigo-200/50"
            : "border-slate-200/60 hover:border-indigo-200 hover:shadow-md hover:shadow-indigo-100/50"
        )}>
        <div className="p-4">
          <div className="flex items-start gap-3">
            <ArtisanAvatar name={r.company || r.contactName || ''} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-800 truncate">{r.company || r.contactName || 'Sans nom'}</h3>
                <RgeBadge isRge={r.isRge} />
              </div>
              {r.contactName && r.company && <p className="text-[11px] text-slate-500 mt-0.5">{r.contactName}</p>}
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                {r.metiers?.slice(0, 3).map(m => (
                  <span key={m} className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded text-[10px] font-medium">{metierLabel(m)}</span>
                ))}
                {r.department && <span className="text-[10px] text-slate-400 flex items-center gap-0.5"><MapPin size={10} />{cleanDept(r.department)}</span>}
              </div>
              {!compact && (
                <div className="flex items-center gap-3 mt-2 pt-2 border-t border-slate-100">
                  {googleStars(r.noteGoogle)}
                  {docCount(r)}
                  {r.qualiteArtisanale && (
                    <span className="text-[10px] text-slate-400 truncate" title={r.qualiteArtisanale}>
                      <Award size={10} className="inline mr-0.5 text-indigo-400" />Artisan
                    </span>
                  )}
                </div>
              )}
            </div>
            {compact && (
              <input type="checkbox" checked={isSelected} onChange={() => toggle(r.id)}
                onClick={e => e.stopPropagation()}
                className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0" />
            )}
          </div>
          {!compact && r.email && (
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-3 text-xs">
              <span className="text-indigo-600">{r.email}</span>
              {r.phone && <span className="text-slate-500">{formatPhone(r.phone)}</span>}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-12 relative">
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Store size={16} className="text-indigo-500" />
            <div>
              <h1 className="text-sm font-bold text-indigo-600 dark:text-indigo-400 leading-tight">Catalogue artisans</h1>
              <p className="text-[10px] text-indigo-600/70 dark:text-indigo-400/70">Achetez des coordonnées d'artisans certifiés</p>
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">
        {/* ── KPIs ──────────────────────────────────────────────────────── */}
        {!loading && !error && (
          <div className="grid grid-cols-4 gap-3">
            <KpiCard label="Total" value={total} sub="artisans" icon={<Users size={14} />} accent="indigo" />
            <KpiCard label="RGE" value={rgeCount} sub="certifiés" icon={<BadgeCheck size={14} />} accent="green" />
            <KpiCard label="Note moy." value={avgRating} sub="sur 5" icon={<Star size={14} />} accent="amber" />
            <KpiCard label="Avec tel." value={withPhone} sub={`${total > 0 ? Math.round(withPhone / total * 100) : 0}%`} icon={<Phone size={14} />} accent="blue" />
          </div>
        )}

        {/* ── Filters ── */}
        <Card>
          <div className="p-4 space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wider">Recherche</label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input value={search} onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
                    placeholder="Nom, entreprise, email..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all" />
                </div>
              </div>
              <div className="w-44">
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wider">Métier</label>
                <select value={metier} onChange={e => { setMetier(e.target.value); setCurrentPage(1); }}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all">
                  <option value="">Tous</option>
                  {METIERS.map(m => <option key={m.code} value={m.code}>{m.label}</option>)}
                </select>
              </div>
              <div className="w-28">
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wider">Département</label>
                <input value={department} onChange={e => { setDepartment(e.target.value); setCurrentPage(1); }}
                  placeholder="75" maxLength={3}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all" />
              </div>
              <div className="flex items-center gap-4 pb-0.5">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input type="checkbox" checked={isRge} onChange={e => { setIsRge(e.target.checked); setCurrentPage(1); }}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer" />
                  <span className="text-xs font-semibold text-slate-600">RGE</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <Star size={12} className="text-amber-400" />
                  <select value={minRating} onChange={e => { setMinRating(Number(e.target.value)); setCurrentPage(1); }}
                    className="h-7 rounded border border-slate-200 bg-white px-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400">
                    <option value={0}>Toutes notes</option>
                    <option value={4}>4+ ★</option>
                    <option value={3}>3+ ★</option>
                    <option value={2}>2+ ★</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-2 pb-0.5">
                {hasActiveFilters() && (
                  <Button variant="ghost" onClick={clearFilters} className="h-9 text-[11px] px-3">
                    <X size={12} /> Effacer
                  </Button>
                )}
                <Button onClick={() => { setCurrentPage(1); doSearch(); }} isLoading={loading} className="h-9">
                  <Search size={14} /> Rechercher
                </Button>
              </div>
            </div>
          </div>
        </Card>

        {/* ── View toggle + selection bar ── */}
        {!loading && !error && sorted.length > 0 && (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex bg-slate-100 rounded-lg p-0.5">
                <button onClick={() => setViewMode('table')}
                  className={cn("p-1.5 rounded-md transition-colors", viewMode === 'table' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400 hover:text-slate-600')}
                  title="Vue tableau"><List size={16} /></button>
                <button onClick={() => setViewMode('cards')}
                  className={cn("p-1.5 rounded-md transition-colors", viewMode === 'cards' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400 hover:text-slate-600')}
                  title="Vue cartes"><LayoutGrid size={16} /></button>
              </div>
              <span className="text-xs text-slate-500">{total} résultat{total > 1 ? 's' : ''}</span>
            </div>
            <Button onClick={goToCompose} disabled={selected.size === 0} size="sm" className="text-[11px] h-8">
              <ShoppingCart size={13} /> Composer un lot ({selected.size})
            </Button>
          </div>
        )}

        {/* ── Loading ── */}
        {loading && (
          <Card>
            <div className="flex items-center justify-center py-20">
              <Loader2 className="animate-spin text-indigo-500" size={24} />
              <span className="ml-3 text-sm text-slate-500">Recherche en cours...</span>
            </div>
          </Card>
        )}

        {/* ── Error ── */}
        {error && <ErrorState error={new Error(error)} onRetry={doSearch} />}

        {/* ── Empty ── */}
        {!loading && !error && sorted.length === 0 && (
          <Card>
            <div className="flex flex-col items-center py-16 text-center">
              <div className="relative mb-6">
                <div className="w-20 h-20 bg-indigo-50 rounded-full flex items-center justify-center">
                  <Search size={40} className="text-indigo-600/30" />
                </div>
                <div className="absolute -bottom-1 -right-1 w-8 h-8 bg-white rounded-lg shadow-sm flex items-center justify-center border border-slate-100">
                  <Filter size={16} className="text-indigo-600" />
                </div>
              </div>
              <h3 className="text-lg font-black text-slate-900 mb-2 uppercase tracking-tight">Aucun artisan trouvé</h3>
              <p className="text-xs text-slate-500 mb-8 px-6 leading-relaxed font-medium">
                Votre recherche ne retourne aucun résultat. Vérifiez vos critères ou modifiez les filtres.
              </p>
              {hasActiveFilters() && <Button variant="outline" onClick={clearFilters}>Vider les filtres</Button>}
            </div>
          </Card>
        )}

        {/* ── CARD VIEW ── */}
        {!loading && !error && sorted.length > 0 && viewMode === 'cards' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {sorted.map(r => <ArtisanCard key={r.id} r={r} compact />)}
          </div>
        )}

        {/* ── TABLE VIEW ── */}
        {!loading && !error && sorted.length > 0 && viewMode === 'table' && (
          <Card noPadding className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-indigo-50/40">
                    <th className="w-10 px-3 py-3">
                      <input type="checkbox" checked={sorted.length > 0 && selected.size === sorted.length}
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer" />
                    </th>
                    <th className="px-3 py-2 text-left group"><SortHeader key="company" label="Entreprise" /></th>
                    <th className="px-3 py-2 text-left group"><SortHeader key="contactName" label="Contact" /></th>
                    <th className="px-3 py-2 text-left group"><SortHeader key="email" label="Email" /></th>
                    <th className="px-3 py-2 text-left group"><SortHeader key="phone" label="Téléphone" /></th>
                    <th className="px-3 py-2 text-left group"><SortHeader key="department" label="Dépt" /></th>
                    <th className="px-3 py-2 text-center group"><SortHeader key="noteGoogle" label="Note" /></th>
                    <th className="px-3 py-2 text-center w-28"><span className="font-bold text-[11px] text-slate-600 uppercase tracking-wider">Métiers</span></th>
                    <th className="px-3 py-2 text-center w-16"><span className="font-bold text-[11px] text-slate-600 uppercase tracking-wider">Détail</span></th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((r) => (
                    <tr key={r.id}
                      className={cn("border-b border-slate-50 last:border-0 transition-colors cursor-pointer",
                        selected.has(r.id) ? 'bg-indigo-50/60' : 'hover:bg-indigo-50/30')}>
                      <td className="px-3 py-2.5" onClick={e => e.stopPropagation()}>
                        <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          aria-label={`Sélectionner ${r.company || r.contactName || r.id}`} />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <ArtisanAvatar name={r.company || r.contactName || ''} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-slate-800 truncate block max-w-[160px]">{r.company || '-'}</span>
                              <RgeBadge isRge={r.isRge} />
                            </div>
                            {r.categorieEntreprise && <span className="text-[10px] text-slate-400">{r.categorieEntreprise}</span>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 text-[13px]">{r.contactName || '-'}</td>
                      <td className="px-3 py-2.5">
                        {r.email ? <span className="text-indigo-600 text-[13px]">{r.email}</span> : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 text-[13px]">{formatPhone(r.phone) || '-'}</td>
                      <td className="px-3 py-2.5 text-slate-500 text-[13px]">{cleanDept(r.department) || '-'}</td>
                      <td className="px-3 py-2.5 text-center">{googleStars(r.noteGoogle)}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex gap-1 flex-wrap justify-center">
                          {(r.metiers || []).slice(0, 3).map(m => (
                            <span key={m} className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded text-[10px] font-medium">{metierLabel(m)}</span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button onClick={e => { e.stopPropagation(); setDetailArtisan(r); }}
                          className="p-1.5 rounded-lg hover:bg-indigo-100 text-slate-400 hover:text-indigo-600 transition-colors" title="Voir le dossier">
                          <Eye size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* ── Pagination ── */}
        {!loading && !error && sorted.length > 0 && (
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Afficher</span>
                <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                  className="bg-white border border-slate-200 rounded px-1.5 py-0.5 text-[10px] outline-none focus:ring-1 focus:ring-indigo-500">
                  <option value={10}>10</option><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option>
                </select>
                <span className="text-xs text-slate-400">artisans</span>
              </div>
              <div className="h-4 w-px bg-slate-200 hidden sm:block" />
              <span className="text-xs text-slate-500">
                <span className="font-medium text-slate-700">{(currentPage - 1) * pageSize + 1}</span>
                –<span className="font-medium text-slate-700">{Math.min(currentPage * pageSize, total)}</span>
                /<span className="font-medium text-slate-700">{total}</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" disabled={currentPage <= 1 || loading} onClick={() => setCurrentPage(1)} className="h-6 px-1.5 min-w-[28px] text-[10px]" title="Première">
                <ChevronsLeft size={12} />
              </Button>
              <Button variant="outline" disabled={currentPage <= 1 || loading} onClick={() => setCurrentPage(p => Math.max(1, p - 1))} className="h-6 px-2 text-[10px]">
                Précédent
              </Button>
              <div className="flex items-center gap-0.5">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let p: number;
                  if (totalPages <= 5) p = i + 1;
                  else if (currentPage <= 3) p = i + 1;
                  else if (currentPage >= totalPages - 2) p = totalPages - 4 + i;
                  else p = currentPage - 2 + i;
                  return (
                    <button key={p} onClick={() => setCurrentPage(p)}
                      className={cn("w-6 h-6 rounded flex items-center justify-center text-[10px] transition-all",
                        currentPage === p ? 'bg-indigo-600 text-white font-bold shadow-sm' : 'text-slate-500 hover:bg-indigo-50')}>
                      {p}
                    </button>
                  );
                })}
              </div>
              <Button variant="outline" disabled={currentPage >= totalPages || loading} onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} className="h-6 px-2 text-[10px]">
                Suivant
              </Button>
              <Button variant="outline" disabled={currentPage >= totalPages || loading} onClick={() => setCurrentPage(totalPages)} className="h-6 px-1.5 min-w-[28px] text-[10px]" title="Dernière">
                <ChevronsRight size={12} />
              </Button>
            </div>
          </div>
        )}

        {/* ── Floating compose button ── */}
        {!loading && !error && sorted.length > 0 && selected.size > 0 && (
          <div className="sticky bottom-4 flex justify-center z-50">
            <Button onClick={goToCompose} variant="primary" size="lg" className="shadow-lg shadow-indigo-500/20">
              <ShoppingCart size={16} className="mr-2" /> Composer un lot ({selected.size})
            </Button>
          </div>
        )}
      </div>

      {/* ── Artisan Detail Drawer ── */}
      <Drawer isOpen={!!detailArtisan} onClose={() => setDetailArtisan(null)}
        title={
          <div className="flex items-center gap-3 px-6 py-4">
            {detailArtisan && (
              <>
                <ArtisanAvatar name={detailArtisan.company || detailArtisan.contactName || ''} />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{detailArtisan.company || detailArtisan.contactName || 'Sans nom'}</h3>
                    <RgeBadge isRge={detailArtisan.isRge} />
                  </div>
                  {detailArtisan.contactName && <p className="text-xs text-slate-500">{detailArtisan.contactName}</p>}
                </div>
              </>
            )}
          </div>
        }>
        {detailArtisan && (
          <div className="space-y-6 px-6 pb-6">
            <section>
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Coordonnées</h4>
              <div className="grid grid-cols-2 gap-3">
                {detailArtisan.email && (
                  <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase">Email</span>
                    <p className="text-sm font-medium text-indigo-700 mt-0.5">{detailArtisan.email}</p>
                  </div>
                )}
                {detailArtisan.phone && (
                  <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase">Téléphone</span>
                    <p className="text-sm font-medium text-slate-800 mt-0.5">{formatPhone(detailArtisan.phone)}</p>
                  </div>
                )}
                {detailArtisan.address && (
                  <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100 col-span-2">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase">Adresse</span>
                    <p className="text-sm font-medium text-slate-800 mt-0.5">{detailArtisan.address}{detailArtisan.department ? ` (${cleanDept(detailArtisan.department)})` : ''}</p>
                  </div>
                )}
              </div>
            </section>
            <section>
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Métiers</h4>
              <div className="flex flex-wrap gap-1.5">
                {(detailArtisan.metiers || []).map(m => (
                  <span key={m} className="px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-semibold">{metierLabel(m)}</span>
                ))}
              </div>
            </section>
            {(detailArtisan.noteGoogle || detailArtisan.nombreAvis) && (
              <section>
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Avis Google</h4>
                <div className="flex items-center gap-3 p-3 rounded-xl bg-amber-50/50 border border-amber-100">
                  <div className="flex items-center gap-1">
                    <StarIcon size={18} className="text-amber-500" fill="currentColor" />
                    <span className="text-lg font-bold text-slate-800">{parseFloat(detailArtisan.noteGoogle || '0').toFixed(1)}</span>
                  </div>
                  {detailArtisan.nombreAvis && <span className="text-sm text-slate-500">({detailArtisan.nombreAvis} avis)</span>}
                  {detailArtisan.lienGoogleMaps && (
                    <a href={detailArtisan.lienGoogleMaps} target="_blank" rel="noopener noreferrer"
                      className="ml-auto text-indigo-600 hover:text-indigo-800 text-xs font-semibold flex items-center gap-1">
                      Voir <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </section>
            )}
            {hasCertifications(detailArtisan) > 0 && (
              <section>
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Certifications ({hasCertifications(detailArtisan)})</h4>
                <div className="space-y-2">
                  {Array.isArray(detailArtisan.certifications)
                    ? detailArtisan.certifications.map((c: any, i: number) => (
                        <div key={i} className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                          <ShieldCheck size={14} className="text-indigo-500 shrink-0" />
                          <span className="text-xs font-medium text-slate-700">{typeof c === 'string' ? c : c.name || JSON.stringify(c)}</span>
                        </div>
                      ))
                    : typeof detailArtisan.certifications === 'object' &&
                      Object.entries(detailArtisan.certifications).map(([k, v]) => (
                        <div key={k} className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                          <ShieldCheck size={14} className="text-indigo-500 shrink-0" />
                          <span className="text-xs font-medium text-slate-700">{k}</span>
                          <span className="text-[10px] text-slate-400 ml-auto">{String(v)}</span>
                        </div>
                      ))}
                </div>
              </section>
            )}
            {detailArtisan.qualiteArtisanale && (
              <section>
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Qualité</h4>
                <div className="flex items-center gap-2 p-3 rounded-xl bg-indigo-50/50 border border-indigo-100">
                  <Award size={16} className="text-indigo-500 shrink-0" />
                  <span className="text-sm font-medium text-slate-700">{detailArtisan.qualiteArtisanale}</span>
                </div>
              </section>
            )}
            <div className="pt-4 border-t border-slate-200">
              <Button onClick={() => { toggle(detailArtisan.id); setDetailArtisan(null); }}
                variant={selected.has(detailArtisan.id) ? 'outline' : 'primary'} className="w-full">
                {selected.has(detailArtisan.id) ? 'Retirer de la sélection' : 'Ajouter à la sélection'}
              </Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
