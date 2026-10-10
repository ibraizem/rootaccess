// Allax Lead — Découverte : annuaire de commerces Google Maps sélectionnable.
// /v1/leads/discover (Pro) ou /v2/leads/discover (Max). Loss-leader free.

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  ExternalLink,
  Sparkles,
  Star,
  MapPin,
  Search,
  Tag,
  Globe,
  Phone,
  ChevronDown,
  ChevronUp,
  Store,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../components/ui/Toast';
import { raApi, type LeadsDiscoverResponse, type DiscoverDomain } from '../../services/ra-api';
import { PageHeader } from '../../components/PageHeader';

// Clé de sélection stable pour un commerce (domain optionnel).
const selKey = (d: DiscoverDomain): string =>
  d.domain ?? d.google_maps?.name ?? d.google_maps?.google_maps_url ?? '';

const BUSINESS_CHIPS = ['supermarché', 'hypermarché', 'cabinet dentaire', 'restaurant', 'agence SEO'];

export const Discover: React.FC = () => {
  const { error: showError } = useToast();
  const navigate = useNavigate();
  const [industry, setIndustry] = useState('');
  const [location, setLocation] = useState('');
  const [keywords, setKeywords] = useState('');
  const [language, setLanguage] = useState<'fr' | 'en' | 'es' | 'de'>('fr');
  const [limit, setLimit] = useState(30);
  const [tier, setTier] = useState<'pro' | 'max'>('max');
  const [includeWeb, setIncludeWeb] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LeadsDiscoverResponse | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [page, setPage] = useState(0);

  const PAGE_SIZE = 24;
  const domains = result?.domains ?? [];
  const pageCount = Math.ceil(domains.length / PAGE_SIZE);
  const pageDomains = domains.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const isSelected = (d: DiscoverDomain) => selectedKeys.includes(selKey(d));

  const toggleOne = (d: DiscoverDomain, checked: boolean) => {
    const k = selKey(d);
    if (!k) return;
    setSelectedKeys((prev) => (checked ? Array.from(new Set([...prev, k])) : prev.filter((x) => x !== k)));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!industry.trim()) return;
    setLoading(true);
    try {
      setSelectedKeys([]);
      setPage(0);
      const kw = keywords
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const r = await raApi.leadsDiscover(
        {
          industry: industry.trim(),
          location: location.trim() || undefined,
          keywords: kw.length > 0 ? kw : undefined,
          limit,
          language,
          include_web: includeWeb,
        },
        tier === 'max',
      );
      setResult(r);
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  // Commerces sélectionnés (toutes pages) et tri site / sans-site.
  const selectedDomainsList = domains
    .filter((d) => selectedKeys.includes(selKey(d)) && d.domain)
    .map((d) => d.domain as string);
  const selectedWithoutSiteCount =
    selectedKeys.length - domains.filter((d) => selectedKeys.includes(selKey(d)) && d.domain).length;

  return (
    <div className="space-y-4 pb-12 relative">
      {/* Glow decorative element */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/10 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Compass size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Découverte de commerces
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Annuaire Google Maps
              </p>
            </div>
            <Badge variant="default" className="bg-emerald-500/10 text-emerald-600 text-[9px] px-1.5 py-0">
              gratuit
            </Badge>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-6 relative z-10 space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
          Recherchez des commerces par type et par zone. Les commerces sans site web sont inclus. Aucune
          extraction ni facturation tant que vous n'extrayez pas un commerce.
        </p>

        <Card>
          <form onSubmit={submit} className="space-y-5">
            {/* Type de commerce */}
            <div className="space-y-2">
              <Input
                label="Type de commerce"
                placeholder="supermarché, cabinet dentaire, restaurant…"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                disabled={loading}
                required
              />
              <div className="flex flex-wrap gap-1.5">
                {BUSINESS_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={loading}
                    onClick={() => setIndustry(chip)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                      industry === chip
                        ? 'border-indigo-500/60 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-indigo-400/50 hover:text-indigo-600'
                    } disabled:opacity-50`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Zone */}
              <div>
                <Input
                  label="Zone"
                  placeholder="Lyon, 75011 Paris, Île-de-France…"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  disabled={loading}
                />
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 ml-1">
                  Lyon · 75011 · Île-de-France
                </p>
              </div>

              {/* Nombre (range) */}
              <div>
                <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  Nombre de commerces
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={10}
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value))}
                    disabled={loading}
                    className="flex-1 accent-indigo-600 cursor-pointer"
                  />
                  <span className="font-mono text-sm font-bold text-slate-700 dark:text-slate-300 w-8 text-right">
                    {limit}
                  </span>
                </div>
              </div>
            </div>

            {/* Avancé (collapse) */}
            <div className="border-t border-slate-100 dark:border-slate-800/50 pt-3">
              <button
                type="button"
                onClick={() => setAdvancedOpen((o) => !o)}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-indigo-600 transition-colors"
              >
                {advancedOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                Options avancées
              </button>

              {advancedOpen && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                  <Input
                    label="Mots-clés additionnels (virgules)"
                    placeholder="contact, recrutement, tarifs…"
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    disabled={loading}
                  />

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                      Langue de recherche
                    </label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as 'fr' | 'en' | 'es' | 'de')}
                      disabled={loading}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="fr">Français (FR)</option>
                      <option value="en">English (EN)</option>
                      <option value="es">Español (ES)</option>
                      <option value="de">Deutsch (DE)</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                      Offre :
                    </span>
                    <Button
                      type="button"
                      variant={tier === 'pro' ? 'primary' : 'outline'}
                      size="sm"
                      onClick={() => setTier('pro')}
                    >
                      Pro
                    </Button>
                    <Button
                      type="button"
                      variant={tier === 'max' ? 'primary' : 'outline'}
                      size="sm"
                      onClick={() => setTier('max')}
                    >
                      Max
                    </Button>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer md:col-span-3">
                    <input
                      type="checkbox"
                      checked={includeWeb}
                      onChange={(e) => setIncludeWeb(e.target.checked)}
                      disabled={loading}
                      className="w-4 h-4 rounded text-indigo-600 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:ring-indigo-500 focus:ring-2 cursor-pointer accent-indigo-600"
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      Inclure aussi des résultats web (par défaut : Maps uniquement)
                    </span>
                  </label>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={loading}
                disabled={loading || !industry.trim()}
              >
                <Search size={14} className="mr-1.5" /> Rechercher
              </Button>
            </div>
          </form>
        </Card>

        {result && (
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800/50">
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-mono">
                <strong className="font-bold text-slate-700 dark:text-slate-300">{result.total}</strong>{' '}
                commerces · {result.sources.maps_count} POI Maps · {result.sources.search_count} liens web ·{' '}
                {result.latency_ms}ms
              </div>

              <div className="flex flex-col items-end gap-1.5 self-stretch sm:self-auto">
                <div className="flex items-center gap-2 justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const pageKeys = pageDomains.map(selKey).filter(Boolean);
                      const allPageSelected = pageKeys.every((k) => selectedKeys.includes(k));
                      if (allPageSelected) {
                        setSelectedKeys((prev) => prev.filter((x) => !pageKeys.includes(x)));
                      } else {
                        setSelectedKeys((prev) => Array.from(new Set([...prev, ...pageKeys])));
                      }
                    }}
                    className="text-xs py-1.5 px-3"
                  >
                    {pageDomains.length > 0 && pageDomains.every((d) => isSelected(d))
                      ? 'Tout désélectionner (page)'
                      : 'Tout sélectionner (page)'}
                  </Button>

                  {selectedKeys.length > 0 && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={selectedDomainsList.length === 0}
                      onClick={() => {
                        navigate(
                          `/lead/bulk?domains=${encodeURIComponent(selectedDomainsList.join(','))}`,
                        );
                      }}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/20 text-xs py-1.5 px-3 flex items-center gap-1 disabled:opacity-50"
                    >
                      <Sparkles size={12} />
                      Extraire la sélection ({selectedDomainsList.length})
                    </Button>
                  )}
                </div>
                {selectedKeys.length > 0 && selectedWithoutSiteCount > 0 && (
                  <span className="text-[10px] text-amber-600 dark:text-amber-400">
                    {selectedWithoutSiteCount} commerce(s) sans site non extractible(s)
                  </span>
                )}
              </div>
            </div>

            {result.domains.length === 0 ? (
              <Card>
                <p className="text-sm text-slate-500">
                  Aucun commerce trouvé. Essayez un type ou une zone plus large.
                </p>
              </Card>
            ) : (
              <div className="space-y-2">
                {pageDomains.map((d) => {
                  const gm = d.google_maps;
                  const name = gm?.name ?? d.domain ?? '(sans nom)';
                  const k = selKey(d);
                  return (
                    <Card
                      key={k || name}
                      className={`flex flex-col sm:flex-row sm:items-center gap-3 !p-3.5 transition-all duration-200 ${
                        isSelected(d)
                          ? 'border-indigo-500/50 dark:border-indigo-500/40 bg-indigo-500/5'
                          : 'hover:border-blue-500/20'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected(d)}
                        onChange={(e) => toggleOne(d, e.target.checked)}
                        className="w-4 h-4 shrink-0 rounded text-indigo-600 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:ring-indigo-500 focus:ring-2 cursor-pointer accent-indigo-600"
                      />

                      {/* Identité commerce */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Store size={13} className="shrink-0 text-slate-400" />
                          <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {name}
                          </span>
                          {gm?.rating != null && gm?.review_count != null && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                              <Star size={10} className="fill-amber-500 text-amber-500" />
                              {gm.rating.toFixed(1)} ({gm.review_count})
                            </span>
                          )}
                          {gm?.category && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              <Tag size={10} className="text-slate-400" />
                              {gm.category}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <MapPin size={10} className="shrink-0 text-slate-400" />
                            <span className="truncate">
                              {gm?.verified_address ?? 'non disponible'}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Phone size={10} className="shrink-0 text-slate-400" />
                            {gm?.verified_phone ?? 'non disponible'}
                          </span>
                        </div>
                      </div>

                      {/* Site + Maps + extraction */}
                      <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                        {d.domain ? (
                          <a
                            href={`https://${d.domain}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5"
                          >
                            <Globe size={11} /> Site <ExternalLink size={9} />
                          </a>
                        ) : (
                          <Badge variant="outline" className="text-[9px] px-1.5 py-0">
                            pas de site — enrichi limité
                          </Badge>
                        )}
                        {gm?.google_maps_url && (
                          <a
                            href={gm.google_maps_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-indigo-600 hover:underline inline-flex items-center gap-0.5"
                          >
                            <MapPin size={11} /> Maps
                          </a>
                        )}
                        {d.domain && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() =>
                              navigate(`/lead/extract?domain=${encodeURIComponent(d.domain as string)}`)
                            }
                            className="text-xs py-1 px-2.5"
                          >
                            <Sparkles size={11} className="mr-1" /> Extraire
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {pageCount > 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Page {page + 1} / {pageCount} · {domains.length} commerces
                  {selectedKeys.length > 0 && (
                    <span className="ml-2 text-indigo-600 dark:text-indigo-400 font-bold">
                      · {selectedKeys.length} sélectionnés
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="text-xs py-1.5 px-3"
                  >
                    Précédent
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= pageCount - 1}
                    onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                    className="text-xs py-1.5 px-3"
                  >
                    Suivant
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
