import type { DiscoverDomain, ContactHit, LeadExtractData, PhoneHit } from '../ra-api';
import type { ProspectRow, SourceType } from './types';

const norm = (s?: string) => (s ?? '').trim().toLowerCase();

function fullName(prenom?: string, nom?: string): string | undefined {
  const n = [prenom, nom].map((x) => (x ?? '').trim()).filter(Boolean).join(' ');
  return n || undefined;
}

export function mapDiscoverToRows(domains: DiscoverDomain[], city: string): ProspectRow[] {
  return domains.map((d) => {
    const gm = d.google_maps ?? null;
    const name = (gm?.name || d.domain || gm?.google_maps_url || '').trim();
    const address = gm?.verified_address || undefined;
    const key = d.domain ? `dom:${norm(d.domain)}` : `na:${norm(name)}|${norm(address)}`;
    return {
      key,
      name,
      domain: d.domain || undefined,
      city: city || undefined,
      address,
      phone: gm?.verified_phone || undefined,
      email: undefined,
      decideur: undefined,
      localContacts: [],
      siteContacts: [],
      sources: ['annuaire'],
      status: 'pending',
      gm,
    };
  });
}

export function mapSireneToRows(companies: any[]): ProspectRow[] {
  return companies.map((c) => {
    const key = c.siren ? `sir:${c.siren}` : `na:${norm(c.company)}|${norm(c.city)}`;
    return {
      key,
      name: c.company || '',
      domain: c.website || undefined,
      city: c.city || undefined,
      address: c.address || undefined,
      phone: c.phone || undefined,
      email: undefined,
      decideur: c.leader ? { name: c.leader, role: 'Gérant' } : undefined,
      localContacts: [],
      siteContacts: [],
      sources: ['national'] as SourceType[],
      status: 'pending',
      siren: c.siren,
      naf: c.activitePrincipale,
      isRge: c.isRge,
      gm: c.gmb ? {
        name: c.company,
        rating: c.rating ? parseFloat(c.rating) : undefined,
        review_count: c.userRatingsTotal,
        google_maps_url: c.gmbUrl || '',
        verified_phone: c.phone,
        verified_address: c.address,
      } : null,
    };
  });
}

export function dedupeRows(rows: ProspectRow[]): ProspectRow[] {
  const seen = new Map<string, ProspectRow>();
  for (const r of rows) {
    const existing = seen.get(r.key);
    if (existing) {
      existing.sources = [...new Set([...existing.sources, ...r.sources])] as SourceType[];
      if (!existing.phone && r.phone) existing.phone = r.phone;
      if (!existing.domain && r.domain) existing.domain = r.domain;
      if (!existing.gm && r.gm) existing.gm = r.gm;
      if (!existing.siren && r.siren) existing.siren = r.siren;
      if (!existing.naf && r.naf) existing.naf = r.naf;
      if (!existing.isRge && r.isRge) existing.isRge = r.isRge;
    } else {
      seen.set(r.key, r);
    }
  }
  return [...seen.values()];
}

export function mergeLocal(row: ProspectRow, contacts: ContactHit[]): ProspectRow {
  if (!contacts.length) return row;
  const out: ProspectRow = {
    ...row,
    localContacts: [...contacts],
    sources: [...new Set([...row.sources, 'annuaire' as const])] as SourceType[],
  };
  const firstPhone = contacts.flatMap((c) => c.phones).find((p) => p.number)?.number;
  const withEmail = contacts.find((c) => c.email);
  if (!out.phone && firstPhone) out.phone = firstPhone;
  if (!out.email && withEmail?.email) out.email = withEmail.email;
  if (!out.decideur) {
    const c = withEmail ?? contacts[0];
    const name = fullName(c.prenom, c.nom);
    if (name || c.email) out.decideur = { name, role: c.fonction, email: c.email, phone: c.phones[0]?.number };
  }
  return out;
}

export function mergeExtract(row: ProspectRow, ext: LeadExtractData): ProspectRow {
  const out: ProspectRow = {
    ...row,
    extract: ext,
    siteContacts: [...(ext.contacts ?? [])],
    sources: [...new Set([...row.sources, 'web' as const])] as SourceType[],
  };
  const c = (ext.contacts ?? []).find((x) => x.email) ?? (ext.contacts ?? [])[0];
  if (c) {
    if (!out.email && c.email) out.email = c.email;
    if (!out.phone && c.phone) out.phone = c.phone;
    if (!out.decideur && (c.name || c.email)) out.decideur = { name: c.name, role: c.role, email: c.email, phone: c.phone };
  }
  if (ext.company?.siren && !out.siren) out.siren = ext.company.siren;
  if (ext.company?.code_naf && !out.naf) out.naf = ext.company.code_naf;
  return out;
}

export function rowSortScore(r: ProspectRow): number {
  return (r.phone ? 2 : 0) + (r.email ? 1 : 0);
}

export interface InjectionLead {
  domain: string;
  company: { name: string; phone?: string; siren?: string; siret?: string };
  address?: string;
  city?: string;
  contacts: Array<{ name?: string; email?: string; phone?: string; siren?: string; siret?: string; address?: string }>;
  phones: PhoneHit[];
}

export function buildInjectionLead(row: ProspectRow): InjectionLead {
  const d = row.decideur;
  const siren = row.siren || row.extract?.company?.siren || row.localContacts.find((c) => c.siren)?.siren;
  const contact = d ? [{ name: d.name, email: d.email ?? row.email, phone: d.phone ?? row.phone, siren, address: row.address }] : [];
  return {
    domain: row.domain ?? '',
    company: { name: row.name, phone: row.phone, siren },
    address: row.address,
    city: row.city,
    contacts: contact,
    phones: row.phone ? [{ number: row.phone, source: 'prospection', kind: 'unknown', confidence: 0.5, confirmed: false }] : [],
  };
}
