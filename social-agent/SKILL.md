---
name: allax-social
description: Allax Social — publiez sur 28+ réseaux depuis le CRM Allax. Gérez les intégrations, créez des posts, uploadez des médias et consultez les analytics.
homepage: https://github.com/anomalyco/RootAccess-v2
metadata: {"openclaw":{"emoji":"🌐","requires":{"bins":["curl"],"env":["ALLAX_API_URL","ALLAX_API_KEY"]}}}
---

## Install

Le CLI est disponible dans le repo :

```bash
alias allax-social="${PWD}/social-agent/allax-social.sh"
```

Ou créez un lien :

```bash
ln -sf "${PWD}/social-agent/allax-social.sh" /usr/local/bin/allax-social
```

---

| Property | Value |
|----------|-------|
| **name** | allax-social |
| **description** | Publication multi-plateforme et analytics pour le CRM Allax |
| **allowed-tools** | Bash(allax-social:*) |

---

## ⚠️ Authentication

Le CLI nécessite le CRM backend Allax qui tourne sur `localhost:3001` :

```bash
export ALLAX_API_URL=http://localhost:3001
# Optionnel : API key si auth activée
export ALLAX_API_KEY=votre_api_key
```

---

## Workflow principal

1. **Lister les comptes connectés** → `integrations:list`
2. **Créer un post** → `posts:create -c "contenu" -s "date" -i "id-integration"`
3. **Uploader un média** → `upload file.jpg`
4. **Publier** → `posts:publish <id>`
5. **Analyser** → `analytics`

---

## Commandes essentielles

### Intégrations

```bash
# Lister les comptes connectés
allax-social integrations:list

# Obtenir l'URL d'auth OAuth pour un provider
allax-social integrations:social linkedin
allax-social integrations:social twitter
allax-social integrations:social instagram
```

### Posts

```bash
# Créer un post programmé
allax-social posts:create \
  -c "Découvrez notre nouveau service !" \
  -s "2026-06-10T09:00:00Z" \
  -i "integ-123"

# Créer un brouillon
allax-social posts:create \
  -c "Contenu du post" \
  -s "2026-06-10T09:00:00Z" \
  -t draft \
  -i "integ-123"

# Post avec image (uploader d'abord — voir ci-dessous)
IMG=$(allax-social upload image.jpg | jq -r '.path')
allax-social posts:create \
  -c "Regardez cette image !" \
  -s "2026-06-10T09:00:00Z" \
  -m "$IMG" \
  -i "integ-123"

# Lister les posts
allax-social posts:list

# Publier un brouillon
allax-social posts:publish <post-id>

# Supprimer un post
allax-social posts:delete <post-id>
```

### Analytics

```bash
# Résumé global
allax-social analytics

# Analytics d'une plateforme
allax-social analytics:platform <integration-id>

# Analytics des 30 derniers jours
allax-social analytics:platform <integration-id> -d 30

# Meilleur créneau de publication
allax-social analytics:best-time
```

### Média

```bash
# Uploader une image
allax-social upload image.jpg

# Uploader une vidéo
allax-social upload video.mp4
```

---

## Exemples de workflows complets

### Workflow 1 : Post simple sur LinkedIn

```bash
# 1. Récupérer l'ID LinkedIn
LINKEDIN_ID=$(allax-social integrations:list | jq -r '.[] | select(.identifier=="linkedin") | .id')

# 2. Créer le post
allax-social posts:create \
  -c "Fier de vous annoncer le lancement de notre nouveau service ! 🚀\n\nAprès des mois de travail, nous sommes enfin prêts.\n\nDécouvrez-le sur https://allax.ai" \
  -s "2026-06-10T10:00:00Z" \
  -i "$LINKEDIN_ID"
```

### Workflow 2 : Post multi-plateforme avec image

```bash
# 1. Uploader l'image
IMG=$(allax-social upload header.jpg | jq -r '.path')

# 2. IDs des plateformes
LINKEDIN_ID=$(allax-social integrations:list | jq -r '.[] | select(.identifier=="linkedin") | .id')
TWITTER_ID=$(allax-social integrations:list | jq -r '.[] | select(.identifier=="twitter") | .id')

# 3. Post sur chaque plateforme
for id in "$LINKEDIN_ID" "$TWITTER_ID"; do
  allax-social posts:create \
    -c "Notre nouvelle feature est disponible !\n\n$IMG" \
    -s "2026-06-10T14:00:00Z" \
    -m "$IMG" \
    -i "$id"
done
```

---

## Dépannage

| Erreur | Solution |
|--------|----------|
| `Connection refused` | Vérifier que le CRM backend tourne sur `$ALLAX_API_URL` |
| `401 Unauthorized` | Vérifier `ALLAX_API_KEY` ou les cookies de session |
| `Integration not found` | Vérifier l'ID avec `integrations:list` |
| `File not found` | Vérifier le chemin du fichier à uploader |
