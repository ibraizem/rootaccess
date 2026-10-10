// Hypothèses solaires FR par défaut. Valeurs de DÉPART à confirmer sur
// l'arrêté tarifaire en vigueur (tarif OA, prime autoconsommation, TVA).
// Éditables par l'admin via PUT /settings/solar — jamais codées en dur ailleurs.
//
// Les clés miroir le DTO Rust `neuro_lib::solar::economics::Assumptions`
// (snake_case) + les facteurs physiques passés à `analyze`.
export const DEFAULT_SOLAR_ASSUMPTIONS = {
  capex_eur_per_kwc: [
    { max_kwc: 9, value: 2200 },
    { max_kwc: 36, value: 1500 },
    { max_kwc: 100, value: 1100 },
    { max_kwc: 500, value: 900 },
  ],
  elec_buy_price_eur_kwh: 0.20,
  elec_inflation_pct: 0.04,
  self_consumption_ratio: 0.7,
  oa_resale_tariff_eur_kwh: [
    { max_kwc: 9, value: 0.13 },
    { max_kwc: 100, value: 0.078 },
    { max_kwc: 500, value: 0.078 },
  ],
  prime_autoconso_eur_per_kwc: [
    { max_kwc: 9, value: 220 },
    { max_kwc: 36, value: 160 },
    { max_kwc: 100, value: 190 },
    { max_kwc: 500, value: 100 },
  ],
  tva_pct_by_power: [
    { max_kwc: 9, value: 0.10 },
    { max_kwc: 1000, value: 0.20 },
  ],
  panel_degradation_pct_year: 0.005,
  horizon_years: 25,
  discount_rate_pct: 0.04,
  score_prod_density_min: 80,
  score_prod_density_max: 200,
  score_payback_best_years: 4,
  score_payback_worst_years: 14,
  score_weight_prod: 0.4,
  score_weight_payback: 0.6,
  // facteurs physiques (passés à analyze)
  exploitable_factor: 0.65,
  kwc_per_m2: 0.18,
  grid_factor_kg_per_kwh: 0.056,
  system_loss_pct: 14,
} as const;

export type SolarAssumptions = typeof DEFAULT_SOLAR_ASSUMPTIONS;
