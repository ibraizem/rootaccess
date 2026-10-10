import * as XLSX from 'xlsx';
import type { ProspectRow } from './types';

function escCsv(v: string): string {
  if (v == null) return '';
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function gmRow(r: ProspectRow) {
  const g = r.gm;
  return {
    name: r.name,
    city: r.city,
    address: r.address,
    phone: r.phone,
    email: r.email,
    decideur: r.decideur?.name,
    role: r.decideur?.role,
    siren: r.siren,
    naf: r.naf,
    domain: r.domain,
    source: r.sources.join(' + '),
    // Google Maps
    gm_rating: g?.rating,
    gm_review_count: g?.review_count,
    gm_category: g?.category,
    gm_categories: g?.categories?.join('; '),
    gm_google_maps_url: g?.google_maps_url,
    gm_verified_phone: g?.verified_phone,
    gm_verified_address: g?.verified_address,
    gm_hours: g?.hours_text,
    gm_status: g?.status,
    gm_thumbnail: g?.thumbnail_url,
    rge: r.isRge ? 'Oui' : '',
  };
}

export function exportCsv(rows: ProspectRow[], filename = 'leads'): void {
  const data = rows.map(gmRow);
  const headers = Object.keys(data[0]);
  const lines = data.map(r => headers.map(h => escCsv(String((r as any)[h] ?? ''))).join(','));
  const csv = [headers.join(','), ...lines].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportXlsx(rows: ProspectRow[], filename = 'leads'): void {
  const data = rows.map(gmRow).map(r => ({
    Entreprise: r.name,
    Ville: r.city,
    Adresse: r.address,
    'Tel fixe': r.phone,
    'Tel Google': r.gm_verified_phone,
    Email: r.email,
    Décideur: r.decideur,
    Rôle: r.role,
    SIREN: r.siren,
    NAF: r.naf,
    Domaine: r.domain,
    'Note GM': r.gm_rating,
    'Nb avis GM': r.gm_review_count,
    'Catégorie GM': r.gm_category,
    'Catégories GM': r.gm_categories,
    'URL Google Maps': r.gm_google_maps_url,
    'Adresse GM': r.gm_verified_address,
    Horaires: r.gm_hours,
    'Statut GM': r.gm_status,
    RGE: r.rge,
    Source: r.source,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Leads');
  XLSX.writeFile(wb, `${filename}.xlsx`);
}
