//! Enrichissement via la table locale `enrichment_contacts`.
use crate::handlers::leads_shared::PhoneHit;
use crate::handlers::leads_sirene::normalize_denomination;
use serde::Serialize;
use sqlx::PgPool;
use utoipa::ToSchema;

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ContactHit {
    pub nom: Option<String>,
    pub prenom: Option<String>,
    pub fonction: Option<String>,
    pub societe: Option<String>,
    pub siren: Option<String>,
    pub siret: Option<String>,
    pub email: Option<String>,
    pub phones: Vec<PhoneHit>,
    pub kind: String,
    pub source_file: String,
    pub confidence: f32,
}

/// Construit les PhoneHit d'une ligne (standard/direct/mobile/fixe), source = fichier.
pub fn row_phones(
    source: &str, confirmed: bool, conf: f32,
    standard: Option<String>, direct: Option<String>, mobile: Option<String>, fixe: Option<String>,
) -> Vec<PhoneHit> {
    let mut out = Vec::new();
    for (num, kind) in [(standard, "standard"), (direct, "direct"), (mobile, "mobile"), (fixe, "fixe")] {
        if let Some(n) = num.filter(|s| !s.trim().is_empty()) {
            if out.iter().any(|p: &PhoneHit| p.number == n) { continue; }
            out.push(PhoneHit { number: n, source: source.to_string(), kind: kind.to_string(), confidence: conf, confirmed });
        }
    }
    out
}

type Row = (Option<String>,Option<String>,Option<String>,Option<String>,Option<String>,Option<String>,
            Option<String>,Option<String>,Option<String>,Option<String>,Option<String>,String,String,f32);

fn map_rows(rows: Vec<Row>) -> Vec<ContactHit> {
    rows.into_iter().map(|r| ContactHit {
        nom: r.0, prenom: r.1, fonction: r.2, societe: r.3, siren: r.4, siret: r.5, email: r.6,
        phones: row_phones(&r.12, r.13 >= 0.9, r.13, r.7, r.8, r.9, r.10),
        kind: r.11, source_file: r.12, confidence: r.13,
    }).collect()
}

const SEL: &str = "nom,prenom,fonction,societe,siren,siret,email,tel_standard,tel_direct,mobile,tel_fixe,kind,source_file";

pub async fn lookup_by_company(
    pool: &PgPool, siren: Option<&str>, siret: Option<&str>, raison_sociale: Option<&str>,
    cp: Option<&str>, ville: Option<&str>,
) -> Result<Vec<ContactHit>, sqlx::Error> {
    if let Some(s) = siret.filter(|x| !x.is_empty()) {
        let rows: Vec<Row> = sqlx::query_as(&format!("SELECT {SEL},0.95::float4 FROM enrichment_contacts WHERE siret=$1 LIMIT 20"))
            .bind(s).fetch_all(pool).await?;
        if !rows.is_empty() { return Ok(map_rows(rows)); }
    }
    if let Some(s) = siren.filter(|x| !x.is_empty()) {
        let rows: Vec<Row> = sqlx::query_as(&format!("SELECT {SEL},0.95::float4 FROM enrichment_contacts WHERE siren=$1 LIMIT 20"))
            .bind(s).fetch_all(pool).await?;
        if !rows.is_empty() { return Ok(map_rows(rows)); }
    }
    if let Some(rs) = raison_sociale.filter(|x| !x.is_empty()) {
        let norm = normalize_denomination(rs);
        let ville_norm = ville.map(normalize_denomination).unwrap_or_default();
        let rows: Vec<Row> = sqlx::query_as(&format!(
            "SELECT {SEL}, similarity(societe_norm,$1)::float4 FROM enrichment_contacts \
             WHERE societe_norm % $1 AND (($2<>'' AND code_postal=$2) OR ($3<>'' AND ville_norm=$3)) \
             ORDER BY similarity(societe_norm,$1) DESC LIMIT 20"))
            .bind(&norm).bind(cp.unwrap_or("")).bind(&ville_norm).fetch_all(pool).await?;
        return Ok(map_rows(rows));
    }
    Ok(Vec::new())
}

pub async fn lookup_by_person(
    pool: &PgPool, nom: &str, prenom: Option<&str>, ville: Option<&str>,
) -> Result<Vec<ContactHit>, sqlx::Error> {
    let nom_norm = normalize_denomination(nom);
    if nom_norm.is_empty() { return Ok(Vec::new()); }
    let ville_norm = ville.map(normalize_denomination).unwrap_or_default();
    let prenom_norm = prenom.map(normalize_denomination).unwrap_or_default();
    let rows: Vec<Row> = sqlx::query_as(&format!(
        "SELECT {SEL}, 0.6::float4 FROM enrichment_contacts \
         WHERE nom_norm % $1 AND ($2='' OR ville_norm=$2) AND ($3='' OR prenom_norm % $3) \
         ORDER BY similarity(nom_norm,$1) DESC LIMIT 20"))
        .bind(&nom_norm).bind(&ville_norm).bind(&prenom_norm).fetch_all(pool).await?;
    Ok(map_rows(rows))
}

/// Cascade : entreprise d'abord, sinon personne. Renvoie au plus 20 hits.
pub async fn enrich_lookup(
    pool: &PgPool, siren: Option<&str>, siret: Option<&str>, raison_sociale: Option<&str>,
    nom: Option<&str>, prenom: Option<&str>, cp: Option<&str>, ville: Option<&str>,
) -> Vec<ContactHit> {
    let mut hits = lookup_by_company(pool, siren, siret, raison_sociale, cp, ville).await.unwrap_or_default();
    if hits.is_empty() {
        if let Some(n) = nom.filter(|x| !x.trim().is_empty()) {
            hits = lookup_by_person(pool, n, prenom, ville).await.unwrap_or_default();
        }
    }
    hits.truncate(20);
    hits
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dedups_and_labels_phones() {
        let p = row_phones("bdd.xlsx", true, 0.9,
            Some("0240852049".into()), Some("0244769303".into()), Some("0666294860".into()), None);
        assert_eq!(p.len(), 3);
        assert!(p.iter().any(|x| x.kind == "mobile" && x.number == "0666294860"));
        let d = row_phones("f", false, 0.5, Some("0102030405".into()), Some("0102030405".into()), None, None);
        assert_eq!(d.len(), 1);
    }
    #[test]
    fn norm_reused_for_company() {
        assert_eq!(normalize_denomination("LYON DIS SAS"), "lyon dis");
    }
}
