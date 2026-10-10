//! Auth standalone du backend RA pour la LP publique `rootaccess.io`.
//!
//! Cible : **développeurs externes** qui s'inscrivent sur rootaccess.io
//! pour obtenir une clé API et appeler les endpoints /v1/* (search, scrape,
//! answer, crawl, map, etc.). Indépendant de l'auth CRM Allax (commerciaux),
//! qui passe par better-auth + JWKS.
//!
//! 3 endpoints publics : POST /auth/register, POST /auth/login, GET /auth/me
//! (ce dernier sous JWT). Tokens HS256 signés avec `JWT_SECRET` env.

pub mod handlers;
