import type { LeadGoogleMaps, LeadExtractData, ContactHit, LeadDecisionMaker } from '../ra-api';

export type EnrichStatus = 'pending' | 'enriching' | 'done' | 'partial';

export type SourceType = 'annuaire' | 'web' | 'national';

export interface ProspectRow {
  key: string;
  name: string;
  domain?: string;
  city?: string;
  address?: string;
  phone?: string;
  email?: string;
  decideur?: { name?: string; role?: string; phone?: string; email?: string };
  localContacts: ContactHit[];
  siteContacts: LeadDecisionMaker[];
  sources: SourceType[];
  status: EnrichStatus;
  gm?: LeadGoogleMaps | null;
  extract?: LeadExtractData;
  siren?: string;
  naf?: string;
  isRge?: boolean;
}

export interface AdvancedOpts {
  limitPerCity: number;
  language: 'fr' | 'en' | 'ar';
  includeWeb: boolean;
  targetRoles: string[];
  excludeInCrm: boolean;
  isMaxMode: boolean;
  isRgeOnly: boolean;
}

export interface UnifiedSearchParams {
  sector: string;
  nafCode: string;
  limit: number;
  includeSirene: boolean;
  opts: AdvancedOpts;
  geoCountries: string[];
  geoRegions: string[];
  geoDepartments: string[];
}

export const DEFAULT_OPTS: AdvancedOpts = {
  limitPerCity: 30,
  language: 'fr',
  includeWeb: false,
  targetRoles: [],
  excludeInCrm: false,
  isMaxMode: true,
  isRgeOnly: false,
};
