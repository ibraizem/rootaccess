//! Re-export rétro-compat — `LeadExtractor` a migré vers `neuro-lib::lead_extractor`
//! pour être partagé entre le worker (Redis Streams) et le handler HTTP
//! `/v1/leads/extract`. Ce fichier reste pour préserver les imports existants
//! (`use crate::pipeline::LeadExtractor`).

pub use neuro_lib::lead_extractor::LeadExtractor;
