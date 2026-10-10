export const diffApiContent = `
# API Diff

L'**API Diff** compare une page à une version précédente — soit un snapshot URL précédent, soit un contenu markdown que vous avez déjà — et renvoie un diff structuré (blocs de texte ajoutés/supprimés/modifiés, plus un résumé).

Deux modes :

1. **URL vs URL** — passer \`previous_url\` pour comparer l'URL courante à une URL différente (typiquement la même page sur un environnement staging, ou un snapshot archivé).
2. **URL vs Content** — passer \`previous_content\` (markdown) pour comparer l'URL courante à un contenu précédent que vous avez en DB ou en cache.

## Démarrage rapide (URL vs URL)

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/diff" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://example.com/pricing",
    "previous_url": "https://example.com/pricing?ts=2026-04-01"
  }'
\`\`\`

## Démarrage rapide (URL vs Content)

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/diff" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://example.com/pricing",
    "previous_content": "# Pricing\\nFree plan: 100 calls/month..."
  }'
\`\`\`

\`\`\`python
import requests, pathlib
old_md = pathlib.Path("snapshots/pricing-2026-04.md").read_text()

r = requests.post(
    "https://rootaccess.io/v1/diff",
    headers={"Authorization": "Bearer VOTRE_TOKEN", "Content-Type": "application/json"},
    json={"url": "https://example.com/pricing", "previous_content": old_md},
)
diff = r.json()
print(f"{diff['additions_count']} ajouts, {diff['deletions_count']} suppressions")
\`\`\`

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`url\` | string | requis | URL à snapshoter **maintenant**. Validée, doit être publique. |
| \`previous_url\` | string | — | URL d'un snapshot précédent (mode 1). |
| \`previous_content\` | string | — | Contenu markdown précédent (mode 2). |

\`previous_url\` et \`previous_content\` sont mutuellement exclusifs. **Au moins un** doit être fourni. Si les 2 fournis, \`previous_url\` priorise.

## Réponse

\`\`\`json
{
  "url": "https://example.com/pricing",
  "mode": "url_vs_url",
  "summary": "5 ajouts, 2 suppressions. Le pricing a changé dans la section Pro tier.",
  "additions": [
    { "block": "## Nouveau Plan : Scale", "section": "Pricing" },
    { "block": "Inclut support prioritaire et SLAs dédiés.", "section": "Pricing" }
  ],
  "deletions": [
    { "block": "Free tier limité à 100 appels/mois.", "section": "Pricing" }
  ],
  "modifications": [
    {
      "section": "Pricing > Pro",
      "before": "29 €/mois, 10 000 appels",
      "after":  "29 €/mois, 25 000 appels"
    }
  ],
  "additions_count": 5,
  "deletions_count": 2,
  "modifications_count": 1,
  "stability_score": 0.72,
  "latency_ms": 2840
}
\`\`\`

\`stability_score\` est une métrique 0..1 : \`1.0\` signifie que les 2 snapshots sont identiques, \`0.0\` réécriture totale. Pratique pour l'alerting (\`if score < 0.5: notify product team\`).

## Comment ça marche

1. **Fetch URL courante** via le tier 1 HTTP (TLS-fingerprint, 80% des sites sans JS).
2. **Extraction markdown propre** (Readability-style : drop nav, ads, footers).
3. **Diff structurel** sur le markdown nettoyé — au niveau bloc (paragraphes, headings, items de liste), pas au niveau ligne — pour que le re-wrapping cosmétique ne pollue pas les résultats.
4. **Regroupement des changements par section** basé sur la hiérarchie des headings.

## Cas d'usage

- **Alerting changement de prix**. Diff hebdo sur la pricing d'un concurrent ; si \`stability_score < 0.8\` push une notif Slack avec le diff.
- **Tracking conditions d'utilisation**. Les équipes legal surveillent les T&Cs SaaS : diff contre la dernière copie revue, flagger seulement quand le wording change.
- **Détection rebrand**. Combiner avec [Brand](/docs/brand) : quand couleurs ou logo changent ET le contenu change, c'est un rebrand.
- **QA régression**. Diff l'URL staging contre prod après chaque deploy ; surface les changements copy accidentels avant le ship.
- **Audit de contenu**. Diff le site marketing d'un clone contre la source pour trouver des traductions manquantes ou des copies obsolètes.

## Limites

- **Deux URLs / appel**.
- **URLs publiques uniquement**. Les URLs vers IPs privées/internes sont rejetées.
- **Comparaison markdown**, pas rendu pixel-perfect. Si vous voulez du visual diff (screenshot-vs-screenshot), utiliser [Scraper](/docs/scrape) avec \`format: "screenshot"\` et un outil image-diff client-side.
- Le diff tourne serveur-side ; pas d'appel LLM — le diff structurel est déterministe et reproductible.

## Tarification

**0,004 € par diff**, flat. Inclut :

- 1 fetch de l'URL courante (vaut 0,0005 €).
- 1 fetch de l'URL précédente **si** mode 1 (vaut 0,0005 €).
- Le calcul + structuration du diff.

Le coût marginal d'un diff par-dessus deux scrapes bruts est de ~0,003 € — c'est la valeur de la couche structural-diff.

## Voir aussi

- [Scraper](/docs/scrape) — pour capturer le snapshot vous-même et passer \`previous_content\` à l'appel suivant.
- [Monitor](/docs/monitor) — automatiser diff-on-schedule avec notifications webhook.
- [Brand](/docs/brand) — pairer avec Diff pour détecter automatiquement les rebrands.
`;
