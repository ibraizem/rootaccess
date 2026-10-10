//! Sources d'enrichissement externes scrapées via ra-pilot.
//!
//! Toutes les sources passent par ra-pilot (moat anti-bot). Le parsing réutilise
//! les regex de `neuro_lib::lead_extractor::LeadExtractor` quand c'est possible.

use crate::handlers::leads_enrich::{EnrichInput, EnrichmentSource, FieldCandidate};
use crate::handlers::fetch_strategy::fetch_with_fallback;
use crate::search_engine::WebSearchClient;
use neuro_lib::lead_extractor::LeadExtractor;
use neuro_lib::scrape_pipeline::FetchStrategy;
use neuro_lib::web_search::SearchQuery;
use async_trait::async_trait;

/// Parse une page d'entreprise (HTML+texte) en candidats, en attribuant `source`.
/// Réutilise `LeadExtractor` pour email/téléphone/SIREN/dirigeant.
pub async fn parse_company_page(html: &str, text: &str, source: &str, confidence: f32) -> Vec<FieldCandidate> {
    let extractor = LeadExtractor::new();
    let mut out = Vec::new();
    if let Ok(data) = extractor.extract(html, text).await {
        let mut push = |field: &str, val: Option<String>, conf: f32| {
            if let Some(v) = val.filter(|s| !s.trim().is_empty()) {
                out.push(FieldCandidate { field: field.into(), value: v, source: source.into(), confidence: conf });
            }
        };
        push("siren", data.siren, confidence);
        push("email", data.email, confidence);
        push("telephone", data.phone, confidence);
        push("dirigeant", data.director_name, confidence);
        push("denomination_legale", data.legal_name, confidence);
    }
    out
}

/// Construit l'URL déterministe d'une source pour un SIREN donné, si connue.
fn deterministic_url(source: &str, siren: &str) -> Option<String> {
    let digits: String = siren.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() != 9 { return None; }
    match source {
        "pappers"     => Some(format!("https://www.pappers.fr/entreprise/{digits}")),
        "societe_com" => Some(format!("https://www.societe.com/cgi-bin/search?champs={digits}")),
        _ => None,
    }
}

/// Source générique paramétrée par nom + confiance de base.
pub struct ScrapedSource {
    pub name: &'static str,
    /// Domaine du site (ex `"pappers.fr"`), pour le filtre `site:` et la
    /// sélection du résultat de recherche quand le SIREN est inconnu.
    pub domain: &'static str,
    pub base_confidence: f32,
}

impl ScrapedSource {
    /// Fetch une URL résolue puis parse la page d'entreprise. Toute erreur de
    /// fetch est tolérée (retourne `Ok(Vec::new())`) pour ne pas faire échouer
    /// la cascade entière.
    async fn fetch_and_parse(&self, url: &str) -> Result<Vec<FieldCandidate>, String> {
        let page = match fetch_with_fallback(url, FetchStrategy::aggressive()).await {
            Ok(p) => p,
            Err(_) => return Ok(Vec::new()),
        };
        let html = page.html.as_deref().unwrap_or("");
        let text = if page.content.is_empty() { "" } else { page.content.as_str() };
        Ok(parse_company_page(html, text, self.name, self.base_confidence).await)
    }
}

#[async_trait]
impl EnrichmentSource for ScrapedSource {
    fn name(&self) -> &'static str { self.name }

    async fn fetch(
        &self,
        input: &EnrichInput,
        search: &WebSearchClient,
    ) -> Result<Vec<FieldCandidate>, String> {
        // Chemin déterministe : SIREN connu + URL canonique de la source.
        if let Some(url) = input.siren.as_deref().and_then(|s| deterministic_url(self.name, s)) {
            return self.fetch_and_parse(&url).await;
        }

        // Chemin recherche : pas de SIREN exploitable → on localise la page de
        // l'entreprise sur le domaine de la source via `site:<domaine> "<nom>" <ville>`.
        let Some(name) = input.company_name.as_deref() else {
            return Ok(Vec::new());
        };

        let query = format!(
            "site:{} \"{}\"{}",
            self.domain,
            name,
            input.locality.as_deref().map(|l| format!(" {}", l)).unwrap_or_default(),
        );
        let sq = SearchQuery {
            query,
            location: input.locality.clone(),
            count: 5,
            time_range: None,
            language: Some("fr".into()),
        };

        let results = match search.search(&sq, None).await {
            Ok(r) => r,
            Err(_) => return Ok(Vec::new()),
        };

        // 1er résultat hébergé sur le domaine de la source.
        let Some(hit) = results.into_iter().find(|r| r.url.contains(self.domain)) else {
            return Ok(Vec::new());
        };

        self.fetch_and_parse(&hit.url).await
    }
}

/// Instancie les 4 sources externes.
pub fn external_sources() -> Vec<Box<dyn EnrichmentSource>> {
    vec![
        Box::new(ScrapedSource { name: "pappers", domain: "pappers.fr", base_confidence: 0.85 }),
        Box::new(ScrapedSource { name: "societe_com", domain: "societe.com", base_confidence: 0.80 }),
        Box::new(ScrapedSource { name: "pjpro", domain: "pagesjaunes.fr", base_confidence: 0.70 }),
        Box::new(ScrapedSource { name: "datalegal", domain: "datalegal.fr", base_confidence: 0.70 }),
        Box::new(ScrapedSource { name: "rocketreach", domain: "rocketreach.co", base_confidence: 0.60 }),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn parse_extracts_siren_and_email_from_fixture() {
        let html = r#"<html><body>
            <p>SIREN : 552 100 554</p>
            <p>Contact : contact@example.fr</p>
            <p>Gérant : M. Jean Dupont</p>
        </body></html>"#;
        let text = "SIREN : 552 100 554 Contact : contact@example.fr Gérant : M. Jean Dupont";
        let cands = parse_company_page(html, text, "pappers", 0.85).await;
        assert!(cands.iter().any(|c| c.field == "siren" && c.value.replace(' ', "") == "552100554"));
        assert!(cands.iter().any(|c| c.field == "email" && c.value == "contact@example.fr"));
        assert!(cands.iter().all(|c| c.source == "pappers"));
    }
}
