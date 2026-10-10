-- Bootstrap Allax SaaS service-account côté RA (architecture wholesale).
--
-- Allax CRM (NestJS crm-backend) consomme RA en mode "compte machine" : une
-- seule org RA `allax-saas` avec ses crédits propres, et une clé API
-- dédiée injectée par crm-backend dans `X-API-Key` sur chaque proxy call.
--
-- Le tracking par user-final (qui a consommé quoi côté Allax) reste interne
-- à Allax via Prisma `AllaxUsageRecord` (cf. crm-backend/src/allax-billing).
-- RA n'a aucune connaissance des users finaux d'Allax — il facture uniquement
-- la machine Allax au tarif PAYG primitive.
--
-- Idempotent : ON CONFLICT DO NOTHING sur tous les INSERT.
-- ⚠️ La clé API est insérée en clair pour bootstrap dev. En prod : régénère
-- via `POST /dashboard/keys` depuis un compte admin, puis MAJ la valeur
-- `RA_ALLAX_API_KEY` dans crm-backend/.env (et `DELETE` cet entry-ci).

INSERT INTO organizations (id, name, slug, subscription_tier, credits_remaining, credits_total, rate_limit_rpm)
VALUES (
    'allax-saas',
    'Allax SaaS',
    'allax-saas',
    'enterprise',
    1000000.0,
    1000000.0,
    100000
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO users (id, organization_id, email, password_hash, role)
VALUES (
    'allax-system',
    'allax-saas',
    'system@allax.ai',
    '',
    'admin'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO api_keys (organization_id, user_id, name, secret_key, status, rate_limit_rpm)
VALUES (
    'allax-saas',
    'allax-system',
    'Allax SaaS proxy (Phase B)',
    'ra_allax_dev_change_me_in_prod_via_dashboard_keys',
    'active',
    100000
)
ON CONFLICT (secret_key) DO NOTHING;
