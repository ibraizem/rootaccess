//! Normalisation déterministe d'un domaine pour le dedup.

/// Normalise une URL ou un domaine en une forme canonique :
///   - lowercase
///   - retire le scheme (`http://`, `https://`)
///   - retire le préfixe `www.`
///   - retire le port `:8080`
///   - retire tout chemin/query/fragment après le host
///   - retire les espaces et caractères invisibles
///
/// Exemples :
/// ```
/// use neuro_api::dedup::normalize_domain;
/// assert_eq!(normalize_domain("https://www.Stripe.com/about"), "stripe.com");
/// assert_eq!(normalize_domain("HTTP://api.STRIPE.com:8443"), "api.stripe.com");
/// assert_eq!(normalize_domain("notion.so"), "notion.so");
/// ```
pub fn normalize_domain(input: &str) -> String {
    let trimmed = input.trim().to_ascii_lowercase();

    // Strip scheme
    let no_scheme = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))
        .unwrap_or(&trimmed);

    // Strip user:pass@
    let no_userinfo = match no_scheme.find('@') {
        Some(idx) => &no_scheme[idx + 1..],
        None => no_scheme,
    };

    // Strip path/query/fragment
    let no_path = no_userinfo
        .split(['/', '?', '#'])
        .next()
        .unwrap_or(no_userinfo);

    // Strip port
    let no_port = no_path.split(':').next().unwrap_or(no_path);

    // Strip leading www.
    let no_www = no_port.strip_prefix("www.").unwrap_or(no_port);

    no_www.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_basic_cases() {
        assert_eq!(normalize_domain("stripe.com"), "stripe.com");
        assert_eq!(normalize_domain("Stripe.com"), "stripe.com");
        assert_eq!(normalize_domain("STRIPE.COM"), "stripe.com");
    }

    #[test]
    fn normalize_strips_scheme() {
        assert_eq!(normalize_domain("https://stripe.com"), "stripe.com");
        assert_eq!(normalize_domain("http://stripe.com"), "stripe.com");
        assert_eq!(normalize_domain("HTTPS://STRIPE.COM"), "stripe.com");
    }

    #[test]
    fn normalize_strips_www() {
        assert_eq!(normalize_domain("www.stripe.com"), "stripe.com");
        assert_eq!(normalize_domain("https://www.stripe.com"), "stripe.com");
    }

    #[test]
    fn normalize_strips_path() {
        assert_eq!(normalize_domain("stripe.com/about"), "stripe.com");
        assert_eq!(normalize_domain("https://stripe.com/about/contact"), "stripe.com");
        assert_eq!(normalize_domain("stripe.com?utm=x"), "stripe.com");
        assert_eq!(normalize_domain("stripe.com#hash"), "stripe.com");
    }

    #[test]
    fn normalize_strips_port() {
        assert_eq!(normalize_domain("stripe.com:8080"), "stripe.com");
        assert_eq!(normalize_domain("api.stripe.com:443"), "api.stripe.com");
    }

    #[test]
    fn normalize_keeps_subdomain() {
        // api.stripe.com et stripe.com sont 2 domaines différents pour le dedup.
        assert_ne!(normalize_domain("api.stripe.com"), normalize_domain("stripe.com"));
    }

    #[test]
    fn normalize_strips_userinfo() {
        assert_eq!(normalize_domain("https://user:pass@stripe.com/path"), "stripe.com");
    }

    #[test]
    fn normalize_empty_and_whitespace() {
        assert_eq!(normalize_domain(""), "");
        assert_eq!(normalize_domain("   "), "");
        assert_eq!(normalize_domain("  stripe.com  "), "stripe.com");
    }
}
