//! Extracteur de données de leads — réutilisé par `neuro-worker` (jobs.rs)
//! et par le handler HTTP `/v1/leads/extract` (crates/neuro-api/src/handlers/leads.rs).
//!
//! Déplacé depuis `crates/neuro-worker/src/pipeline.rs` vers `neuro-lib` pour
//! que le backend HTTP puisse appeler `LeadExtractor::extract` en sync sans
//! payer le round-trip Redis Streams.

use anyhow::Result;
use neuro_models::entities::LeadData;
use scraper::{Html, Selector};
use tracing::debug;

/// Extracteur de données de leads.
///
/// Analyse un couple `(html, text)` extrait d'une page web pour produire un
/// `LeadData` normalisé : nom, email, téléphone (FR), SIRET/SIREN, adresse,
/// site canonique, code APE/NAF, liens sociaux, technologies détectées.
pub struct LeadExtractor;

impl Default for LeadExtractor {
    fn default() -> Self {
        Self
    }
}

impl LeadExtractor {
    /// Crée un nouvel extracteur.
    pub fn new() -> Self {
        Self
    }

    /// Extrait toutes les données de lead depuis le HTML et le texte.
    pub async fn extract(&self, html: &str, text: &str) -> Result<LeadData> {
        let name;
        let address;
        let website;
        let social_links;
        
        {
            let document = Html::parse_document(html);
            name = self.extract_company_name(&document, text);
            address = self.extract_address(&document, text);
            website = self.extract_website(&document);
            social_links = self.extract_social_links(&document);
        }

        let mut email = self.extract_email(text);
        if let Some(ref e) = email {
            if !self.verify_email_mx(e).await {
                debug!("Email MX validation failed for {}: dropping", e);
                email = None;
            }
        }

        let phone = self.extract_phone(text);
        let siret = self.extract_siret(text);
        let siren = self.extract_siren(text);
        let activity_code = self.extract_activity_code(text);
        let activity_label = self.extract_activity_label(text);
        let extracted_technologies = self.extract_technologies(html);

        // Enrichissement mentions légales
        let legal_name = self.extract_legal_name(text);
        let legal_form = self.extract_legal_form(text);
        let rcs_number = self.extract_rcs_number(text);
        let tva_number = self.extract_tva_number(text);
        let capital = self.extract_capital(text);
        let director_name = self.extract_director_name(text);

        Ok(LeadData {
            name,
            email,
            phone,
            siret,
            siren,
            address,
            website,
            activity_code,
            activity_label,
            social_links: Some(social_links),
            extracted_technologies: Some(extracted_technologies),
            legal_name,
            legal_form,
            rcs_number,
            tva_number,
            capital,
            director_name,
            company_value_proposition: None,
            role: None,
        })
    }

    fn extract_company_name(&self, document: &Html, text: &str) -> Option<String> {
        let selectors = [
            "h1",
            "title",
            ".company-name",
            "[class*='company']",
            "[class*='societe']",
            "[class*='entreprise']",
        ];

        for selector_str in &selectors {
            if let Ok(selector) = Selector::parse(selector_str) {
                if let Some(element) = document.select(&selector).next() {
                    let text = element.text().collect::<String>().trim().to_string();
                    if !text.is_empty() && text.len() < 100 {
                        debug!("Nom d'entreprise trouvé via sélecteur {}: {}", selector_str, text);
                        return Some(text);
                    }
                }
            }
        }

        let lines: Vec<&str> = text.lines().collect();
        if !lines.is_empty() {
            let first_line = lines[0].trim();
            if !first_line.is_empty() && first_line.len() < 100 {
                debug!("Nom d'entreprise trouvé dans première ligne: {}", first_line);
                return Some(first_line.to_string());
            }
        }

        None
    }

    fn extract_email(&self, text: &str) -> Option<String> {
        let email_regex = regex::Regex::new(
            r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}"
        ).ok()?;

        let emails: Vec<String> = email_regex
            .find_iter(text)
            .filter(|m| {
                let email = m.as_str().to_lowercase();
                !email.ends_with("@example.com") &&
                !email.ends_with("@test.com") &&
                !email.contains("noreply") &&
                !email.contains("no-reply")
            })
            .map(|m| m.as_str().to_lowercase())
            .collect();

        let email = emails.into_iter().next();
        if let Some(ref e) = email {
            debug!("Email trouvé: {}", e);
        }
        email
    }

    /// Vérifie la présence d'un enregistrement MX pour le domaine de l'email
    async fn verify_email_mx(&self, email: &str) -> bool {
        let Some((_, domain)) = email.split_once('@') else {
            return false;
        };
        
        match hickory_resolver::TokioAsyncResolver::tokio_from_system_conf() {
            Ok(resolver) => {
                match resolver.mx_lookup(domain).await {
                    Ok(lookup) => lookup.iter().next().is_some(),
                    Err(_) => false,
                }
            }
            Err(_) => {
                // Fallback: si on ne peut pas charger la config système, on accepte l'email
                true
            }
        }
    }

    fn extract_phone(&self, text: &str) -> Option<String> {
        let patterns = [
            r"(?:(?:\+|00)33|0)\s*[1-9](?:[\s.-]*\d{2}){4}",
            r"\+33\s*[1-9](?:[\s.-]*\d{2}){4}",
        ];

        for pattern in &patterns {
            if let Ok(regex) = regex::Regex::new(pattern) {
                if let Some(m) = regex.find(text) {
                    let phone = m.as_str().to_string();
                    let cleaned = phone
                        .replace(" ", "")
                        .replace("-", "")
                        .replace(".", "");
                    if cleaned.len() >= 10 {
                        debug!("Téléphone trouvé: {}", phone);
                        return Some(phone);
                    }
                }
            }
        }

        None
    }

    fn extract_siret(&self, text: &str) -> Option<String> {
        let siret_regex = regex::Regex::new(r"\b\d{3}\s*\d{3}\s*\d{3}\s*\d{5}\b").ok()?;

        let sirets: Vec<String> = siret_regex
            .find_iter(text)
            .map(|m| {
                m.as_str()
                    .replace(" ", "")
                    .replace("-", "")
            })
            .filter(|s| s.len() == 14)
            .collect();

        let siret = sirets.into_iter().next();
        if let Some(ref s) = siret {
            debug!("SIRET trouvé: {}", s);
        }
        siret
    }

    fn extract_siren(&self, text: &str) -> Option<String> {
        let siren_regex = regex::Regex::new(r"\b\d{3}\s*\d{3}\s*\d{3}\b").ok()?;

        let sirens: Vec<String> = siren_regex
            .find_iter(text)
            .map(|m| {
                m.as_str()
                    .replace(" ", "")
                    .replace("-", "")
            })
            .filter(|s| s.len() == 9)
            .collect();

        let siren = sirens.into_iter().next();
        if let Some(ref s) = siren {
            debug!("SIREN trouvé: {}", s);
        }
        siren
    }

    fn extract_address(&self, _document: &Html, text: &str) -> Option<String> {
        let address_keywords = ["adresse", "address", "siège", "siege social", "headquarters"];

        for keyword in &address_keywords {
            if let Some(pos) = text.to_lowercase().find(keyword) {
                let start = pos.saturating_sub(50);
                let end = (pos + 200).min(text.len());
                let start = (start..text.len()).find(|&i| text.is_char_boundary(i)).unwrap_or(0);
                let end = (end..=text.len()).find(|&i| text.is_char_boundary(i)).unwrap_or(text.len());
                let snippet = &text[start..end];

                let address_regex = regex::Regex::new(
                    r"\d+\s+(?:rue|avenue|boulevard|bd|av|chemin|place|impasse|allée)\s+[^,\n]{5,100}",
                ).ok()?;

                if let Some(m) = address_regex.find(snippet) {
                    let address = m.as_str().trim().to_string();
                    debug!("Adresse trouvée: {}", address);
                    return Some(address);
                }
            }
        }

        let address_regex = regex::Regex::new(
            r"\d+\s+(?:rue|avenue|boulevard|bd|av|chemin|place|impasse|allée)\s+[^,\n]{5,100}",
        ).ok()?;

        let address = address_regex
            .find(text)
            .map(|m| m.as_str().trim().to_string());

        if let Some(ref a) = address {
            debug!("Adresse trouvée (générique): {}", a);
        }
        address
    }

    fn extract_website(&self, document: &Html) -> Option<String> {
        let selector = Selector::parse("link[rel='canonical']").ok()?;

        let website = document
            .select(&selector)
            .next()
            .and_then(|e| e.value().attr("href"))
            .map(|s| s.to_string());

        if let Some(ref w) = website {
            debug!("Site web trouvé: {}", w);
        }
        website
    }

    fn extract_activity_code(&self, text: &str) -> Option<String> {
        let naf_regex = regex::Regex::new(r"\b\d{2}\.?\d{2}\.?\d{2}\b").ok()?;

        let codes: Vec<String> = naf_regex
            .find_iter(text)
            .map(|m| m.as_str().replace(".", ""))
            .filter(|s| s.len() == 6)
            .collect();

        let code = codes.into_iter().next();
        if let Some(ref c) = code {
            debug!("Code activité trouvé: {}", c);
        }
        code
    }

    fn extract_activity_label(&self, text: &str) -> Option<String> {
        // Cherche un label d'activité après des mots-clés courants.
        let keywords = [
            "activité", "activite", "secteur d'activité", "objet social",
            "code ape", "code naf", "activité principale",
        ];
        let lower = text.to_lowercase();
        for kw in &keywords {
            if let Some(pos) = lower.find(kw) {
                let after = &text[(pos + kw.len()).min(text.len())..];
                // Skip séparateurs (: , espace, tiret)
                let trimmed = after.trim_start_matches(|c: char| c == ':' || c == '-' || c == '–' || c.is_whitespace());
                // Prend la première ligne non-vide (max 120 chars)
                if let Some(line) = trimmed.lines().next() {
                    let label = line.trim();
                    // Skip si c'est un code numérique (déjà capté par activity_code)
                    if !label.is_empty() && label.len() < 120
                        && !label.chars().all(|c| c.is_ascii_digit() || c == '.' || c == ' ')
                    {
                        debug!("Label activité trouvé via '{}': {}", kw, label);
                        return Some(label.to_string());
                    }
                }
            }
        }
        None
    }

    fn extract_social_links(&self, document: &Html) -> Vec<String> {
        let mut links = Vec::new();
        let platforms = ["linkedin.com", "twitter.com", "x.com", "facebook.com", "instagram.com"];

        let selector = Selector::parse("a[href]").unwrap();

        for element in document.select(&selector) {
            if let Some(href) = element.value().attr("href") {
                for platform in &platforms {
                    if href.contains(platform) && !links.contains(&href.to_string()) {
                        debug!("Lien social trouvé: {} ({})", href, platform);
                        links.push(href.to_string());
                        break;
                    }
                }
            }
        }

        links
    }

    fn extract_technologies(&self, html: &str) -> Vec<String> {
        let mut techs = Vec::new();
        let indicators = [
            ("WordPress", "wp-content"),
            ("Shopify", "cdn.shopify.com"),
            ("Wix", "wix.com"),
            ("Squarespace", "squarespace.com"),
            ("Drupal", "drupal"),
            ("Joomla", "joomla"),
            ("Magento", "magento"),
            ("React", "data-reactroot"),
            ("Vue.js", "vue.js"),
            ("Angular", "ng-app"),
            ("Bootstrap", "bootstrap.min.css"),
            ("jQuery", "jquery.min.js"),
        ];

        for (name, indicator) in &indicators {
            if html.contains(indicator) && !techs.contains(&name.to_string()) {
                debug!("Technologie détectée: {}", name);
                techs.push(name.to_string());
            }
        }

        techs
    }

    // ── Extracteurs mentions légales ─────────────────────────────────────

    /// Extrait la raison sociale depuis le bloc mentions légales.
    /// Patterns FR : "Raison sociale", "Dénomination sociale", "Dénomination".
    fn extract_legal_name(&self, text: &str) -> Option<String> {
        let keywords = [
            "raison sociale",
            "dénomination sociale",
            "denomination sociale",
            "dénomination",
            "denomination",
            "company name",
            "registered name",
            "firmenname",
        ];
        self.extract_field_after_keyword(text, &keywords, 120)
    }

    /// Extrait la forme juridique (SAS, SARL, EURL, SA, SCI, etc.).
    fn extract_legal_form(&self, text: &str) -> Option<String> {
        // Approche 1 : cherche un label explicite.
        let keywords = [
            "forme juridique",
            "forme sociale",
            "statut juridique",
            "legal form",
            "company type",
            "rechtsform",
        ];
        if let Some(found) = self.extract_field_after_keyword(text, &keywords, 80) {
            return Some(found);
        }

        // Approche 2 : détection directe d'un acronyme juridique FR dans le texte.
        let forms_regex = regex::Regex::new(
            r"(?i)\b(Société par actions simplifiée(?:\s+unipersonnelle)?|Société à responsabilité limitée|Entreprise individuelle|Société anonyme|Société civile immobilière|Société en nom collectif|Auto[- ]?entrepreneur|Micro[- ]?entreprise|SASU|SAS|SARL|EURL|SA|SCI|SNC|EI|SCA|SCOP|LLC|Inc\.?|Corp\.?|Ltd\.?|PLC|GmbH(?: & Co\. KG)?|AG|UG)\b"
        ).ok()?;

        if let Some(m) = forms_regex.find(text) {
            let form = m.as_str().trim().to_string();
            debug!("Forme juridique trouvée: {}", form);
            return Some(form);
        }

        None
    }

    /// Extrait le numéro RCS (ex: "Nice A 100402999", "Paris B 812345678").
    fn extract_rcs_number(&self, text: &str) -> Option<String> {
        // Cherche d'abord via un label explicite.
        let keywords = [
            "rcs",
            "registre du commerce",
            "répertoire des métiers",
            "repertoire des metiers",
            "inscription au rcs",
            "n° d'inscription au rcs",
            "company number",
            "registered in england",
            "handelsregister",
            "amtsgericht",
            "hrb",
            "hra",
            "ein",
            "employer identification number",
        ];
        if let Some(found) = self.extract_field_after_keyword(text, &keywords, 60) {
            // Valide que ça ressemble à un RCS (ville + lettre + numéro)
            let rcs_re = regex::Regex::new(
                r"(?i)([A-ZÀ-Ÿa-zà-ÿ\-\s]+[A-D]\s*\d{6,12})"
            ).ok()?;
            if let Some(m) = rcs_re.find(&found) {
                debug!("RCS trouvé: {}", m.as_str());
                return Some(m.as_str().trim().to_string());
            }
            // Retourne quand même le texte brut s'il est court
            if found.len() < 40 {
                return Some(found);
            }
        }

        // Approche directe : regex RCS classique dans tout le texte.
        let rcs_re = regex::Regex::new(
            r"(?i)(?:RCS|R\.C\.S\.?|HRB|HRA)\s+([A-ZÀ-Ÿa-zà-ÿ\-]+\s+[A-D]?\s*\d{3,12})"
        ).ok()?;
        if let Some(caps) = rcs_re.captures(text) {
            if let Some(m) = caps.get(1) {
                let rcs = m.as_str().trim().to_string();
                debug!("RCS trouvé (direct): {}", rcs);
                return Some(rcs);
            }
        }
        None
    }

    /// Extrait le numéro de TVA intracommunautaire (ex: "FR50100402999").
    fn extract_tva_number(&self, text: &str) -> Option<String> {
        // Regex TVA française, anglaise, allemande etc.
        let tva_re = regex::Regex::new(
            r"(?i)\b(?:FR\s?\d{2}\s?\d{3}\s?\d{3}\s?\d{3}|GB\s?\d{3}\s?\d{4}\s?\d{2}(?:\s?\d{3})?|DE\s?\d{9})\b"
        ).ok()?;

        if let Some(m) = tva_re.find(text) {
            let tva = m.as_str().replace(' ', "").to_uppercase();
            debug!("TVA/VAT trouvée: {}", tva);
            return Some(tva);
        }
        None
    }

    /// Extrait le capital social (ex: "10 000 €", "50000 euros").
    fn extract_capital(&self, text: &str) -> Option<String> {
        let keywords = [
            "capital social",
            "capital de",
            "au capital",
            "share capital",
            "stammkapital",
        ];
        if let Some(found) = self.extract_field_after_keyword(text, &keywords, 40) {
            // Valide que ça contient un montant.
            let amount_re = regex::Regex::new(
                r"[\d][\d\s.,]+\s*(?:€|euros?|EUR)?"
            ).ok()?;
            if let Some(m) = amount_re.find(&found) {
                let capital = m.as_str().trim().to_string();
                if !capital.is_empty() {
                    debug!("Capital trouvé: {}", capital);
                    return Some(capital);
                }
            }
            return Some(found);
        }
        None
    }

    /// Extrait le nom du dirigeant / directeur de la publication.
    fn extract_director_name(&self, text: &str) -> Option<String> {
        let keywords = [
            "directeur de la publication",
            "directeur de la rédaction",
            "directeur de publication",
            "responsable de la publication",
            "gérant",
            "gerant",
            "président",
            "president",
            "représentant légal",
            "representant legal",
        ];
        if let Some(found) = self.extract_field_after_keyword(text, &keywords, 80) {
            // Nettoie les préfixes courants ("Monsieur", "Madame", "M.", "Mme")
            let cleaned = found
                .trim_start_matches("Monsieur ")
                .trim_start_matches("Madame ")
                .trim_start_matches("M. ")
                .trim_start_matches("Mme ")
                .trim_start_matches("Mr ")
                .trim();
            // Vérifie que c'est plausible (au moins 2 chars, pas un numéro)
            if cleaned.len() >= 2
                && !cleaned.chars().all(|c| c.is_ascii_digit() || c.is_whitespace())
            {
                debug!("Directeur trouvé: {}", cleaned);
                return Some(cleaned.to_string());
            }
        }
        None
    }

    // ── Helper générique pour extraction post-keyword ────────────────────

    /// Cherche un des `keywords` (case-insensitive) dans `text`, puis
    /// retourne le contenu qui suit (après `:`, `–`, espace) jusqu'à la fin
    /// de la ligne, tronqué à `max_len` chars.
    fn extract_field_after_keyword(
        &self,
        text: &str,
        keywords: &[&str],
        max_len: usize,
    ) -> Option<String> {
        let lower = text.to_lowercase();
        for kw in keywords {
            if let Some(pos) = lower.find(kw) {
                let after = &text[(pos + kw.len()).min(text.len())..];
                // Skip séparateurs (: , –, espace, newline)
                let trimmed = after.trim_start_matches(|c: char| {
                    c == ':' || c == '–' || c == '-' || c == '\n' || c == '\r' || c.is_whitespace()
                });
                // Prend la première ligne non-vide
                if let Some(line) = trimmed.lines().next() {
                    let value = line.trim();
                    if !value.is_empty() && value.len() <= max_len {
                        return Some(value.to_string());
                    }
                }
            }
        }
        None
    }
}
