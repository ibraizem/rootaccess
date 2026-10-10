//! Moteur économique solaire FR — PUR (aucune IO).
//!
//! Toutes les constantes réglementaires (CAPEX, tarif OA, prime
//! autoconsommation, TVA) transitent par `Assumptions` : RIEN n'est codé
//! en dur ici. Les valeurs par défaut FR vivent côté crm-backend
//! (`solar-defaults.ts`) et sont éditables par l'admin.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Barème par palier de puissance : valeur appliquée si `peak_kwc <= max_kwc`,
/// premier palier correspondant gagnant (paliers triés croissants).
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PowerTier {
    pub max_kwc: f64,
    pub value: f64,
}

/// Sélectionne la valeur du premier palier dont `peak_kwc <= max_kwc`.
/// Si aucun palier ne matche (puissance > tous les paliers), renvoie la
/// valeur du dernier palier.
pub fn tier_value(tiers: &[PowerTier], peak_kwc: f64) -> f64 {
    for t in tiers {
        if peak_kwc <= t.max_kwc {
            return t.value;
        }
    }
    tiers.last().map(|t| t.value).unwrap_or(0.0)
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct Assumptions {
    /// CAPEX €/kWc par palier.
    pub capex_eur_per_kwc: Vec<PowerTier>,
    /// Prix d'achat de l'électricité réseau (€/kWh).
    pub elec_buy_price_eur_kwh: f64,
    /// Inflation annuelle du prix élec (ex. 0.04 = +4%/an).
    pub elec_inflation_pct: f64,
    /// Part de production autoconsommée (0..1).
    pub self_consumption_ratio: f64,
    /// Tarif de revente surplus (EDF OA) €/kWh par palier.
    pub oa_resale_tariff_eur_kwh: Vec<PowerTier>,
    /// Prime à l'autoconsommation €/kWc par palier (versée une fois).
    pub prime_autoconso_eur_per_kwc: Vec<PowerTier>,
    /// Taux de TVA par palier de puissance (0..1).
    pub tva_pct_by_power: Vec<PowerTier>,
    /// Dégradation annuelle des panneaux (ex. 0.005 = -0.5%/an).
    pub panel_degradation_pct_year: f64,
    /// Horizon de simulation (années).
    pub horizon_years: u32,
    /// Taux d'actualisation pour la VAN (ex. 0.04).
    pub discount_rate_pct: f64,
    /// Bornes de normalisation du score (densité prod & payback).
    pub score_prod_density_min: f64, // kWh/m²/an mappé à 0
    pub score_prod_density_max: f64, // kWh/m²/an mappé à 100
    pub score_payback_best_years: f64, // payback mappé à 100
    pub score_payback_worst_years: f64, // payback mappé à 0
    pub score_weight_prod: f64,    // w1
    pub score_weight_payback: f64, // w2
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct Simulation {
    /// CAPEX hors taxes (€).
    pub capex_ht_eur: f64,
    /// TVA appliquée au CAPEX (€), selon le palier de puissance.
    pub tva_eur: f64,
    /// CAPEX TTC (€) = HT + TVA. C'est le montant payé avant prime.
    pub capex_eur: f64,
    pub prime_autoconso_eur: f64,
    pub net_capex_eur: f64,
    pub self_consumed_kwh_year: f64,
    pub surplus_kwh_year: f64,
    pub savings_year_1_eur: f64,
    pub payback_years: f64,
    pub tri_pct: f64,
    pub van_eur: f64,
    /// Cash-flow cumulé année 0..=horizon (longueur horizon+1).
    pub cashflow_cumulative_eur: Vec<f64>,
    /// Rempli par `score()` après coup (0 par défaut ici).
    pub potential_score: u32,
}

/// Flux annuel net (économies+revente) à l'année `y` (1-indexé),
/// avec inflation prix élec et dégradation panneaux.
fn yearly_savings(peak_kwc: f64, production_kwh: f64, a: &Assumptions, y: u32) -> f64 {
    let degr = (1.0 - a.panel_degradation_pct_year).powi((y - 1) as i32);
    let prod = production_kwh * degr;
    let price = a.elec_buy_price_eur_kwh * (1.0 + a.elec_inflation_pct).powi((y - 1) as i32);
    let self_kwh = prod * a.self_consumption_ratio;
    let surplus_kwh = prod - self_kwh;
    let oa = tier_value(&a.oa_resale_tariff_eur_kwh, peak_kwc);
    self_kwh * price + surplus_kwh * oa
}

pub fn simulate(peak_kwc: f64, production_kwh_year: f64, a: &Assumptions) -> Simulation {
    let capex_per_kwc = tier_value(&a.capex_eur_per_kwc, peak_kwc);
    let capex_ht = capex_per_kwc * peak_kwc;
    // CAPEX saisi HT → TTC selon le palier de TVA (≤9 kWc = 10%, sinon 20%).
    let tva_rate = tier_value(&a.tva_pct_by_power, peak_kwc);
    let tva = capex_ht * tva_rate;
    let capex_ttc = capex_ht + tva;
    let prime = tier_value(&a.prime_autoconso_eur_per_kwc, peak_kwc) * peak_kwc;
    let net_capex = (capex_ttc - prime).max(0.0);

    let self_kwh = production_kwh_year * a.self_consumption_ratio;
    let surplus_kwh = production_kwh_year - self_kwh;
    let savings_y1 = yearly_savings(peak_kwc, production_kwh_year, a, 1);

    // Cash-flow cumulé + payback (interpolation linéaire sur l'année de bascule).
    let mut cum = -net_capex;
    let mut cumulative = vec![cum];
    let mut payback = f64::INFINITY;
    let mut van = -net_capex;
    for y in 1..=a.horizon_years {
        let cf = yearly_savings(peak_kwc, production_kwh_year, a, y);
        let prev = cum;
        cum += cf;
        cumulative.push(cum);
        van += cf / (1.0 + a.discount_rate_pct).powi(y as i32);
        if payback.is_infinite() && cum >= 0.0 && cf > 0.0 {
            // fraction d'année : prev<0, cum>=0
            payback = (y - 1) as f64 + (-prev) / cf;
        }
    }

    let tri = irr(net_capex, peak_kwc, production_kwh_year, a);

    Simulation {
        capex_ht_eur: capex_ht,
        tva_eur: tva,
        capex_eur: capex_ttc,
        prime_autoconso_eur: prime,
        net_capex_eur: net_capex,
        self_consumed_kwh_year: self_kwh,
        surplus_kwh_year: surplus_kwh,
        savings_year_1_eur: savings_y1,
        payback_years: payback,
        tri_pct: tri,
        van_eur: van,
        cashflow_cumulative_eur: cumulative,
        potential_score: 0,
    }
}

/// TRI par bissection sur [−0.99, 1.0]. Renvoie 0 si pas de racine nette.
fn irr(net_capex: f64, peak_kwc: f64, production_kwh_year: f64, a: &Assumptions) -> f64 {
    let npv = |rate: f64| -> f64 {
        let mut v = -net_capex;
        for y in 1..=a.horizon_years {
            let cf = yearly_savings(peak_kwc, production_kwh_year, a, y);
            v += cf / (1.0 + rate).powi(y as i32);
        }
        v
    };
    let (mut lo, mut hi) = (-0.99_f64, 1.0_f64);
    if npv(lo) * npv(hi) > 0.0 {
        return 0.0;
    }
    for _ in 0..100 {
        let mid = (lo + hi) / 2.0;
        if npv(lo) * npv(mid) <= 0.0 { hi = mid; } else { lo = mid; }
    }
    (lo + hi) / 2.0
}

fn norm(v: f64, min: f64, max: f64) -> f64 {
    if max <= min { return 0.0; }
    ((v - min) / (max - min)).clamp(0.0, 1.0)
}

/// Score 0–100 = 100 × (w1·norm(densité prod) + w2·norm(rapidité payback)).
/// `prod_density` = production kWh/an ÷ surface m². `payback_years` infini → 0.
pub fn score(prod_density: f64, payback_years: f64, a: &Assumptions) -> u32 {
    let n_prod = norm(prod_density, a.score_prod_density_min, a.score_prod_density_max);
    // payback : best→1, worst→0 (inversé)
    let n_pay = if payback_years.is_finite() {
        1.0 - norm(payback_years, a.score_payback_best_years, a.score_payback_worst_years)
    } else { 0.0 };
    let raw = a.score_weight_prod * n_prod + a.score_weight_payback * n_pay;
    (raw * 100.0).round().clamp(0.0, 100.0) as u32
}

/// Renseigne `potential_score` sur une simulation à partir de la surface.
pub fn apply_score(sim: &mut Simulation, production_kwh_year: f64, surface_m2: f64, a: &Assumptions) {
    let density = if surface_m2 > 0.0 { production_kwh_year / surface_m2 } else { 0.0 };
    sim.potential_score = score(density, sim.payback_years, a);
}

#[cfg(test)]
mod tier_tests {
    use super::*;

    fn tiers() -> Vec<PowerTier> {
        vec![
            PowerTier { max_kwc: 9.0, value: 2200.0 },
            PowerTier { max_kwc: 36.0, value: 1500.0 },
            PowerTier { max_kwc: 100.0, value: 1100.0 },
        ]
    }

    #[test]
    fn tier_value_picks_first_matching() {
        assert_eq!(tier_value(&tiers(), 6.0), 2200.0);
        assert_eq!(tier_value(&tiers(), 9.0), 2200.0);
        assert_eq!(tier_value(&tiers(), 30.0), 1500.0);
        assert_eq!(tier_value(&tiers(), 100.0), 1100.0);
    }

    #[test]
    fn tier_value_above_all_uses_last() {
        assert_eq!(tier_value(&tiers(), 250.0), 1100.0);
    }
}

#[cfg(test)]
mod sim_tests {
    use super::*;

    pub(super) fn assumptions() -> Assumptions {
        Assumptions {
            capex_eur_per_kwc: vec![
                PowerTier { max_kwc: 9.0, value: 2200.0 },
                PowerTier { max_kwc: 36.0, value: 1500.0 },
                PowerTier { max_kwc: 100.0, value: 1100.0 },
            ],
            elec_buy_price_eur_kwh: 0.20,
            elec_inflation_pct: 0.0, // simplifie l'assertion déterministe
            self_consumption_ratio: 0.7,
            oa_resale_tariff_eur_kwh: vec![PowerTier { max_kwc: 100.0, value: 0.078 }],
            prime_autoconso_eur_per_kwc: vec![PowerTier { max_kwc: 100.0, value: 160.0 }],
            tva_pct_by_power: vec![PowerTier { max_kwc: 1000.0, value: 0.20 }],
            panel_degradation_pct_year: 0.0, // simplifie
            horizon_years: 25,
            discount_rate_pct: 0.04,
            score_prod_density_min: 80.0,
            score_prod_density_max: 200.0,
            score_payback_best_years: 4.0,
            score_payback_worst_years: 14.0,
            score_weight_prod: 0.4,
            score_weight_payback: 0.6,
        }
    }

    #[test]
    fn year1_savings_combines_selfconso_and_surplus() {
        // 36 kWc, 41250 kWh/an, autoconso 70%
        // autoconso = 28875 kWh × 0.20 = 5775 €
        // surplus   = 12375 kWh × 0.078 = 965.25 €
        // total ≈ 6740.25 €
        let sim = simulate(36.0, 41250.0, &assumptions());
        assert!((sim.savings_year_1_eur - 6740.25).abs() < 1.0, "got {}", sim.savings_year_1_eur);
        assert_eq!(sim.self_consumed_kwh_year.round(), 28875.0);
        assert_eq!(sim.surplus_kwh_year.round(), 12375.0);
    }

    #[test]
    fn capex_applies_tva_then_subtracts_prime() {
        // CAPEX HT = 36 × 1500 = 54000 ; TVA 20% = 10800 ; TTC = 64800 ;
        // prime = 36 × 160 = 5760 ; net = 64800 - 5760 = 59040
        let sim = simulate(36.0, 41250.0, &assumptions());
        assert_eq!(sim.capex_ht_eur.round(), 54000.0);
        assert_eq!(sim.tva_eur.round(), 10800.0);
        assert_eq!(sim.capex_eur.round(), 64800.0);
        assert_eq!(sim.prime_autoconso_eur.round(), 5760.0);
        assert_eq!(sim.net_capex_eur.round(), 59040.0);
    }

    #[test]
    fn payback_is_net_capex_over_year1_savings_when_flat() {
        // Sans inflation ni dégradation, payback ≈ 59040 / 6740.25 ≈ 8.76 ans
        let sim = simulate(36.0, 41250.0, &assumptions());
        assert!((sim.payback_years - 8.76).abs() < 0.1, "got {}", sim.payback_years);
    }

    #[test]
    fn cashflow_has_horizon_plus_one_points_starting_negative() {
        let sim = simulate(36.0, 41250.0, &assumptions());
        assert_eq!(sim.cashflow_cumulative_eur.len(), 26); // year 0..=25
        assert!(sim.cashflow_cumulative_eur[0] < 0.0); // -net_capex à t0
        assert!(*sim.cashflow_cumulative_eur.last().unwrap() > 0.0); // positif à 25 ans
    }
}

#[cfg(test)]
mod score_tests {
    use super::*;

    // Fixture dupliquée (duplication toléré pour les fixtures de test — cf. plan).
    fn assumptions() -> Assumptions {
        Assumptions {
            capex_eur_per_kwc: vec![
                PowerTier { max_kwc: 9.0, value: 2200.0 },
                PowerTier { max_kwc: 36.0, value: 1500.0 },
                PowerTier { max_kwc: 100.0, value: 1100.0 },
            ],
            elec_buy_price_eur_kwh: 0.20,
            elec_inflation_pct: 0.0,
            self_consumption_ratio: 0.7,
            oa_resale_tariff_eur_kwh: vec![PowerTier { max_kwc: 100.0, value: 0.078 }],
            prime_autoconso_eur_per_kwc: vec![PowerTier { max_kwc: 100.0, value: 160.0 }],
            tva_pct_by_power: vec![PowerTier { max_kwc: 1000.0, value: 0.20 }],
            panel_degradation_pct_year: 0.0,
            horizon_years: 25,
            discount_rate_pct: 0.04,
            score_prod_density_min: 80.0,
            score_prod_density_max: 200.0,
            score_payback_best_years: 4.0,
            score_payback_worst_years: 14.0,
            score_weight_prod: 0.4,
            score_weight_payback: 0.6,
        }
    }

    #[test]
    fn score_is_bounded_0_100() {
        let a = assumptions();
        assert_eq!(score(0.0, f64::INFINITY, &a), 0);   // nul
        assert_eq!(score(10_000.0, 1.0, &a), 100);      // saturé haut
    }

    #[test]
    fn shorter_payback_scores_higher() {
        let a = assumptions();
        let s_fast = score(150.0, 5.0, &a);
        let s_slow = score(150.0, 12.0, &a);
        assert!(s_fast > s_slow);
    }
}
