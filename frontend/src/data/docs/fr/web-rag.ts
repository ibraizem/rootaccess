export const webRagContent = `
# Guide 2 : Web RAG (Retrieval-Augmented Generation)
### Alimenter les LLMs avec du Signal Pur, pas du Bruit HTML.

## 1. La Philosophie "Signal-to-Noise"
Le web est sale (Popups, Navbars, Pubs, Scripts de tracking).
Si vous envoyez du HTML brut à un LLM (OpenAI/Mistral) :
*   **Vous gaspillez de l'argent :** 80% du code HTML est inutile (tokens facturés).
*   **Vous créez des hallucinations :** Le modèle peut lire le texte d'une publicité et croire que c'est le contenu de l'article.

**RootAccess agit comme un filtre de purification industrielle.**

## 2. Le Format "Markdown-First"
RootAccess ne se contente pas de retirer les balises \`<script>\`. Notre moteur Rust reconstruit la structure sémantique de la page.

Exemple de transformation :

**Input (Web) :** Une page complexe React avec 2MB de JS.
**Output (RootAccess) :**

\`\`\`markdown
# Titre de l'Article
*Auteur : Jean Dupont | Date : 17 Fév 2026*

Voici le contenu principal de l'article qui explique le concept...

## Sous-section technique
* Point clé 1
* Point clé 2
\`\`\`

Ce format est dense en information. Un article de 1000 mots tient en moins de 1.5k tokens, contre 15k tokens pour le HTML brut.

## 3. Stratégie de Grounding (Ancrage Factuel)
Pour éviter que votre RAG n'invente des faits, utilisez la combinaison **Search + Extract**.

### Le Pattern "Fact-Check" :

1.  **Requête :** "Quel est le prix de l'action Nvidia ?"
2.  **RootAccessSearch :** Trouve \`finance.yahoo.com/quote/NVDA\`.
3.  **RootAccessExtract :** Aspire la page.
4.  **Prompt Système RAG :**
    > "Tu es un assistant financier. Utilise UNIQUEMENT le contexte Markdown ci-dessous. Si l'information n'y est pas, dis 'Je ne sais pas'."

## 4. Gestion des Sites SPA (Single Page Apps)
Le cauchemar du RAG classique, ce sont les sites entièrement en JavaScript (React, Vue, Angular) qui apparaissent "vides" pour curl ou requests.

### La Solution RootAccess :
Notre moteur détecte automatiquement si une page nécessite un rendu DOM.
*   **Si le site est statique :** Nous utilisons un parser Rust ultra-rapide (50ms).
*   **Si le site est dynamique :** Nous activons le moteur de rendu interne (sans lancer de navigateur complet) pour capturer l'état final du DOM.

L'appel API reste le même. C'est transparent pour vous.

\`\`\`rust
// Exemple d'intégration RAG en Rust
let context = rootaccess::extract("https://react-heavy-site.com")
    .format(Format::Markdown)
    .await?;

let prompt = format!("Context:\\n{}\\n\\nQuestion:...", context);
// Envoyer 'prompt' à l'API /v1/answer ou à votre LLM préféré
\`\`\`

> **Note :** Utilisez des blocs de code sombres avec une coloration syntaxique vive.

> **⚠️ Warning :** Ne scrapez jamais en boucle sans utiliser nos proxies résidentiels rotatifs (inclus par défaut), sinon votre IP serveur sera bannie.

> **💡 Pro Tip :** Utilisez le paramètre \`freshness: "day"\` pour forcer Google/Bing à ne renvoyer que des contenus publiés il y a moins de 24h.
`;
