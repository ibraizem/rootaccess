export const answerApiContent = `
# API Answer

L'**API Answer** combine la recherche web en temps réel, l'extraction de contenu et votre choix de LLM (open source ou BYOK) pour produire des réponses fondées et citées. Sortie JSON / Markdown / HTML, streaming SSE, et mode Deep Research.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/answer" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "Dernières percées en informatique quantique",
    "search_type": "news",
    "return_sources": true
  }'
\`\`\`

## Modèles

| Model ID | Tier | Notes |
| :--- | :--- | :--- |
| \`ra_rapide\` | Standard | LLM open-source rapide par RootAccess, équilibré qualité/latence. Recommandé pour les réponses tout-terrain. |
| \`ra_equilibre\` | Standard | LLM RootAccess équilibré spécialisé pour le RAG web (contexte plus long, citation-friendly). |
| \`ra_profonde\` | Standard | LLM RootAccess à raisonnement profond pour les tâches d'analyse complexes. |
| \`ra_max\` | Standard | LLM RootAccess qualité maximale pour un output plus qualitatif. |
| \`rootaccess-fast\` | Pro | Inférence frontier premium sous la seconde. Optimal pour les charges agent en production. |

**Vous pouvez aussi apporter votre propre clé fournisseur** (OpenAI, Anthropic, Google Gemini, et d'autres) — voir le [guide BYOK](/docs/byok) pour la liste complète et la tarification.

> **Découverte** — \`GET /v1/models\` renvoie la liste live des modèles disponibles pour votre compte. Pratique pour peupler un sélecteur côté client.

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`query\` | string (1–2000) | requis | La question utilisateur. |
| \`model\` | string | \`ra_rapide\` | Un des IDs ci-dessus, ou un modèle d'un provider BYOK enregistré. |
| \`system_prompt\` | string | — | Instructions système personnalisées (override le prompt interne). |
| \`max_output_tokens\` | int | 2000 | Plafond tokens en sortie LLM. |
| \`temperature\` | float | 0.7 | Température sampling, 0–2. |
| \`search_type\` | string | \`general\` | \`general\`, \`news\`, \`finance\`, \`academic\`. |
| \`recency\` | string | \`any\` | \`any\`, \`hour\`, \`day\`, \`week\`, \`month\`, \`year\`. |
| \`country\` | string | \`us\` | ISO 3166-1 alpha-2 (\`fr\`, \`us\`, \`de\`…). |
| \`language\` | string | \`auto\` | Langue de la réponse. |
| \`depth\` | string | *pref user* | \`"fast"\` / \`"balanced"\` / \`"deep"\`. **Override per-request** de la [profondeur de recherche](#profondeur-de-recherche) configurée dans vos Paramètres dashboard. Si omis, le serveur lit votre préférence (défaut \`balanced\`). |
| \`domain_filter\` | string | — | CSV avec préfixes \`+\`/\`-\` : \`"+pubmed.gov,-reddit.com"\`. |
| \`format\` | string | \`markdown\` | \`markdown\`, \`html\`, \`json\` (voir ci-dessous). |
| \`include_citations\` | bool | true | Citations inline \`[1]\` dans le texte de réponse. |
| \`return_sources\` | bool | true | Inclure l'array \`sources\`. |
| \`stream\` | bool | false | Streaming SSE (phase + sources + chunk + done events). |
| \`corpus_id\` | UUID | — | Corpus RAG privé à interroger en plus / à la place du web. |
| \`images\` | string[] | — | Images en data-URI base64 (PNG/JPEG/WebP/GIF). Modèles vision uniquement. |

## Profondeur de recherche

Configurable **une seule fois** dans vos [Paramètres dashboard](/dashboard/settings) → s'applique automatiquement à chaque requête \`/v1/answer\`. Override per-request via le champ \`depth\` du body.

| Mode | Queries search | Sources | LLM calls | Latence cible | Coût search additionnel |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Rapide** | 1 | 3 | 1 (drafting) | **~1,5–2 s** | 1 × 0,001 € |
| **Équilibré** *(défaut)* | 1 | 5 | 1 (drafting) | **~2–3 s** | 1 × 0,001 € |
| **Profonde** | decompose **5–8 sub-queries** + 2 rounds gap-check | **30–60** au total | 1 decompose + 5–8 notes + 2 gap-checks + 1 drafting (**9–12 au total**) | **~15–25 s** | 5–10 × 0,001 € |

Le tarif Answer (0,0025 € / 0,0035 € / 0,0050 € selon le modèle) est **forfaitaire par requête**, indépendant de la profondeur. Le coût search est facturé en plus selon le nombre de queries search déclenchées par le mode.

## Sortie JSON structurée

Mettre \`format=json\` pour recevoir un objet JSON au lieu de Markdown. Le modèle est instruit de produire du JSON valide.

\`\`\`bash
curl "https://rootaccess.io/v1/answer?\\
query=Top%203%20startups%20IA%20Series%20A%202026&\\
format=json&\\
return_sources=true" \\
  -H "Authorization: Bearer VOTRE_TOKEN"
\`\`\`

### JSON guidé par schema (recommandé)

Il n'y a **pas de paramètre \`json_schema\`** dans l'API actuelle. Pour contraindre la forme, intégrez le schema dans votre \`system_prompt\` :

\`\`\`bash
curl "https://rootaccess.io/v1/answer" -G \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  --data-urlencode "query=Trouver 3 startups IA ayant levé une Series A en 2026" \\
  --data-urlencode "format=json" \\
  --data-urlencode "model=openai/gpt-4o-mini" \\
  --data-urlencode 'system_prompt=Retourne UNIQUEMENT un objet JSON matchant ce schema (pas de prose, pas de fences markdown):
{
  "type": "object",
  "properties": {
    "startups": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name":          {"type": "string"},
          "amount_usd":    {"type": "number"},
          "lead_investor": {"type": "string"},
          "announced":     {"type": "string", "format": "date"}
        },
        "required": ["name", "amount_usd"]
      }
    }
  },
  "required": ["startups"]
}'
\`\`\`

### Ce qui marche bien

- Objets plats (\`{title, snippet, url}\`).
- Arrays d'objets (\`{items: [{...}, {...}]}\`).
- Objets imbriqués jusqu'à ~3 niveaux.
- Enums (\`{"status": "pending|active|done"}\`).

### Points d'attention

- **Pas de validation server-side.** Si le modèle produit du JSON malformé, vous le recevez tel quel. Utilisez un parser avec fallback (ex. \`JSON.parse\` en try/catch, puis re-prompt en cas d'échec).
- **Le contexte long dégrade la structure.** Avec \`max_queries=5\` et \`search_context_size=large\`, préférez des modèles avec raisonnement (\`gpt-4o-mini\`, \`claude-sonnet-4-6\`) plutôt que des budgets.
- **Fences markdown.** Certains modèles wrap la sortie dans \`\\\`\\\`\\\`json … \\\`\\\`\\\`\`. À strip côté client ou soyez explicite dans le system prompt (\`"pas de fences markdown"\`).

> La validation native \`json_schema\` (avec retries sur violation) est dans la roadmap.

## Streaming SSE

Mettre \`stream=true\` pour recevoir un flux Server-Sent Events phasé. Events : \`phase\`, \`subquery\`, \`sources\`, \`note\`, \`gap_check\`, \`chunk\`, \`done\`, \`error\`. Chaque \`phase\` porte un \`ms\` (temps écoulé), utile pour les progress bars UX.

\`done\` inclut un \`latency_breakdown\` (\`planning_ms\`, \`search_ms\`, \`template_ms\`, \`generate_ms\`, \`total_ms\`) et un \`permalink\` optionnel pour partager la réponse à \`/r/<slug>\`.

## Override per-request

Vous pouvez surcharger votre pref dashboard sur une requête unique en passant \`depth\` dans le body :

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/answer" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "Comparer EU AI Act vs US EO sur safety testing",
    "depth": "deep",
    "stream": true
  }'
\`\`\`

Le streaming SSE en mode \`deep\` émet une timeline enrichie : \`phase: decomposing\` → events \`subquery\` (un par sous-question) → \`phase: searching\` → \`phase: summarizing\` → \`phase: gap-check\` (potentiellement 2 rounds) → \`phase: drafting\` → events \`chunk\` → \`done\` avec breakdown latence par phase.

## RAG privé

Passez \`corpus_id=<uuid>\` pour récupérer depuis votre corpus privé (uploadé via \`/v1/corpus/:id/documents\`). Les top-K chunks sont fusionnés avec les sources web via RRF (Reciprocal Rank Fusion). Chaque chunk retrouvé porte \`source: "private"\` dans l'array sources.

## Multimodal

Attacher les images en data URIs (\`data:image/png;base64,…\`).

| Modèle | Support vision |
| :--- | :--- |
| \`ra_rapide\` / \`ra_equilibre\` / \`ra_profonde\` / \`ra_max\` (Standard) | ✅ **Disponible** — tous les modèles RootAccess sont vision-language par défaut |
| \`rootaccess-fast\` (Pro) | ❌ Text-only — images droppées silencieusement |
| **BYOK** (votre propre clé) | Dépend du modèle provider ciblé. La plupart des modèles frontier modernes (GPT-4o, Claude Sonnet 4.6, Gemini 2.x) supportent la vision nativement. |

## Optimisations du pipeline

Le pipeline Answer est optimisé à chaque phase :

| Optimisation | Description |
| :--- | :--- |
| **Cache de recherche** | Les requêtes répétées hit le cache Moka + Postgres. TTL 5min pour la fraîcheur, instantané pour les chemins hot. |
| **V8 parallèle** | Quand l'extraction HTTP échoue, toutes les navigations V8 stealth tournent en parallèle — pas séquentiellement. |
| **Compression intelligente** | Les sources sous 500 chars sautent la compression LLM. Seul le contenu long-format est résumé orienté requête. |
| **Cache de réponse** | Les requêtes identiques (même profondeur + modèle + langue) retournent une réponse cachée instantanément. TTL 10min. |
| **Rerank sémantique** | Embeddings BGE-M3 + similarité cosinus sortent les sources les plus pertinentes avant le drafting LLM. |

Ces optimisations réduisent la latence de 30-50% pour les requêtes répétées et les charges de travail intensives en parallélisme.

## Tarification

| Tier | Modèle | Prix par requête |
| :--- | :--- | :--- |
| **Standard — Équilibré** | \`ra_equilibre\` | **0,0025 €** |
| **Standard — Rapide** | \`ra_rapide\` | **0,0035 €** |
| **Standard — Profond** | \`ra_profonde\` | **0,0030 €** |
| **Max** | \`ra_max\` | **0,0050 €** |
| **Pro** | \`rootaccess-fast\` | **0,0050 €** |
| **BYOK** | Tout modèle d'un [provider BYOK supporté](/docs/byok), avec votre propre clé | **Routage gratuit — 0,00 €**. Les tokens LLM eux-mêmes sont facturés **directement** par votre provider sur votre facture chez lui ; RootAccess ne prend rien par-dessus. |

Le coût search dépend du mode de profondeur sélectionné — cf. [Profondeur de recherche](#profondeur-de-recherche) ci-dessus.

> **BYOK est totalement sans frais de routage** — RootAccess agit en pure passerelle entre votre client et votre clé fournisseur. Standard et Pro tournent **uniquement** sur l'infrastructure contrôlée par RootAccess ; nous ne revendons jamais les tokens LLM d'autres providers.

Le coût search dépend du mode de profondeur sélectionné — cf. [Profondeur de recherche](#profondeur-de-recherche) ci-dessus.
`;
