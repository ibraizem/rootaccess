export const youtubeApiContent = `
# API YouTube

L'**API YouTube** est un point d'entrée pratique au-dessus de l'endpoint [Transcript](/docs/transcript), focalisé sur les URLs YouTube. Extrait transcripts, métadonnées et commentaires. Supporte les sous-titres auto-générés et les légendes fournies par l'utilisateur.

Sous le capot, appel \`POST /v1/transcript\` avec l'URL YouTube — même prix, même comportement. Utilisez cette page si vous ne traitez que du YouTube ; sinon voir [Transcript](/docs/transcript) pour les autres hébergeurs vidéo.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/transcript" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
    "language": "fr"
  }'
\`\`\`

\`\`\`python
import requests
r = requests.post(
    "https://rootaccess.io/v1/transcript",
    headers={"Authorization": "Bearer VOTRE_TOKEN", "Content-Type": "application/json"},
    json={
        "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
        "language": "fr",
    },
)
print(r.json()["title"])
print(r.json()["transcript"])
\`\`\`

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`video_url\` | string | requis | URL watch YouTube (\`/watch?v=\`, \`/shorts/\`, \`youtu.be/\`). |
| \`language\` | string | auto | Code ISO 639-1. \`auto\` sélectionne la langue audio d'origine. |
| \`include_metadata\` | bool | true | Inclut titre, chaîne, durée, vues. |
| \`include_comments\` | bool | false | Récupère les top commentaires (plus lent ; soumis aux quotas YouTube). |
| \`segment\` | bool | true | Renvoie le transcript segmenté avec timestamps. Si \`false\`, renvoie une string unique. |

## Features

- **Pas de clé YouTube API requise**. Marche avec n'importe quelle URL YouTube standard.
- **Timestamps** : chaque segment porte \`start\` (en secondes).
- **Multi-langue** : extrait dans n'importe quelle langue dispo ; \`language\` cible une traduction spécifique.
- **Captions auto + user-provided** : préfère les captions fournies par l'utilisateur quand dispo, sinon fallback sur l'auto-généré.

## Réponse

\`\`\`json
{
  "title": "Rust in 100 Seconds",
  "channel": "Fireship",
  "duration_sec": 108,
  "view_count": 2400000,
  "language": "en",
  "transcript": [
    { "start": 0.0, "text": "Rust is a multi-paradigm systems programming language..." },
    { "start": 5.2, "text": "It was designed by Graydon Hoare at Mozilla..." }
  ],
  "comments": null,
  "latency_ms": 1240
}
\`\`\`

## Tarification

**0,0015 € par vidéo**, flat. Même prix que les captions soient auto-générées ou fournies par l'utilisateur, que vous fetch les commentaires ou non. Les extractions en échec (pas de captions dispo, vidéo privée, age-restricted) ne sont **pas** facturées.

## Cas d'usage

- **Construire un corpus YouTube → RAG** : chunker chaque transcript et embedder via [/v1/embed](/docs/embed).
- **Résumé vidéo** : enchaîner avec [/v1/answer](/docs/answer) et le transcript comme system prompt.
- **Index de chaîne searchable** : combiner avec [Crawl](/docs/crawl) sur la page chaîne pour lister les vidéos, puis transcript chacune.

## Voir aussi

- [Transcript](/docs/transcript) — l'endpoint sous-jacent, supporte plus d'hébergeurs vidéo.
- [Documents](/docs/documents) — pour les PDF et fichiers Office.
- Cas d'usage : [Video Intelligence](/docs/guides/youtube).
`;
