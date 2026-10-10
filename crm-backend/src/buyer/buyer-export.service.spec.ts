import { describe, it, expect } from 'vitest';
import { BuyerExportService } from './buyer-export.service';
import { CatalogArtisan } from './dto/catalog-query.dto';

const svc = new BuyerExportService();
const sample: CatalogArtisan[] = [{
  id: '1', company: 'PLOMB EXPRESS', contactName: 'Jean Dupont',
  email: 'j@x.fr', phone: '0600000000', address: '1 rue A, 75001 Paris',
  department: '75', metiers: ['PLOM'],
}];

describe('BuyerExportService.toCsv', () => {
  it('génère un CSV avec entête et coordonnées', () => {
    const csv = svc.toCsv(sample);
    const [header, row] = csv.trim().split('\n');
    expect(header).toContain('company');
    expect(header).toContain('phone');
    expect(header).not.toContain('rcpro');
    expect(row).toContain('PLOMB EXPRESS');
    expect(row).toContain('PLOM');
  });

  it('échappe les champs contenant une virgule', () => {
    const csv = svc.toCsv(sample);
    expect(csv).toContain('"1 rue A, 75001 Paris"');
  });
});
