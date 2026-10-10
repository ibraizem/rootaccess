export const byokContent = `
# Bring Your Own Key (BYOK)

Utilisez **vos propres clés API providers** à travers la gateway unifiée RootAccess. Passerelle pure — RootAccess facture **0,00 €** pour le routage de votre clé. Vous payez directement votre provider.

## Pourquoi BYOK

- **Coût tokens en passthrough.** Quand vous utilisez votre propre clé OpenAI / Anthropic / Cerebras / Groq / Google, vous payez uniquement le tarif tokens publié par ce provider. Pas de markup.
- **Une seule API unifiée.** Gardez \`/v1/answer\` comme point d'intégration unique. Passez de Cerebras à Anthropic en changeant un paramètre — aucun changement de code.
- **Toutes les features RootAccess s'appliquent.** Recherche web, citations, streaming SSE, Deep Research, corpus privés, images — tout fonctionne identiquement en BYOK.
- **Chiffré au repos.** Clés stockées AES-256-GCM avec master key par serveur. Jamais en logs, jamais partagées entre users.

## Providers supportés

| Provider | Préfixe Model ID | Vision | Points forts |
| :--- | :--- | :--- | :--- |
| Cerebras | \`cerebras/<modèle>\` | ❌ | Latence ultra-basse sur GPT-OSS |
| OpenAI | \`openai/<modèle>\`, \`gpt-*\` | ✅ | Raisonnement, sortie structurée |
| Anthropic | \`anthropic/<modèle>\`, \`claude-*\` | ✅ | Long contexte, raisonnement rigoureux |
| Groq | \`groq/<modèle>\` | ⚠️ Dépend du modèle | Inférence LPU, plus rapide tokens/sec sur Llama |
| Google | \`google/<modèle>\`, \`gemini/<modèle>\`, \`gemini-*\` | ✅ | Contexte 2M tokens, multimodal natif |

## Enregistrer une clé

Ouvrez **Dashboard → BYOK → Add key**, choisissez le provider, collez votre clé, donnez un label optionnel. La clé est chiffrée à la sauvegarde ; le plaintext n'est plus jamais affiché ensuite.

| Provider | Où obtenir une clé | Free tier ? |
| :--- | :--- | :--- |
| Cerebras | [cloud.cerebras.ai](https://cloud.cerebras.ai/) | ✅ Généreux |
| OpenAI | [platform.openai.com](https://platform.openai.com/api-keys) | ❌ Payant |
| Anthropic | [console.anthropic.com](https://console.anthropic.com/) | ✅ Crédits d'essai |
| Groq | [console.groq.com](https://console.groq.com/keys) | ✅ Généreux |
| Google Gemini | [aistudio.google.com](https://aistudio.google.com/apikey) | ✅ Très généreux |

Vous ne pouvez avoir qu'**une seule clé active par provider par user**. Pour faire tourner, révoquez l'ancienne d'abord (bouton Revoke dans le panel BYOK), puis enregistrez la nouvelle.

## Utilisation

Une fois enregistrée, BYOK s'active automatiquement quand vous ciblez un modèle du provider correspondant. Aucun flag dans la requête.

\`\`\`bash
# Enregistrez d'abord la clé via le Dashboard
# Puis appelez /v1/answer avec n'importe quel modèle compatible :

curl -X POST "https://rootaccess.io/v1/answer" \\
  -H "Authorization: Bearer VOTRE_TOKEN_ROOTACCESS" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "Résume les derniers amendements EU AI Act",
    "model": "anthropic/claude-sonnet-4-6"
  }'
\`\`\`

La réponse inclut \`provider: "anthropic"\` et \`used_byok: true\` pour vérifier le routage.

## Tarification

| Mode | Coût par appel | Coût tokens |
| :--- | :--- | :--- |
| Tier Rapide — \`ra_rapide\` (LLM open-source servi par RootAccess, rapide) | 0,0035 € | inclus |
| Tier Équilibré — \`ra_equilibre\` (LLM open-source servi par RootAccess, optimisé web) | 0,0025 € | inclus |
| Tier Profond — \`ra_profonde\` (LLM open-source servi par RootAccess, raisonnement profond) | 0,0030 € | inclus |
| Tier Max — \`ra_max\` (LLM open-source servi par RootAccess, qualité max) | 0,0050 € | inclus |
| Tier Pro — \`rootaccess-fast\` (Cerebras) | 0,0050 € | inclus dans le markup |
| **BYOK** | **Passerelle gratuite (0,00 €)** | direct chez le provider, votre facture |

BYOK est une passerelle pure — RootAccess ne facture rien pour le routage de votre clé. Vous payez votre provider directement sur son dashboard. L'orchestration autour de l'appel (recherche web, extraction, déduplication, citations, fusion RAG, retry/backoff, stockage réponse, enforcement rate-limits) est également gratuite quand vous apportez votre propre clé.

## Modèle de sécurité

- **AES-256-GCM** avec master key par serveur (env var \`BYOK_ENCRYPTION_KEY\`, 32 bytes hex aléatoires).
- **Pas de logs plaintext.** Clés jamais visibles dans request logs, Sentry, ou vues admin.
- **Isolation par user.** Un user ne peut jamais lire ni utiliser les clés d'un autre.
- **Révocation.** \`Revoke\` supprime le ciphertext de la DB ; la clé devient immédiatement inutilisable.
- **Audit trail.** Chaque lookup BYOK enregistre \`(user_id, provider, key_id)\` dans api_logs.

## Limitations

- BYOK s'applique uniquement à l'**inférence LLM**. Les capacités d'infrastructure RootAccess (recherche web, scraping anti-bot, embeddings multilingues) utilisent toujours notre infrastructure serveur — pas de BYOK pour celles-là.
- Si votre clé BYOK renvoie une erreur 401 / quota, RootAccess **fallback sur la clé serveur** pour cette requête (et facture tier Pro). Évite les breakages côté users finaux pendant que vous corrigez le billing chez votre provider. Configurable via dashboard.

## Roadmap

- API self-serve de rotation (\`POST /v1/byok/:provider/rotate\`).
- Limites de dépense par clé avec auto-revoke au seuil.
- BYOK Cohere, Mistral, xAI Grok, DeepSeek.
`;
