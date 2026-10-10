import { describe, it, expect } from 'vitest';
import { mapDiscoverToRows, dedupeRows, mergeLocal, mergeExtract, buildInjectionLead, rowSortScore } from './transform';
import type { ProspectRow } from './types';
import type { DiscoverDomain, ContactHit, LeadExtractData } from '../ra-api';

const dom = (over: Partial<DiscoverDomain> & { gmName?: string; addr?: string; phone?: string }): DiscoverDomain => ({
  domain: over.domain,
  google_maps: over.gmName || over.addr || over.phone ? {
    google_maps_url: 'https://maps.google/x', name: over.gmName, verified_address: over.addr, verified_phone: over.phone,
  } : null,
});

describe('mapDiscoverToRows', () => {
  it('builds rows with maps data and a stable key', () => {
    const rows = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'Plomberie A', addr: '1 rue X, Lyon', phone: '0478000000' })], 'Lyon');
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('Plomberie A');
    expect(rows[0].domain).toBe('a.fr');
    expect(rows[0].phone).toBe('0478000000');
    expect(rows[0].sources).toContain('annuaire');
    expect(rows[0].status).toBe('pending');
    expect(rows[0].key.length).toBeGreaterThan(0);
  });

  it('falls back to google_maps.name when no domain', () => {
    const rows = mapDiscoverToRows([dom({ gmName: 'Sans Site', addr: '2 rue Y' })], 'Lyon');
    expect(rows[0].name).toBe('Sans Site');
    expect(rows[0].domain).toBeUndefined();
  });
});

describe('dedupeRows', () => {
  it('dedupes by domain, then by name+address', () => {
    const a = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A' })], 'Lyon')[0];
    const a2 = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A bis' })], 'Lyon')[0];
    const b = mapDiscoverToRows([dom({ gmName: 'B', addr: '3 rue Z' })], 'Lyon')[0];
    const b2 = mapDiscoverToRows([dom({ gmName: 'B', addr: '3 rue Z' })], 'Lyon')[0];
    expect(dedupeRows([a, a2, b, b2])).toHaveLength(2);
    expect(dedupeRows([a, a2, b, b2])[0].name).toBe('A');
  });
});

describe('mergeLocal', () => {
  it('fills phone/email/decideur from local contacts when missing', () => {
    const row = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A' })], 'Lyon')[0];
    const local: ContactHit[] = [{
      nom: 'Durand', prenom: 'Jean', fonction: 'Gérant', email: 'j@a.fr',
      phones: [{ number: '0611111111', source: 'db', kind: 'mobile', confidence: 0.9, confirmed: false }],
      kind: 'b2b', source_file: 'f.xlsx', confidence: 0.9,
    }];
    const merged = mergeLocal(row, local);
    expect(merged.phone).toBe('0611111111');
    expect(merged.email).toBe('j@a.fr');
    expect(merged.decideur?.name).toBe('Jean Durand');
    expect(merged.sources).toContain('annuaire');
  });

  it('does not overwrite an existing phone', () => {
    const row = { ...mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A', phone: '0478000000' })], 'Lyon')[0] };
    const merged = mergeLocal(row, [{ nom: 'X', phones: [{ number: '0600000000', source: 'db', kind: 'mobile', confidence: 0.5, confirmed: false }], kind: 'b2b', source_file: 'f', confidence: 0.5 }]);
    expect(merged.phone).toBe('0478000000');
  });
});

describe('mergeExtract', () => {
  it('fills email/decideur from the first site contact', () => {
    const row = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A' })], 'Lyon')[0];
    const ext = { domain: 'a.fr', company: { name: 'A' }, contacts: [{ name: 'Marie Martin', role: 'Directrice', email: 'm@a.fr', phone: '0622222222' }], signals: {}, stats: {} } as unknown as LeadExtractData;
    const merged = mergeExtract(row, ext);
    expect(merged.email).toBe('m@a.fr');
    expect(merged.decideur?.name).toBe('Marie Martin');
    expect(merged.sources).toContain('web');
  });
});

describe('buildInjectionLead', () => {
  it('produces the nested shape the backend reads', () => {
    let row = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'Plomberie A', addr: '1 rue X', phone: '0478000000' })], 'Lyon')[0];
    row = mergeExtract(row, { domain: 'a.fr', company: { name: 'Plomberie A', siren: '123' }, contacts: [{ name: 'Jean Durand', email: 'j@a.fr', phone: '0611111111' }], signals: {}, stats: {} } as unknown as LeadExtractData);
    const lead = buildInjectionLead(row);
    expect(lead.domain).toBe('a.fr');
    expect(lead.company.name).toBe('Plomberie A');
    expect(lead.address).toBe('1 rue X');
    expect(lead.contacts[0].email).toBe('j@a.fr');
    expect(lead.contacts[0].name).toBe('Jean Durand');
    expect(lead.phones[0].number).toBe('0478000000');
  });
});

describe('rowSortScore', () => {
  it('ranks contactable rows (phone+email) above the rest', () => {
    const base = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A' })], 'Lyon')[0];
    const full: ProspectRow = { ...base, phone: '01', email: 'e@a.fr' };
    const phoneOnly: ProspectRow = { ...base, phone: '01' };
    const empty: ProspectRow = { ...base };
    expect(rowSortScore(full)).toBeGreaterThan(rowSortScore(phoneOnly));
    expect(rowSortScore(phoneOnly)).toBeGreaterThan(rowSortScore(empty));
  });
});
