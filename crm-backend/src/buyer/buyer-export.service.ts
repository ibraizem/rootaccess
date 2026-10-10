import { Injectable } from '@nestjs/common';
import { CatalogArtisan } from './dto/catalog-query.dto';

const COLUMNS: { key: keyof CatalogArtisan; header: string }[] = [
  { key: 'company', header: 'company' },
  { key: 'contactName', header: 'contact_name' },
  { key: 'email', header: 'email' },
  { key: 'phone', header: 'phone' },
  { key: 'address', header: 'address' },
  { key: 'department', header: 'department' },
  { key: 'metiers', header: 'metiers' },
];

function esc(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = Array.isArray(v) ? v.join('|') : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

@Injectable()
export class BuyerExportService {
  toCsv(artisans: CatalogArtisan[]): string {
    const header = COLUMNS.map((c) => c.header).join(',');
    const rows = artisans.map((a) => COLUMNS.map((c) => esc(a[c.key])).join(','));
    return [header, ...rows].join('\n');
  }
}
