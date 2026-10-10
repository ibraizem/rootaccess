/**
 * Clé d'upsert magasin pour les leads Allax.
 *
 * Avant : on dédupliquait sur `allaxDomain` → toutes les enseignes GMS qui
 * partagent un domaine (216 Carrefour sur `carrefour.fr`, etc.) s'écrasaient
 * en un seul lead. Désormais on déduplique sur un identifiant **magasin** :
 *   1. un id explicite fourni par RA (`store_key` / `place_id`) si présent ;
 *   2. sinon une clé composite `domaine::raison_sociale::adresse`.
 *
 * Retourne `''` si aucune information identifiante (l'appelant ignore alors le
 * lead plutôt que de créer un doublon vide).
 */
export function computeAllaxStoreKey(lead: any, allaxDomain: string | null): string {
  const norm = (v: unknown) => (v ?? '').toString().trim().toLowerCase();

  const explicit = norm(lead?.store_key ?? lead?.allax_store_key ?? lead?.place_id);
  if (explicit) return explicit;

  const domain = (allaxDomain ?? '').toLowerCase().trim();
  const company = norm(lead?.company?.name ?? lead?.company_name);
  const address = norm(lead?.address ?? lead?.contacts?.[0]?.address);
  const city = norm(lead?.city);

  if (!domain && !company && !address && !city) return '';
  // Toujours 3 segments `domaine::raison_sociale::adresse(ou ville)` — DOIT
  // rester identique au backfill SQL de la migration (sinon un lead existant
  // ne serait pas reconnu lors d'un re-push et serait dupliqué).
  return [domain, company, address || city].join('::');
}
