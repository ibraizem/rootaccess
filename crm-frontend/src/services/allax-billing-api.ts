// Client API Allax Billing
//
// Endpoints : `/api/allax-billing/*`
// Un seul abonnement Stripe + add-ons + crédits data PAYG.

import axios from 'axios';

// ── Types ──────────────────────────────────────────────────────────

export type AllaxPlanCode = 'NONE' | 'CRM_BASE';
export type AllaxAddonCode = 'AI_AGENTS' | 'ARTISAN_RENO' | 'SOCIAL_AGENT';
export type DataTier = 'STANDARD' | 'PRO' | 'MAX';

export interface AllaxPlanInfo {
  code: AllaxPlanCode;
  priceMonthlyEur: number;
  priceYearlyEur: number;
  included: { standardLeads: number; maxLeads: number };
  label: string;
  features: string[];
}

export interface AllaxAddonInfo {
  code: AllaxAddonCode;
  priceMonthlyEur: number;
  priceYearlyEur: number;
  label: string;
  description: string;
  features: string[];
}

export interface AllaxCreditPack {
  dataTier: DataTier;
  credits: number;
  priceEur: number;
  perCreditEur: number;
  label: string;
}

export interface AllaxCurrentPlan {
  plan: AllaxPlanCode;
  info: AllaxPlanInfo;
  addons: AllaxAddonCode[];
  addonInfos: AllaxAddonInfo[];
  credits: { total: number; used: number; remaining: number };
  stripeSubscriptionId: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  interval?: 'monthly' | 'yearly';
}

export interface AllaxUsageSnapshot {
  workspaceId: string;
  plan: AllaxPlanCode;
  addons: AllaxAddonCode[];
  periodStart: string;
  periodEnd: string;
  used: { standardLeads: number; maxLeads: number };
  credits: { total: number; used: number; remaining: number };
  overage: { standardLeads: number; maxLeads: number; totalEur: number };
}

export interface AllaxCreditBalance {
  total: number;
  used: number;
  remaining: number;
}

// ── Client ─────────────────────────────────────────────────────────

const host = globalThis.location?.hostname || 'localhost';
const CRM_API_URL =
  (import.meta as any).env?.VITE_CRM_API_URL ||
  globalThis.location?.origin ||
  `http://${host}:3002`;

const client = axios.create({
  baseURL: CRM_API_URL,
  timeout: 30000,
  withCredentials: true,
});

// ── API ────────────────────────────────────────────────────────────

export const allaxBillingApi = {
  // Catalogue
  async listPlans(): Promise<AllaxPlanInfo[]> {
    const r = await client.get<AllaxPlanInfo[]>('/api/allax-billing/plans');
    return r.data;
  },

  async listAddons(): Promise<AllaxAddonInfo[]> {
    const r = await client.get<AllaxAddonInfo[]>('/api/allax-billing/addons');
    return r.data;
  },

  async listCreditPacks(): Promise<AllaxCreditPack[]> {
    const r = await client.get<AllaxCreditPack[]>('/api/allax-billing/credit-packs');
    return r.data;
  },

  // État courant
  async getCurrentPlan(): Promise<AllaxCurrentPlan> {
    const r = await client.get<AllaxCurrentPlan>('/api/allax-billing/plan');
    return r.data;
  },

  async getUsage(): Promise<AllaxUsageSnapshot | null> {
    const r = await client.get<AllaxUsageSnapshot | null>('/api/allax-billing/usage');
    return r.data;
  },

  async getCredits(): Promise<AllaxCreditBalance> {
    const r = await client.get<AllaxCreditBalance>('/api/allax-billing/credits');
    return r.data;
  },

  // Checkout abonnement (CRM Base + add-ons)
  async createCheckout(
    addons: AllaxAddonCode[] = [],
    withTrial = false,
    interval: 'monthly' | 'yearly' = 'monthly',
  ): Promise<{ url: string; sessionId: string }> {
    const r = await client.post<{ url: string; sessionId: string }>(
      '/api/allax-billing/checkout',
      { plan: 'CRM_BASE', addons, withTrial, interval },
    );
    return r.data;
  },

  // Checkout crédits (one-shot)
  async purchaseCredits(packIndex: number): Promise<{ url: string; sessionId: string }> {
    const r = await client.post<{ url: string; sessionId: string }>(
      '/api/allax-billing/checkout-credits',
      { packIndex },
    );
    return r.data;
  },

  // Add-ons
  async addAddon(addon: AllaxAddonCode): Promise<void> {
    await client.post('/api/allax-billing/addon/add', { addon });
  },

  async removeAddon(addon: AllaxAddonCode): Promise<void> {
    await client.post('/api/allax-billing/addon/remove', { addon });
  },

  // Cancel / Resume
  async cancel(): Promise<void> {
    await client.post('/api/allax-billing/cancel');
  },

  async resume(): Promise<void> {
    await client.post('/api/allax-billing/resume');
  },

  async switchPlan(plan: 'CRM_BASE'): Promise<void> {
    await client.post('/api/allax-billing/switch', { plan });
  },
};
