// Types Allax Billing
//
// Architecture :
//   - CRM Base (4.90€ HT/mois) — forfait inclus
//   - Add-ons à la carte (AI Agents 49.90€, Voice Agent 19.90€, Social Agent 9.90€, Artisan Reno 29.90€)
//   - Data PAYG : crédits (PRO 0.02€/lead, MAX 0.25€/lead) — top-up
//
// Un seul abonnement Stripe avec line_items multiples.
// Les anciens plans (SOLO/GROWTH/SCALE) sont archivés.

// ── Plan code ──────────────────────────────────────────────────────

export type AllaxPlanCode = 'NONE' | 'CRM_BASE';

// ── Add-on codes ───────────────────────────────────────────────────

export type AllaxAddonCode = 'AI_AGENTS' | 'VOICE_AGENT' | 'ARTISAN_RENO' | 'SOCIAL_AGENT';

// ── Data tier (crédits PAYG) ───────────────────────────────────────

export type DataTier = 'STANDARD' | 'PRO' | 'MAX';

// ── Plan info ──────────────────────────────────────────────────────

export interface AllaxPlanInfo {
  code: AllaxPlanCode;
  priceMonthlyEur: number;
  priceYearlyEur: number;
  label: string;
  features: string[];
}

export const ALLAX_PLANS: Record<AllaxPlanCode, AllaxPlanInfo> = {
  NONE: {
    code: 'NONE',
    priceMonthlyEur: 0,
    priceYearlyEur: 0,
    label: 'Inactif',
    features: [
      'Aucun abonnement actif',
    ],
  },
  CRM_BASE: {
    code: 'CRM_BASE',
    priceMonthlyEur: 4.90,
    priceYearlyEur: 49.00, // 2 mois offerts
    label: 'CRM Base',
    features: [
      'Dashboard & Pipeline',
      'Recherches web illimitées',
      'Contact Lead Pro : €0.02/lead (PAYG)',
      'Contact Lead Max : €0.25/lead (PAYG)',
      'Add-ons optionnels à la carte',
    ],
  },
};

// ── Add-on info ────────────────────────────────────────────────────

export interface AllaxAddonInfo {
  code: AllaxAddonCode;
  priceMonthlyEur: number;
  priceYearlyEur: number;
  label: string;
  description: string;
  features: string[];
  stripePriceKey: string; // env var key: STRIPE_PRICE_ADDON_<key>
}

export const ALLAX_ADDONS: Record<AllaxAddonCode, AllaxAddonInfo> = {
  AI_AGENTS: {
    code: 'AI_AGENTS',
    priceMonthlyEur: 49.90,
    priceYearlyEur: 499.00, // 2 mois offerts
    label: 'Agents IA',
    description: '5 personas IA (Charly, Camille, Axel, Léa, Hugo)',
    features: [
      'Charly — Stratégie',
      'Camille — Sourcing',
      'Axel — Commercial',
      'Léa — Email',
      'Hugo — Exécution',
    ],
    stripePriceKey: 'STRIPE_PRICE_ADDON_AI_AGENTS',
  },
  VOICE_AGENT: {
    code: 'VOICE_AGENT',
    priceMonthlyEur: 19.90,
    priceYearlyEur: 199.00, // 2 mois offerts
    label: 'Agent Voix',
    description: 'Agent vocal IA pour appels sortants',
    features: [
      'Appels automatisés',
      'Script personnalisable',
      'Enregistrement & transcription',
      'RDV auto dans le CRM',
    ],
    stripePriceKey: 'STRIPE_PRICE_ADDON_VOICE_AGENT',
  },
  SOCIAL_AGENT: {
    code: 'SOCIAL_AGENT',
    priceMonthlyEur: 9.90,
    priceYearlyEur: 99.00, // 2 mois offerts
    label: 'Agent Social Media',
    description: 'Agent IA réseaux sociaux (nécessite AI Agents)',
    features: [
      'John — Social Media',
      'Planification 33+ plateformes',
      'Génération de posts IA',
      'Calendrier éditorial unifié',
    ],
    stripePriceKey: 'STRIPE_PRICE_ADDON_SOCIAL_AGENT',
  },
  ARTISAN_RENO: {
    code: 'ARTISAN_RENO',
    priceMonthlyEur: 29.90,
    priceYearlyEur: 299.00, // 2 mois offerts
    label: 'Artisan Réno',
    description: '10K artisans BTP + Buyer Portal',
    features: [
      '10 000 artisans BTP France',
      'Fiches enrichies (RGE, avis, tél)',
      'Buyer Portal (catalogue, compose lots)',
      'CSV export',
    ],
    stripePriceKey: 'STRIPE_PRICE_ADDON_ARTISAN_RENO',
  },
};

// ── Credit packs ───────────────────────────────────────────────────

export interface AllaxCreditPack {
  dataTier: DataTier;
  credits: number; // nb de crédits dans le pack
  priceEur: number; // prix du pack TTC
  perCreditEur: number; // coût unitaire (pour affichage)
  label: string;
}

export const ALLAX_CREDIT_PACKS: AllaxCreditPack[] = [
  { dataTier: 'PRO', credits: 1000, priceEur: 25, perCreditEur: 0.025, label: 'Pack PRO 1K' },
  { dataTier: 'PRO', credits: 3000, priceEur: 60, perCreditEur: 0.020, label: 'Pack PRO 3K' },
  { dataTier: 'PRO', credits: 10000, priceEur: 150, perCreditEur: 0.015, label: 'Pack PRO 10K' },
  { dataTier: 'MAX', credits: 200, priceEur: 50, perCreditEur: 0.25, label: 'Pack MAX 200' },
  { dataTier: 'MAX', credits: 500, priceEur: 100, perCreditEur: 0.20, label: 'Pack MAX 500' },
  { dataTier: 'MAX', credits: 1500, priceEur: 250, perCreditEur: 0.16, label: 'Pack MAX 1.5K' },
];

// ── Data tier helpers ──────────────────────────────────────────────

/// Retourne le dataTier en fonction du plan CRM + add-ons.
export function getDataTier(
  plan: AllaxPlanCode,
  addons: AllaxAddonCode[],
): DataTier {
  if (plan === 'NONE') return 'STANDARD';
  return 'PRO';
}

export function isMaxEnrichment(plan: AllaxPlanCode, addons: AllaxAddonCode[]): boolean {
  return getDataTier(plan, addons) === 'MAX';
}

export function isProEnrichment(plan: AllaxPlanCode, addons: AllaxAddonCode[]): boolean {
  return getDataTier(plan, addons) === 'PRO';
}

// ── Usage snapshot ─────────────────────────────────────────────────

export interface AllaxUsageSnapshot {
  workspaceId: string;
  plan: AllaxPlanCode;
  addons: AllaxAddonCode[];
  periodStart: string;
  periodEnd: string;

  used: {
    standardLeads: number;
    maxLeads: number;
  };

  credits: {
    total: number;
    used: number;
    remaining: number;
  };

  overage: {
    standardLeads: number;
    maxLeads: number;
    totalEur: number;
  };
}

/// Calcule le snapshot d'usage (tout est PAYG, pas de forfait inclus).
export function computeUsageSnapshot(
  workspaceId: string,
  plan: AllaxPlanCode,
  addons: AllaxAddonCode[],
  totalCredits: number,
  usedCredits: number,
  periodStart: Date,
  periodEnd: Date,
  used: { standardLeads: number; maxLeads: number },
): AllaxUsageSnapshot {
  const tier = getDataTier(plan, addons);
  const perCredit = tier === 'MAX' ? 0.25 : 0.02;
  const totalEur = (used.standardLeads + used.maxLeads) * perCredit;

  return {
    workspaceId,
    plan,
    addons,
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    used: { standardLeads: used.standardLeads, maxLeads: used.maxLeads },
    credits: {
      total: totalCredits,
      used: usedCredits,
      remaining: Math.max(0, totalCredits - usedCredits),
    },
    overage: {
      standardLeads: used.standardLeads,
      maxLeads: used.maxLeads,
      totalEur,
    },
  };
}
