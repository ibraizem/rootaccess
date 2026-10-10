// Client des endpoints solaires PERSISTANTS du crm-backend (/api/leads/:id/solar/*,
// /api/settings/solar). Distinct de ra-api.ts (preview non persisté via proxy).
//
// NOTE: `api.ts` n'exporte pas d'instance axios brute (son `client` est privé,
// l'export public est la classe `ApiService` via `apiService`). On reconstruit ici
// une instance axios dédiée avec la MÊME config que le client CRM
// (baseURL http://{hostname}:3001/api, cookies Better-Auth, header x-workspace-id),
// pour conserver la sémantique `api.post/get/put` -> { data } attendue par le plan.
import axios from 'axios';
import { cleanWorkspaceId } from '../lib/utils';

const host = globalThis.location?.hostname || 'localhost';
const API_BASE_URL =
  (import.meta as any).env?.VITE_API_URL || `http://${host}:3001/api`;

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // cookies Better-Auth
});

api.interceptors.request.use((config) => {
  const workspaceId = localStorage.getItem('workspaceId');
  if (workspaceId) {
    config.headers['x-workspace-id'] = cleanWorkspaceId(workspaceId);
  }
  return config;
});

export interface SolarAnalysis {
  production_kwh_year: number;
  monthly_kwh: number[];
  irradiation_kwh_m2_year: number;
  specific_yield_kwh_per_kwc: number;
  co2_avoided_kg_year: number;
}
export interface SolarSimulation {
  capex_eur: number;
  capex_ht_eur: number;
  tva_eur: number;
  prime_autoconso_eur: number;
  net_capex_eur: number;
  self_consumed_kwh_year: number;
  surplus_kwh_year: number;
  savings_year_1_eur: number;
  payback_years: number;
  tri_pct: number;
  van_eur: number;
  cashflow_cumulative_eur: number[];
  potential_score: number;
}
export interface SolarResolvedInput {
  lat: number;
  lon: number;
  surface_m2: number;
  peak_kwc: number;
  tilt: number;
  azimuth: number;
  source: string;
}
export interface SolarEstimate {
  input: SolarResolvedInput;
  analysis: SolarAnalysis;
  simulation: SolarSimulation;
}
export interface SolarAssumptions {
  [k: string]: unknown;
}

export const solarApi = {
  async estimateLead(leadId: string): Promise<SolarEstimate> {
    const r = await api.post<SolarEstimate>(`/leads/${leadId}/solar/estimate`);
    return r.data;
  },
  async startBatch(leadIds: string[]): Promise<{ id: string }> {
    const r = await api.post<{ id: string }>(`/leads/solar/batch`, { leadIds });
    return r.data;
  },
  async batchStatus(jobId: string): Promise<any> {
    const r = await api.get(`/leads/solar/batch/${jobId}`);
    return r.data;
  },
  async getConfig(): Promise<{ assumptions: SolarAssumptions }> {
    const r = await api.get(`/settings/solar`);
    return r.data;
  },
  async putConfig(assumptions: SolarAssumptions): Promise<{ assumptions: SolarAssumptions }> {
    const r = await api.put(`/settings/solar`, { assumptions });
    return r.data;
  },
};
