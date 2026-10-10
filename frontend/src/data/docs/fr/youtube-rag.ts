export const youtubeRagContent = `
# GUIDE 4 : VIDÉO INTELLIGENCE (YOUTUBE RAG) [STABLE]
### Extraire la connaissance sans télécharger les pixels.

## 1. Pourquoi le "Video RAG" est dur ?
Télécharger une vidéo de 1GB pour extraire 5KB de texte est une aberration écologique et économique.
Les outils comme ffmpeg ou whisper sont lourds à faire tourner en production.

**L'approche RootAccess :**
Nous interceptons le flux de métadonnées (sous-titres, chapitres, description) directement à la source. Nous ne touchons jamais au flux vidéo binaire.

## 2. Cas d'Usage : "Chat with Video"
Vous voulez permettre à vos utilisateurs de poser des questions sur une vidéo de 2h ?

### Étape 1 : Récupérer le Transcript

\\\`\\\`\\\`bash
curl -X POST https://rootaccess.io/v1/transcript \
  -d '{
    "url": "https://youtube.com/watch?v=VIDEO_ID",
    "lang": "auto",
    "timestamps": true
  }'
\\\`\\\`\\\`

### Sortie Structurée :

\\\`\\\`\\\`json
{
  "title": "Rust vs C++: The Final Battle",
  "segments": [
    { "start": "00:00:15", "text": "Memory safety is key..." },
    { "start": "00:00:45", "text": "Let's look at the borrow checker..." }
  ]
}
\\\`\\\`\\\`

### Étape 2 : L'Injection RAG
Injectez ce JSON dans votre LLM avec la consigne : *"En te basant sur les timestamps fournis, à quel moment parle-t-on du Borrow Checker ?"*.
`;
