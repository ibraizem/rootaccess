// Carte de résultat enrichie pour un lead extrait par Allax Lead.
// Orchestrateur présentationnel (zéro appel réseau). Compose :
//   ResultHeader · FirmographicBlock · SignalsBlock · ContactsBlock · Google Maps · pied sources.
// Réutilisée par : pages/lead/Extract.tsx, pages/lead/Bulk.tsx, pages/lead/History.tsx,
// components/allax/AllaxSection.tsx. Le bouton « Injecter dans le CRM » + CampaignInjectionModal
// restent gérés par les pages appelantes (la carte reste purement présentationnelle).

import React from 'react';
import {
  ExternalLink,
  Star,
  MapPin,
  Phone,
  Globe,
  MapPinned,
  Link as LinkIcon,
  Database,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import type { LeadExtractData, LeadDecisionMaker } from '../../services/ra-api';
import { cn } from '../../lib/utils';
import { ResultHeader } from './result/ResultHeader';
import { FirmographicBlock } from './result/FirmographicBlock';
import { ContactsBlock } from './result/ContactsBlock';
import { SignalsBlock } from './result/SignalsBlock';
import { PhonesBlock } from './result/PhonesBlock';

/** Détermine si un contact est un décideur.
 *  Privilégie le flag backend `is_decision_maker`, retombe sur l'heuristique de rôle.
 *  Export conservé : utilisé par pages/lead/History.tsx. */
export function isDecisionMaker(c: LeadDecisionMaker): boolean {
  if (c.is_decision_maker != null) return c.is_decision_maker;
  if (!c.role) return false;
  const r = c.role.toLowerCase();
  return /(ceo|cto|cfo|coo|cmo|founder|fondateur|directeur|director|head|chief|vp|président|gérant|managing|partner)/i.test(
    r,
  );
}

interface Props {
  data: LeadExtractData;
  className?: string;
}

export const LeadResultCard: React.FC<Props> = ({ data, className }) => {
  const sources = data.enrichment?.sources_used ?? [];

  return (
    <Card className={cn('space-y-5', className)}>
      <ResultHeader
        company={data.company}
        domain={data.domain}
        alreadyInCrm={data.already_in_crm}
        priorityScore={data.priority_score}
      />

      {/* Value proposition + méta-données rapides */}
      {data.company.value_proposition && (
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed italic">
          « {data.company.value_proposition} »
        </p>
      )}
      {(data.company.industry || data.company.size_hint || data.company.website) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {data.company.industry && (
            <span>
              <span className="font-bold uppercase tracking-wider mr-1">Industrie</span>·{' '}
              {data.company.industry}
            </span>
          )}
          {data.company.size_hint && (
            <span>
              <span className="font-bold uppercase tracking-wider mr-1">Taille</span>·{' '}
              {data.company.size_hint}
            </span>
          )}
          {data.company.website && (
            <a
              href={data.company.website.startsWith('http') ? data.company.website : `https://${data.company.website}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
            >
              <Globe size={11} /> {data.company.website}
            </a>
          )}
        </div>
      )}

      <FirmographicBlock company={data.company} enrichment={data.enrichment} />

      {data.signals && <SignalsBlock signals={data.signals} />}

      <ContactsBlock contacts={data.contacts} />

      {data.phones && data.phones.length > 0 && <PhonesBlock phones={data.phones} />}

      {/* Réseaux sociaux */}
      {data.signals?.social_links && data.signals.social_links.length > 0 && (
        <section>
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            <LinkIcon size={12} /> Réseaux sociaux
          </div>
          <div className="flex flex-wrap gap-2">
            {data.signals.social_links.map((link, i) => {
              let label: string;
              if (link.includes('linkedin')) label = 'LinkedIn';
              else if (link.includes('facebook')) label = 'Facebook';
              else if (link.includes('twitter') || link.includes('x.com')) label = 'Twitter / X';
              else if (link.includes('instagram')) label = 'Instagram';
              else if (link.includes('youtube')) label = 'YouTube';
              else if (link.includes('tiktok')) label = 'TikTok';
              else {
                try { label = new URL(link).hostname.replace('www.', ''); }
                catch { label = link; }
              }
              return (
                <a
                  key={i}
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline border border-slate-200/60 dark:border-slate-700/50 rounded-full px-2.5 py-1 bg-white/40 dark:bg-slate-900/40"
                >
                  <ExternalLink size={10} /> {label}
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Google Maps (bloc existant conservé) */}
      {data.google_maps && (
        <section>
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            <MapPin size={12} /> Google Maps
          </div>
          <div className="border border-slate-200/60 dark:border-slate-800/50 rounded-xl p-4 bg-white/40 dark:bg-slate-900/40 space-y-2">
            <div className="flex items-center gap-3">
              {data.google_maps.thumbnail_url && (
                <img
                  src={data.google_maps.thumbnail_url}
                  alt=""
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200/60 dark:border-slate-700/50"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              )}
              <div className="flex-1 min-w-0">
                {data.google_maps.rating != null && data.google_maps.review_count != null && (
                  <div className="flex items-center gap-1.5">
                    <Star size={14} className="text-amber-500 fill-amber-500" />
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {data.google_maps.rating.toFixed(1)} / 5
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-sm text-slate-600 dark:text-slate-300">
                      {data.google_maps.review_count} avis
                    </span>
                  </div>
                )}
                {data.google_maps.category && (
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {data.google_maps.category}
                  </div>
                )}
              </div>
            </div>
            {data.google_maps.verified_address && (
              <div className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <MapPinned size={11} className="shrink-0 text-slate-400 mt-0.5" />
                {data.google_maps.verified_address}
              </div>
            )}
            {data.google_maps.verified_phone && (
              <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <Phone size={11} className="shrink-0 text-slate-400" />
                {data.google_maps.verified_phone}
              </div>
            )}
            {data.google_maps.hours_text && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {data.google_maps.hours_text}
              </div>
            )}
            {data.google_maps.status && (
              <Badge
                variant={data.google_maps.status.toLowerCase().includes('ouvert') ? 'default' : 'destructive'}
                className="text-[10px]"
              >
                {data.google_maps.status}
              </Badge>
            )}
            <a
              href={data.google_maps.google_maps_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline mt-1"
            >
              Voir sur Google Maps <ExternalLink size={11} />
            </a>
          </div>
        </section>
      )}

      {/* Identité visuelle */}
      {((data.company.brand_colors && data.company.brand_colors.length > 0) ||
        (data.company.fonts && data.company.fonts.length > 0)) && (
        <section>
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            Identité visuelle
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {data.company.brand_colors && data.company.brand_colors.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider mr-1">
                  Couleurs
                </span>
                {data.company.brand_colors.map((hex, i) => (
                  <div
                    key={i}
                    className="w-5 h-5 rounded-md border border-slate-200/60 dark:border-slate-700/50"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
            )}
            {data.company.fonts && data.company.fonts.length > 0 && (
              <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="text-[10px] uppercase tracking-wider mr-1">Fonts</span>
                {data.company.fonts.join(', ')}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Pied : sources d'enrichissement + stats ──────────────────── */}
      <footer className="pt-3 border-t border-slate-200/40 dark:border-slate-800/40 space-y-2">
        {sources.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Database size={11} /> Sources
            </span>
            {sources.map((s) => (
              <Badge key={s} variant="outline" className="text-[9px] px-1.5 py-0">
                {s}
              </Badge>
            ))}
          </div>
        )}
        {data.stats && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            <span>Latence {data.stats.latency_ms}ms</span>
            <span>Pages {data.stats.pages_crawled} / {data.stats.pages_discovered}</span>
            <span>Contacts {data.stats.contacts_found ?? data.contacts.length}</span>
            <span>Coût €{data.stats.cost.toFixed(4)}</span>
            {data.from_cache && (
              <span className="text-amber-500">
                Cache hit
                {data.cache_age_seconds != null ? ` (${Math.round(data.cache_age_seconds / 3600)}h)` : ''}
              </span>
            )}
          </div>
        )}
      </footer>
    </Card>
  );
};
