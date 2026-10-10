//! Module de sécurité - Protections contre SSRF, injection, etc.

use std::net::IpAddr;
use std::str::FromStr;
use url::Url;
use trust_dns_resolver::TokioAsyncResolver;
use trust_dns_resolver::config::{ResolverConfig, ResolverOpts};

/// Valide qu'une URL ne pointe pas vers une IP privée ou localhost.
/// Protège contre SSRF (Server-Side Request Forgery), incluant DNS rebinding.
pub async fn validate_url_not_internal(url: &str) -> Result<(), String> {
    let parsed = Url::parse(url).map_err(|e| format!("URL invalide: {}", e))?;

    // Restriction schémas (évite file://, gopher://, etc.)
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("URL invalide: schéma non autorisé (http/https uniquement)".to_string());
    }

    // Extraire le hostname
    let host = parsed.host_str().ok_or("URL sans host")?;

    // Bloquage rapide patterns dangereux / IP littérales
    if is_dangerous_host(host) {
        return Err(format!(
            "🚫 SSRF Blocked: URL pointe vers une ressource interne: {}",
            host
        ));
    }

    // DNS rebinding protection: résolution A/AAAA et rejet si une IP interne est résolue
    // Note: best-effort. En cas d'échec de résolution, on refuse (fail-closed) car c'est un endpoint sensible.
    let resolver = TokioAsyncResolver::tokio(ResolverConfig::default(), ResolverOpts::default());
    let lookup = resolver
        .lookup_ip(host)
        .await
        .map_err(|e| format!("DNS lookup failed for host {}: {}", host, e))?;

    for ip in lookup.iter() {
        if is_internal_ip(ip) {
            return Err(format!(
                "🚫 SSRF Blocked: host {} résout vers une IP interne ({})",
                host, ip
            ));
        }
    }

    Ok(())
}

/// Vérifie si un hostname est dangereux (IP privée, localhost, etc.)
fn is_dangerous_host(host: &str) -> bool {
    let lower_host = host.to_lowercase();

    // Localhost patterns
    if lower_host == "localhost"
        || lower_host == "127.0.0.1"
        || lower_host == "::1"
        || lower_host == "[::1]"
    {
        return true;
    }

    // Private IP ranges
    if let Ok(ip) = IpAddr::from_str(host) {
        return is_internal_ip(ip);
    }

    // IPv6 with brackets
    if host.starts_with('[') && host.ends_with(']') {
        if let Ok(ip) = IpAddr::from_str(&host[1..host.len() - 1]) {
            return is_internal_ip(ip);
        }
    }

    // AWS/GCP metadata endpoints
    if lower_host.contains("169.254.169.254")  // AWS metadata
        || lower_host.contains("metadata.google.internal")  // GCP metadata
        || lower_host.contains("169.254.170.2")  // Azure metadata
    {
        return true;
    }

    false
}

/// Vérifie si une IP est interne (privée selon RFC 1918, loopback, link-local, ou RFC 4193).
/// Inclut:
/// - RFC 1918 (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16)
/// - loopback (127.0.0.0/8, ::1)
/// - link-local (169.254.0.0/16, fe80::/10)
/// - RFC 4193 (fc00::/7)
#[allow(clippy::incompatible_msrv)]
pub fn is_internal_ip(addr: IpAddr) -> bool {
    match addr {
        IpAddr::V4(addr) => {
            addr.is_private()           // 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
                || addr.is_loopback()   // 127.0.0.0/8
                || addr.is_link_local() // 169.254.0.0/16
        }
        IpAddr::V6(addr) => {
            addr.is_loopback()                  // ::1
                || addr.is_multicast()
                || (addr.segments()[0] & 0xfe00) == 0xfc00  // RFC 4193 (fc00::/7)
                || addr.is_unicast_link_local() // fe80::/10
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_localhost_blocked() {
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            assert!(validate_url_not_internal("http://localhost/api").await.is_err());
            assert!(validate_url_not_internal("http://127.0.0.1/api").await.is_err());
            assert!(validate_url_not_internal("http://::1/api").await.is_err());
        });
    }

    #[test]
    fn test_private_ips_blocked() {
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            assert!(validate_url_not_internal("http://10.0.0.1/api").await.is_err());
            assert!(validate_url_not_internal("http://172.16.0.1/api").await.is_err());
            assert!(validate_url_not_internal("http://192.168.1.1/api").await.is_err());
        });
    }

    #[test]
    fn test_aws_metadata_blocked() {
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            assert!(
                validate_url_not_internal("http://169.254.169.254/latest/meta-data/")
                    .await
                    .is_err()
            );
        });
    }

    #[test]
    fn test_public_urls_allowed() {
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            assert!(validate_url_not_internal("https://github.com/api/repos").await.is_ok());
            assert!(validate_url_not_internal("https://8.8.8.8/api").await.is_ok());
        });
    }
}
