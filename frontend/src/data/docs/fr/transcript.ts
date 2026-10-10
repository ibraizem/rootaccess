export const transcriptApiContent = `
# API Transcript

L'**API Transcript** extrait un transcript structuré depuis n'importe quelle URL vidéo — URLs YouTube watch, Shorts, liens courts \`youtu.be\` — avec timestamps et métadonnées. Pas de clé YouTube Data API requise, pas de quota par vidéo, pas de binaire headless browser côté client.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/transcript" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
    "lang": "fr"
  }'
\`\`\`

\`\`\`python
import requests

r = requests.post(
    "https://rootaccess.io/v1/transcript",
    headers={
        "Authorization": "Bearer VOTRE_TOKEN",
        "Content-Type": "application/json",
    },
    json={
        "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
        "lang": "fr",
    },
)
print(r.json()["title"])
for seg in r.json()["transcript"]:
    print(f"[{seg['start']:>6.1f}s] {seg['text']}")
\`\`\`

\`\`\`javascript
const res = await fetch("https://rootaccess.io/v1/transcript", {
  method: "POST",
  headers: {
    "Authorization": "Bearer VOTRE_TOKEN",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    video_url: "https://www.youtube.com/watch?v=kOedG3qA4Hk",
    lang: "fr",
  }),
});
const { transcript } = await res.json();
\`\`\`

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`video_url\` | string | requis | URL watch YouTube. Accepte \`/watch?v=\`, \`/shorts/\`, \`youtu.be/\`, et les query strings \`?v=\` dans les iframes. |
| \`lang\` | string | \`fr\` | Code ISO 639-1 de la piste captions préférée. Fallback gracieux si la langue est absente (cf. ci-dessous). |

## Sélection de la piste captions

L'API choisit la piste via une chaîne de priorité :

1. **Langue demandée** — paramètre \`lang\`, match exact sur \`languageCode\`.
2. **Français (\`fr\`)** — défaut si pas de \`lang\` fourni.
3. **Anglais (\`en\`)** — fallback universel.
4. **Première piste dispo** — typiquement l'auto-générée (\`asr\`).

Si aucune piste n'existe (live-streams, age-restricted, privées, vidéos musicales captions désactivées), l'API renvoie \`404 Transcript unavailable\`.

## Réponse

\`\`\`json
{
  "video_id": "kOedG3qA4Hk",
  "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
  "title": "Rust in 100 Seconds",
  "channel": "Fireship",
  "duration_sec": 108,
  "language": "en",
  "transcript": [
    { "start": 0.0, "text": "Rust is a multi-paradigm systems programming language..." },
    { "start": 5.2, "text": "It was designed by Graydon Hoare at Mozilla..." }
  ],
  "full_text": "Rust is a multi-paradigm systems programming language... It was designed by Graydon Hoare at Mozilla...",
  "segment_count": 42,
  "latency_ms": 1240
}
\`\`\`

L'array \`transcript\` préserve les timings caption. Le champ \`full_text\` est une concaténation aplatie et whitespace-collapsed — pratique pour input direct LLM (pas de chunking nécessaire).

## Cas d'usage

- **Vidéo → corpus RAG** : chunker chaque \`transcript[*].text\` et embedder via [/v1/embed](/docs/embed). Chaque segment porte son timestamp, donc les citations peuvent deep-link dans la vidéo.
- **Extraction de highlights** : passer \`full_text\` à [/v1/answer](/docs/answer) avec system prompt *"Renvoie les 5 citations les plus importantes avec leurs timestamps"*.
- **Résumé** : enchaîner avec [Answer](/docs/answer) — \`full_text\` devient le contexte system.
- **Traduction** : piper \`full_text\` dans [Translate](/docs/translate) pour internationaliser le contenu vidéo.
- **Revue conformité** : scanner les transcripts de vidéos brand-mention pour des termes ou claims interdits.

## Pipeline streaming (pas de SSE)

L'endpoint est **bloquant** — renvoie un seul payload complet. Latence médiane sur une vidéo de 10 minutes : 800 ms – 2 s, selon que les captions sont user-provided ou auto-générées. Pas de variante streaming — le fetch sous-jacent est suffisamment rapide pour que SSE n'améliore pas l'UX.

## Limites

- **Durée max vidéo** : pas de cap dur côté serveur, mais YouTube sert les pistes captions en chunks ; concaténation transparente. Les vidéos de conférence de 4h retournent en ~5 s.
- **Langues** : toute langue pour laquelle YouTube a des captions. La liste exhaustive par vidéo est publiée dans les métadonnées YouTube player.
- **Auto-traduction** : demander \`lang: "ja"\` sur une vidéo English-only renvoie la piste anglaise (pas une traduction YouTube). Pour traduire le transcript, chaîner avec [/v1/translate](/docs/translate).
- **Extractions en échec** (live streams sans captions, age-restricted, members-only, captions désactivées) renvoient \`404\` et ne sont **pas** facturées.

## Tarification

**0,0015 € par vidéo**, flat. Même prix peu importe durée ou langue. Échecs non facturés. Pas de quota ; le volume scale avec votre tier RPM (cf. [Rate Limits](/docs/rate-limits)).

## Voir aussi

- [API YouTube](/docs/youtube) — wrapper convenience focalisé sur les URLs YouTube (même endpoint).
- [Documents](/docs/documents) — pour les PDF et fichiers Office.
- Cas d'usage : [Video Intelligence](/docs/guides/youtube).
`;
