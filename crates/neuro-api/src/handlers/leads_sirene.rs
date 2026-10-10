//! Accès au registre INSEE local (`sirene_unite_legale`) pour l'enrichissement V2.

use sqlx::PgPool;

/// Normalise une dénomination pour le matching trigram : minuscules, sans
/// accents, ponctuation → espaces.
///
/// Base (lower + unaccent + ponctuation→espace) identique à la normalisation
/// SQL de `scripts/import_sirene.sh`. En PLUS, côté requête uniquement, on
/// retire en fin de chaîne les formes juridiques (`sarl`, `sas`…) et les tokens
/// d'une seule lettre (issus d'un « S.A. » → « s a »). Cette asymétrie est
/// voulue : les dénominations INSEE stockées ne contiennent déjà pas la forme
/// juridique (elle vit dans `categorie_juridique`), donc nettoyer le nom entrant
/// rapproche du libellé INSEE au lieu de l'en éloigner.
pub fn normalize_denomination(raw: &str) -> String {
    let lowered = raw.to_lowercase();
    let unaccented: String = lowered.chars().map(deaccent_char).collect();
    let spaced: String = unaccented
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { ' ' })
        .collect();
    let mut tokens: Vec<&str> = spaced.split_whitespace().collect();
    const SUFFIXES: &[&str] = &["sas", "sasu", "sarl", "eurl", "sa", "sci", "snc", "scop"];
    while let Some(last) = tokens.last() {
        if SUFFIXES.contains(last) || last.chars().count() == 1 {
            tokens.pop();
        } else {
            break;
        }
    }
    tokens.join(" ")
}

fn deaccent_char(c: char) -> char {
    match c {
        'à' | 'â' | 'ä' | 'á' | 'ã' => 'a',
        'ç' => 'c',
        'è' | 'é' | 'ê' | 'ë' => 'e',
        'î' | 'ï' | 'í' | 'ì' => 'i',
        'ô' | 'ö' | 'ó' | 'ò' | 'õ' => 'o',
        'û' | 'ü' | 'ú' | 'ù' => 'u',
        'ÿ' => 'y',
        'ñ' => 'n',
        other => other,
    }
}

/// Données autoritatives INSEE pour une unité légale.
#[derive(Debug, Clone)]
pub struct SireneRecord {
    pub siren: String,
    pub denomination: Option<String>,
    pub dirigeant: Option<String>,
    pub activite_principale: Option<String>,
    pub tranche_effectifs: Option<String>,
    pub categorie_entreprise: Option<String>,
    pub date_creation: Option<chrono::NaiveDate>,
}

/// Résultat d'un match flou par dénomination.
#[derive(Debug, Clone)]
pub struct FuzzyMatch {
    pub record: SireneRecord,
    pub similarity: f32,
    pub unique: bool,
}

const FUZZY_THRESHOLD: f32 = 0.55;

/// Lookup exact par SIREN (9 chiffres). Autoritaire.
pub async fn lookup_by_siren(pool: &PgPool, siren: &str) -> Result<Option<SireneRecord>, sqlx::Error> {
    let digits: String = siren.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() != 9 {
        return Ok(None);
    }
    let row: Option<(String, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<chrono::NaiveDate>)> =
        sqlx::query_as(
            r#"SELECT siren, denomination,
                      NULLIF(trim(concat_ws(' ', prenom_usuel, nom)), '') AS dirigeant,
                      activite_principale, tranche_effectifs,
                      categorie_entreprise, date_creation
               FROM sirene_unite_legale WHERE siren = $1"#,
        )
        .bind(&digits)
        .fetch_optional(pool)
        .await?;
    Ok(row.map(|r| SireneRecord {
        siren: r.0, denomination: r.1, dirigeant: r.2,
        activite_principale: r.3, tranche_effectifs: r.4, categorie_entreprise: r.5, date_creation: r.6,
    }))
}

/// Match flou par dénomination. Retourne le meilleur candidat + s'il est unique.
pub async fn fuzzy_match_denomination(
    pool: &PgPool,
    company_name: &str,
) -> Result<Option<FuzzyMatch>, sqlx::Error> {
    let norm = normalize_denomination(company_name);
    if norm.len() < 3 {
        return Ok(None);
    }
    let rows: Vec<(String, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<chrono::NaiveDate>, f32)> =
        sqlx::query_as(
            r#"SELECT siren, denomination,
                      NULLIF(trim(concat_ws(' ', prenom_usuel, nom)), '') AS dirigeant,
                      activite_principale, tranche_effectifs,
                      categorie_entreprise, date_creation,
                      similarity(denomination_norm, $1) AS sim
               FROM sirene_unite_legale
               WHERE denomination_norm % $1
               ORDER BY sim DESC
               LIMIT 5"#,
        )
        .bind(&norm)
        .fetch_all(pool)
        .await?;

    let top = match rows.first() {
        Some(r) if r.7 >= FUZZY_THRESHOLD => r,
        _ => return Ok(None),
    };
    let unique = rows.get(1).map(|second| top.7 - second.7 >= 0.15).unwrap_or(true);
    Ok(Some(FuzzyMatch {
        record: SireneRecord {
            siren: top.0.clone(), denomination: top.1.clone(), dirigeant: top.2.clone(),
            activite_principale: top.3.clone(),
            tranche_effectifs: top.4.clone(), categorie_entreprise: top.5.clone(), date_creation: top.6,
        },
        similarity: top.7,
        unique,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_strips_accents_punct_and_legal_form() {
        assert_eq!(normalize_denomination("Société Générale S.A."), "societe generale");
        assert_eq!(normalize_denomination("BOULANGERIE DUPONT SARL"), "boulangerie dupont");
        assert_eq!(normalize_denomination("Café-Théâtre"), "cafe theatre");
    }
}
