//! Validation JWT via JWKS — bridge auth Allax CRM (better-auth) → backend Rust RA.
//!
//! Allax CRM (NestJS + better-auth + plugin `jwt`) est seule source de vérité
//! pour l'identité. Le client (frontend CRM) récupère un JWT via
//! `GET /api/auth/token` une fois la session better-auth établie, puis l'envoie
//! en `Authorization: Bearer <jwt>` sur les calls `/v1/*` RA.
//!
//! Ce module fetch les public keys depuis `/api/auth/jwks` au démarrage et les
//! met en cache (Moka, TTL 1h, refresh background). La validation de signature
//! est ensuite locale, pas de DB lookup par requête.
//!
//! État actuel : **autonome, pas branché au pipeline middleware.** Le
//! middleware `auth.rs` continue à utiliser HS256 + DB users/orgs pendant la
//! transition. Branchement = phase suivante (cf. CLAUDE.md "Auth flow").

use std::sync::Arc;
use std::time::Duration;

use anyhow::{anyhow, Result};
use jsonwebtoken::{decode, decode_header, jwk::JwkSet, Algorithm, DecodingKey, Validation};
use moka::future::Cache;
use serde::{Deserialize, Serialize};
use tracing::{debug, warn};

/// Claims émis par better-auth (plugin `jwt`).
///
/// `definePayload` côté NestJS (cf. `crm-backend/src/auth/auth.provider.ts`)
/// fixe le payload top-level : `user_id`, `email`, `role`, `workspace_id`,
/// `name`. Les claims standards (`sub`, `iss`, `aud`, `exp`, `iat`) sont
/// ajoutés automatiquement par better-auth.
///
/// **Important** : `user_id` et `workspace_id` sont des **cuid** Prisma
/// (`String`), pas des Uuid Postgres. Le pipeline DB downstream doit soit
/// migrer ses colonnes en TEXT, soit faire un mapping cuid → Uuid v5
/// déterministe au point d'entrée.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrmClaims {
    /// cuid Prisma du User better-auth.
    pub user_id: String,
    pub email: String,
    /// Role custom (`AGENT`, `ADMIN`, `SUPER_ADMIN`).
    #[serde(default = "default_role")]
    pub role: String,
    /// cuid Prisma du Workspace (= equivalent organization côté RA).
    /// `None` si l'utilisateur n'est rattaché à aucun workspace.
    #[serde(default)]
    pub workspace_id: Option<String>,
    /// Nom d'affichage, sans garantie d'unicité.
    #[serde(default)]
    pub name: Option<String>,

    /// Issuer JWT (validé contre `JWT_ISSUER` env, défaut `allax-crm`).
    pub iss: String,
    /// Audience JWT (validée contre `JWT_AUDIENCE`, défaut `allax-api`).
    pub aud: serde_json::Value,
    /// Subject (better-auth y met le user_id par défaut).
    #[serde(default)]
    pub sub: Option<String>,
    /// Expiration Unix timestamp.
    pub exp: usize,
    /// Issued-at Unix timestamp.
    #[serde(default)]
    pub iat: Option<usize>,
}

fn default_role() -> String {
    "AGENT".to_string()
}

/// Client JWKS : cache la `JwkSet` fetched depuis l'URL CRM avec un TTL.
///
/// `Cache<String, Arc<JwkSet>>` keyed sur l'URL JWKS, valeur partagée via
/// `Arc` pour éviter les clones. Refresh implicite au prochain miss après
/// expiration (lazy).
#[derive(Clone)]
pub struct JwksClient {
    /// URL absolue de l'endpoint JWKS (ex. `http://localhost:3001/api/auth/jwks`
    /// en dev, `https://crm.allax.com/api/auth/jwks` en prod).
    jwks_url: String,
    cache: Cache<String, Arc<JwkSet>>,
    http: reqwest::Client,
    /// Issuer attendu (validation `iss` claim).
    expected_issuer: String,
    /// Audience attendue (validation `aud` claim).
    expected_audience: String,
}

impl JwksClient {
    /// Crée un client. TTL des keys = 1h. Le caller fournit l'URL JWKS, l'issuer
    /// et l'audience qu'il veut accepter.
    pub fn new(jwks_url: String, expected_issuer: String, expected_audience: String) -> Self {
        let cache = Cache::builder()
            .max_capacity(4)
            .time_to_live(Duration::from_secs(3600))
            .build();

        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .expect("reqwest builder ne peut pas échouer avec config standard");

        Self {
            jwks_url,
            cache,
            http,
            expected_issuer,
            expected_audience,
        }
    }

    /// Récupère la `JwkSet` (cache hit ou fetch HTTP).
    async fn jwks(&self) -> Result<Arc<JwkSet>> {
        if let Some(cached) = self.cache.get(&self.jwks_url).await {
            return Ok(cached);
        }

        debug!("JWKS cache miss, fetch depuis {}", self.jwks_url);
        let resp = self
            .http
            .get(&self.jwks_url)
            .send()
            .await
            .map_err(|e| anyhow!("fetch JWKS {} échoué : {}", self.jwks_url, e))?;
        if !resp.status().is_success() {
            return Err(anyhow!(
                "fetch JWKS {} a retourné {}",
                self.jwks_url,
                resp.status()
            ));
        }
        let set: JwkSet = resp
            .json()
            .await
            .map_err(|e| anyhow!("parsing JwkSet depuis {} échoué : {}", self.jwks_url, e))?;
        let arc = Arc::new(set);
        self.cache.insert(self.jwks_url.clone(), arc.clone()).await;
        Ok(arc)
    }

    /// Décode + valide un token signé par better-auth.
    ///
    /// Pipeline :
    /// 1. Parse le header pour récupérer le `kid`
    /// 2. Lookup la public key dans la `JwkSet` cachée (fetch si miss)
    /// 3. Détermine l'algo depuis la key (`alg` du JWK)
    /// 4. Valide signature + `iss` + `aud` + `exp` (leeway 10s)
    pub async fn decode(&self, token: &str) -> Result<CrmClaims> {
        let header = decode_header(token).map_err(|e| anyhow!("header JWT invalide : {}", e))?;
        let kid = header
            .kid
            .ok_or_else(|| anyhow!("JWT sans `kid` — better-auth devrait toujours le poser"))?;

        let jwks = self.jwks().await?;
        let jwk = jwks
            .find(&kid)
            .ok_or_else(|| anyhow!("`kid` {} absent de la JwkSet", kid))?;

        let alg = jwk
            .common
            .key_algorithm
            .and_then(|a| match a.to_string().as_str() {
                "EdDSA" => Some(Algorithm::EdDSA),
                "RS256" => Some(Algorithm::RS256),
                "RS384" => Some(Algorithm::RS384),
                "RS512" => Some(Algorithm::RS512),
                "ES256" => Some(Algorithm::ES256),
                "ES384" => Some(Algorithm::ES384),
                _ => None,
            })
            .ok_or_else(|| anyhow!("algo non supporté pour le JWK {}", kid))?;

        let mut validation = Validation::new(alg);
        validation.leeway = 10;
        validation.set_issuer(&[&self.expected_issuer]);
        validation.set_audience(&[&self.expected_audience]);

        let key = DecodingKey::from_jwk(jwk)
            .map_err(|e| anyhow!("DecodingKey::from_jwk a échoué pour {} : {}", kid, e))?;

        let data = decode::<CrmClaims>(token, &key, &validation)
            .map_err(|e| anyhow!("validation signature/claims échouée : {}", e))?;

        Ok(data.claims)
    }

    /// Force un refresh de la cache (utile sur trap de rotation explicite).
    /// Le caller peut l'appeler après réception d'un signal admin ou périodiquement.
    pub async fn invalidate(&self) {
        self.cache.invalidate(&self.jwks_url).await;
        warn!("JWKS cache invalidée sur demande");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn claims_deserialize_with_optional_workspace() {
        // Cas un utilisateur sans workspace assigné encore (cas onboarding).
        let payload = serde_json::json!({
            "user_id": "clxxxxxxxxxxxxxxxxxxxxxxxx",
            "email": "test@allax.com",
            "iss": "allax-crm",
            "aud": "allax-api",
            "exp": 9_999_999_999u64,
        });
        let claims: CrmClaims = serde_json::from_value(payload).unwrap();
        assert_eq!(claims.user_id.clone(), "clxxxxxxxxxxxxxxxxxxxxxxxx");
        assert_eq!(claims.email, "test@allax.com");
        assert_eq!(claims.role, "AGENT");
        assert!(claims.workspace_id.is_none());
    }

    #[test]
    fn claims_keep_custom_role_and_workspace() {
        let payload = serde_json::json!({
            "user_id": "clyyy",
            "email": "ceo@allax.com",
            "role": "SUPER_ADMIN",
            "workspace_id": "wkspc_abc",
            "name": "Jane",
            "iss": "allax-crm",
            "aud": "allax-api",
            "exp": 9_999_999_999u64,
            "iat": 1_700_000_000usize,
            "sub": "clyyy",
        });
        let claims: CrmClaims = serde_json::from_value(payload).unwrap();
        assert_eq!(claims.role, "SUPER_ADMIN");
        assert_eq!(claims.workspace_id.as_deref(), Some("wkspc_abc"));
        assert_eq!(claims.name.as_deref(), Some("Jane"));
    }
}
