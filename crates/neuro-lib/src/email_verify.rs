//! Vérification de contactabilité des emails (V2 premium).
//! Pipeline : syntaxe → rôle → jetable → MX → sonde SMTP RCPT TO → catch-all.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EmailStatus { Deliverable, Risky, Invalid, Unknown }

impl EmailStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            EmailStatus::Deliverable => "deliverable",
            EmailStatus::Risky => "risky",
            EmailStatus::Invalid => "invalid",
            EmailStatus::Unknown => "unknown",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmailVerification {
    pub status: EmailStatus,
    pub confidence: f32,
    pub is_role: bool,
    pub is_disposable: bool,
    pub is_catch_all: bool,
    pub mx_found: bool,
}

impl EmailVerification {
    fn invalid(is_role: bool, is_disposable: bool, mx_found: bool) -> Self {
        Self { status: EmailStatus::Invalid, confidence: 0.0, is_role, is_disposable, is_catch_all: false, mx_found }
    }
}

const ROLE_LOCALS: &[&str] = &[
    "info", "contact", "sales", "support", "admin", "hello", "bonjour", "commercial",
    "service", "accueil", "webmaster", "office", "postmaster", "sav", "rh", "hr",
];

const DISPOSABLE_DOMAINS: &[&str] = &[
    "mailinator.com", "yopmail.com", "guerrillamail.com", "jetable.org",
    "10minutemail.com", "trashmail.com", "temp-mail.org", "getnada.com",
];

pub fn syntax_ok(email: &str) -> bool {
    let re = regex::Regex::new(r"^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$").unwrap();
    re.is_match(email)
}

pub fn split_email(email: &str) -> Option<(String, String)> {
    let e = email.trim().to_lowercase();
    let (local, domain) = e.split_once('@')?;
    if local.is_empty() || domain.is_empty() { return None; }
    Some((local.to_string(), domain.to_string()))
}

pub fn is_role_local(local: &str) -> bool { ROLE_LOCALS.contains(&local) }
pub fn is_disposable_domain(domain: &str) -> bool { DISPOSABLE_DOMAINS.contains(&domain) }

pub fn confidence_for(status: EmailStatus, is_role: bool, is_catch_all: bool) -> f32 {
    match status {
        EmailStatus::Deliverable => { if is_catch_all { 0.5 } else if is_role { 0.7 } else { 0.95 } }
        EmailStatus::Risky => 0.5,
        EmailStatus::Unknown => 0.3,
        EmailStatus::Invalid => 0.0,
    }
}

use async_trait::async_trait;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SmtpProbeOutcome { Accepted, Rejected, Unknown }

#[async_trait]
pub trait SmtpProbe: Send + Sync {
    async fn probe_rcpt(&self, mx_host: &str, address: &str) -> SmtpProbeOutcome;
}

fn catchall_address(domain: &str) -> String {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    domain.hash(&mut h);
    format!("zz-probe-{:x}@{}", h.finish(), domain)
}

pub async fn verify_email(email: &str, mx_hosts: &[String], probe: &dyn SmtpProbe) -> EmailVerification {
    if !syntax_ok(email) { return EmailVerification::invalid(false, false, false); }
    let Some((local, domain)) = split_email(email) else {
        return EmailVerification::invalid(false, false, false);
    };
    let is_role = is_role_local(&local);
    let is_disposable = is_disposable_domain(&domain);
    if is_disposable { return EmailVerification::invalid(is_role, true, false); }
    if mx_hosts.is_empty() { return EmailVerification::invalid(is_role, false, false); }
    let mx = &mx_hosts[0];

    match probe.probe_rcpt(mx, email).await {
        SmtpProbeOutcome::Rejected => EmailVerification::invalid(is_role, false, true),
        SmtpProbeOutcome::Unknown => EmailVerification {
            status: EmailStatus::Unknown,
            confidence: confidence_for(EmailStatus::Unknown, is_role, false),
            is_role, is_disposable: false, is_catch_all: false, mx_found: true,
        },
        SmtpProbeOutcome::Accepted => {
            let is_catch_all = matches!(
                probe.probe_rcpt(mx, &catchall_address(&domain)).await,
                SmtpProbeOutcome::Accepted
            );
            let status = if is_catch_all { EmailStatus::Risky } else { EmailStatus::Deliverable };
            EmailVerification {
                status,
                confidence: confidence_for(status, is_role, is_catch_all),
                is_role, is_disposable: false, is_catch_all, mx_found: true,
            }
        }
    }
}

use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

pub async fn resolve_mx(domain: &str) -> Vec<String> {
    let resolver = match hickory_resolver::TokioAsyncResolver::tokio_from_system_conf() {
        Ok(r) => r,
        Err(_) => return Vec::new(),
    };
    match resolver.mx_lookup(domain).await {
        Ok(lookup) => {
            let mut mxs: Vec<(u16, String)> = lookup
                .iter()
                .map(|r| (r.preference(), r.exchange().to_utf8().trim_end_matches('.').to_string()))
                .collect();
            mxs.sort_by_key(|(pref, _)| *pref);
            mxs.into_iter().map(|(_, host)| host).collect()
        }
        Err(_) => Vec::new(),
    }
}

pub struct TokioSmtpProbe { pub helo_domain: String, pub sender: String }

impl TokioSmtpProbe {
    pub fn from_env() -> Self {
        let helo_domain = std::env::var("EMAIL_VERIFY_HELO_DOMAIN").unwrap_or_else(|_| "verifier.invalid".to_string());
        let sender = std::env::var("EMAIL_VERIFY_SENDER").unwrap_or_else(|_| format!("verify@{}", helo_domain));
        Self { helo_domain, sender }
    }

    async fn read_code(stream: &mut TcpStream) -> Result<u16, String> {
        let mut buf = [0u8; 512];
        let n = tokio::time::timeout(Duration::from_secs(8), stream.read(&mut buf))
            .await.map_err(|_| "timeout".to_string())?.map_err(|e| e.to_string())?;
        let line = String::from_utf8_lossy(&buf[..n]);
        line.get(0..3).and_then(|c| c.parse::<u16>().ok())
            .ok_or_else(|| format!("code illisible: {}", line))
    }

    async fn send(stream: &mut TcpStream, cmd: &str) -> Result<u16, String> {
        tokio::time::timeout(Duration::from_secs(8), stream.write_all(cmd.as_bytes()))
            .await.map_err(|_| "write timeout".to_string())?.map_err(|e| e.to_string())?;
        Self::read_code(stream).await
    }

    async fn try_probe(&self, mx_host: &str, address: &str) -> Result<u16, String> {
        let mut stream = tokio::time::timeout(Duration::from_secs(8), TcpStream::connect((mx_host, 25)))
            .await.map_err(|_| "connect timeout".to_string())?.map_err(|e| e.to_string())?;
        let _greeting = Self::read_code(&mut stream).await?;
        let _ = Self::send(&mut stream, &format!("EHLO {}\r\n", self.helo_domain)).await?;
        let _ = Self::send(&mut stream, &format!("MAIL FROM:<{}>\r\n", self.sender)).await?;
        let code = Self::send(&mut stream, &format!("RCPT TO:<{}>\r\n", address)).await?;
        let _ = Self::send(&mut stream, "QUIT\r\n").await;
        Ok(code)
    }
}

#[async_trait]
impl SmtpProbe for TokioSmtpProbe {
    async fn probe_rcpt(&self, mx_host: &str, address: &str) -> SmtpProbeOutcome {
        match self.try_probe(mx_host, address).await {
            Ok(250) | Ok(251) => SmtpProbeOutcome::Accepted,
            Ok(550) | Ok(551) | Ok(553) | Ok(554) => SmtpProbeOutcome::Rejected,
            _ => SmtpProbeOutcome::Unknown,
        }
    }
}

pub async fn verify_email_full(email: &str) -> EmailVerification {
    let domain = match split_email(email) { Some((_, d)) => d, None => return EmailVerification::invalid(false, false, false) };
    let mx = resolve_mx(&domain).await;
    let probe = TokioSmtpProbe::from_env();
    verify_email(email, &mx, &probe).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn syntax_accepts_valid_rejects_garbage() {
        assert!(syntax_ok("jean.dupont@acme.fr"));
        assert!(!syntax_ok("pasdemail"));
        assert!(!syntax_ok("a@b"));
    }

    #[test]
    fn role_and_disposable_detected() {
        assert!(is_role_local("contact"));
        assert!(!is_role_local("jean.dupont"));
        assert!(is_disposable_domain("yopmail.com"));
        assert!(!is_disposable_domain("acme.fr"));
    }

    #[test]
    fn confidence_scale() {
        assert!((confidence_for(EmailStatus::Deliverable, false, false) - 0.95).abs() < f32::EPSILON);
        assert!((confidence_for(EmailStatus::Deliverable, true, false) - 0.7).abs() < f32::EPSILON);
        assert!((confidence_for(EmailStatus::Risky, false, true) - 0.5).abs() < f32::EPSILON);
        assert!((confidence_for(EmailStatus::Invalid, false, false)).abs() < f32::EPSILON);
    }

    struct MockProbe { primary: SmtpProbeOutcome, catchall: SmtpProbeOutcome }
    #[async_trait]
    impl SmtpProbe for MockProbe {
        async fn probe_rcpt(&self, _mx: &str, address: &str) -> SmtpProbeOutcome {
            if address.contains("zz-probe-") { self.catchall } else { self.primary }
        }
    }

    #[tokio::test]
    async fn deliverable_when_accepted_and_not_catchall() {
        let p = MockProbe { primary: SmtpProbeOutcome::Accepted, catchall: SmtpProbeOutcome::Rejected };
        let v = verify_email("jean.dupont@acme.fr", &["mx.acme.fr".into()], &p).await;
        assert_eq!(v.status, EmailStatus::Deliverable);
        assert!(!v.is_catch_all);
    }

    #[tokio::test]
    async fn risky_when_domain_is_catchall() {
        let p = MockProbe { primary: SmtpProbeOutcome::Accepted, catchall: SmtpProbeOutcome::Accepted };
        let v = verify_email("jean.dupont@acme.fr", &["mx.acme.fr".into()], &p).await;
        assert_eq!(v.status, EmailStatus::Risky);
        assert!(v.is_catch_all);
    }

    #[tokio::test]
    async fn invalid_when_rejected_or_no_mx() {
        let p = MockProbe { primary: SmtpProbeOutcome::Rejected, catchall: SmtpProbeOutcome::Rejected };
        let v = verify_email("ghost@acme.fr", &["mx.acme.fr".into()], &p).await;
        assert_eq!(v.status, EmailStatus::Invalid);
        let v2 = verify_email("jean@acme.fr", &[], &p).await;
        assert_eq!(v2.status, EmailStatus::Invalid);
        assert!(!v2.mx_found);
    }

    #[tokio::test]
    async fn unknown_when_greylisted() {
        let p = MockProbe { primary: SmtpProbeOutcome::Unknown, catchall: SmtpProbeOutcome::Unknown };
        let v = verify_email("jean.dupont@acme.fr", &["mx.acme.fr".into()], &p).await;
        assert_eq!(v.status, EmailStatus::Unknown);
    }
}
