export const brandApiContent = `
# API Brand

L'**API Brand** extrait un snapshot d'identité de marque depuis n'importe quel site web public : nom de l'entreprise, variantes de logo (light/dark/SVG), palette couleurs, font stack, favicon, et image Open Graph. Un seul appel HTTP, réponse JSON. Pas de headless browser côté client.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/brand" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"url": "https://stripe.com"}'
\`\`\`

\`\`\`python
import requests
r = requests.post(
    "https://rootaccess.io/v1/brand",
    headers={"Authorization": "Bearer VOTRE_TOKEN", "Content-Type": "application/json"},
    json={"url": "https://stripe.com"},
)
brand = r.json()
print(brand["name"], brand["colors"])
\`\`\`

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`url\` | string | requis | URL absolue de la homepage de la marque. Validée, ne doit pas pointer vers une IP privée/interne. |

## Réponse

\`\`\`json
{
  "url": "https://stripe.com",
  "name": "Stripe",
  "colors": [
    { "value": "#635BFF", "role": "primary",   "source": "css-var" },
    { "value": "#0A2540", "role": "secondary", "source": "css-var" },
    { "value": "#FFFFFF", "role": "background","source": "css-var" }
  ],
  "fonts": [
    { "family": "Sohne",  "role": "heading", "source": "font-face" },
    { "family": "Camphor","role": "body",    "source": "css-var"   }
  ],
  "logos": [
    { "src": "https://stripe.com/img/v3/logo-light.svg",  "variant": "light", "format": "svg" },
    { "src": "https://stripe.com/img/v3/logo-dark.svg",   "variant": "dark",  "format": "svg" }
  ],
  "logo_url":    "https://stripe.com/img/v3/logo-light.svg",
  "favicon_url": "https://stripe.com/favicon.ico",
  "og_image":    "https://stripe.com/img/og.png",
  "latency_ms":  640
}
\`\`\`

\`colors\` et \`fonts\` sont triés par ordre de saillance — \`colors[0]\` est la couleur primaire de la marque, \`fonts[0]\` est la font heading dominante. \`logos\` inclut toutes les variantes détectables (light/dark/SVG/PNG) pour que vous puissiez choisir celle qui correspond à votre mode UI.

## Comment l'extraction fonctionne

1. **Fetch HTML** avec un TLS fingerprint Chromium (gère la plupart des murs anti-bot).
2. **Parse du DOM** pour les meta OG, icônes de manifest, theme-color, favicons.
3. **Walk du CSS** pour les custom properties (\`--color-primary\`, etc.) et les déclarations \`@font-face\`.
4. **Sample des styles inline** pour les couleurs proéminentes (background, accent).
5. **Résolution des URLs relatives** : chaque URL logo/icône dans la réponse est absolue.

Pipeline 100% serveur-side : pas de binaire headless Chromium côté client, pas de clé API pour un catalogue brand tiers, pas de quota scraping à gérer.

## Cas d'usage

- **Enrichissement lead-gen** : piper une liste CRM dans Brand pour enrichir chaque domaine avec son logo, sa palette et son image OG — peupler les signatures email, les decks sales, les portails customer.
- **Veille concurrentielle** : snapshot identity hebdo ; diff palette et logo (détection rebrand).
- **UI white-label auto-thémée** : un customer onboard en saisissant une URL ; vous fetch sa palette et skinnez instantanément son dashboard.
- **Due diligence fournisseur** : pré-remplir une carte fournisseur avec couleurs marque, fonts et assets visuels avant une réunion d'achats.
- **Personnalisation email** : envoyer un cold-email "nous avons étudié votre site" qui s'ouvre avec une barre de couleur correspondant à la vraie marque du destinataire.

## Limites

- **Une URL par appel**. Pour du bulk, utiliser [Batch](/docs/batch) avec des appels Brand individuels, ou nous contacter pour un endpoint bulk dédié.
- **Sites publics uniquement**. Les URLs résolvant vers des IPs privées / internes / loopback sont rejetées.
- **HTML pré-rendu préféré**. Les sites SPA-heavy (où l'info brand vit dans un state React client) peuvent renvoyer des résultats partiels — essayer [Scraper](/docs/scrape) avec \`stealth: true\` d'abord si vous devez forcer le rendu JS.

## Tarification

**0,003 € par appel**, flat. Extractions en échec (4xx après retries, bloquées) **non** facturées.

## Voir aussi

- [Scraper](/docs/scrape) — pour le contenu page complet, pas juste les métadonnées brand.
- [Diff](/docs/diff) — differ un snapshot brand contre un baseline pour détecter les rebrands.
- [Batch](/docs/batch) — wrapper des appels Brand quand vous avez une liste de domaines.
`;
