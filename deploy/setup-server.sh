#!/bin/bash
# ============================================================
# RootAccess v2 — Setup Bare Metal Server
# ============================================================
# Exécuter en tant que root sur le serveur Hetzner
#   sudo bash deploy/setup-server.sh
# ============================================================

set -euo pipefail

DEPLOY_USER="deploy"
APP_DIR="/home/${DEPLOY_USER}/rootaccess"
BACKUP_DIR="/home/${DEPLOY_USER}/backups"

green() { printf "\033[32m%s\033[0m\n" "$1"; }
red()   { printf "\033[31m%s\033[0m\n" "$1"; }
bold()  { printf "\033[1m%s\033[0m\n" "$1"; }
step()  { echo ""; bold "═══ $1 ═══"; }

# ── Vérifications préalables ─────────────────────────────
if [ "$(id -u)" -ne 0 ]; then
    red "Ce script doit être exécuté en tant que root (sudo bash deploy/setup-server.sh)"
    exit 1
fi

step "1/10 — Mise à jour système"
apt update && apt upgrade -y

step "2/10 — Création de l'utilisateur deploy"
if id "$DEPLOY_USER" &>/dev/null; then
    green "  Utilisateur $DEPLOY_USER existe déjà"
else
    useradd -m -s /bin/bash "$DEPLOY_USER"
    usermod -aG sudo "$DEPLOY_USER"
    green "  Utilisateur $DEPLOY_USER créé"
fi

step "3/10 — Installation des dépendances"
apt install -y \
    build-essential cmake pkg-config libssl-dev \
    git curl wget unzip tmux htop btop rsync \
    postgresql postgresql-contrib redis-server \
    clang lsb-release wget apt-transport-https

green "  Dépendances installées"

step "4/10 — Configuration SSD2 pour PostgreSQL"
# Vérifier si nvme1n1 existe
if [ -b /dev/nvme1n1 ]; then
    # Vérifier si déjà monté
    if mountpoint -q /var/lib/postgresql/data; then
        green "  SSD2 déjà monté sur /var/lib/postgresql/data"
    else
        # Vérifier si déjà formaté
        if blkid /dev/nvme1n1 | grep -q ext4; then
            green "  SSD2 déjà formaté"
        else
            mkfs.ext4 /dev/nvme1n1
            green "  SSD2 formaté (ext4)"
        fi

        mkdir -p /var/lib/postgresql/data
        mount /dev/nvme1n1 /var/lib/postgresql/data

        # Persistance dans fstab
        if ! grep -q "nvme1n1" /etc/fstab; then
            echo "/dev/nvme1n1 /var/lib/postgresql/data ext4 defaults,noatime 0 2" >> /etc/fstab
        fi
        green "  SSD2 monté et ajouté à fstab"
    fi
else
    red "  nvme1n1 non trouvé — PostgreSQL utilisera le disque principal"
fi

step "5/10 — Installation Rust + mold"
if [ -f "/home/${DEPLOY_USER}/.cargo/bin/rustc" ]; then
    green "  Rust déjà installé"
else
    su - "$DEPLOY_USER" -c 'curl --proto "=https" --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y'
    green "  Rust installé"
fi

# Installer mold
apt install -y mold 2>/dev/null || {
    # Fallback : builder mold depuis les sources
    apt install -y cmake g++
    cd /tmp
    git clone --depth=1 https://github.com/rui314/mold.git
    cd mold
    make -j$(nproc)
    make install
    cd /
    rm -rf /tmp/mold
}
green "  mold installé"

# Configurer cargo pour mold
su - "$DEPLOY_USER" -c 'mkdir -p ~/.cargo'
su - "$DEPLOY_USER" -c 'cat > ~/.cargo/config.toml << EOF
[target.x86_64-unknown-linux-gnu]
linker = "clang"
rustflags = ["-C", "link-arg=-fuse-ld=mold"]

[net]
git-fetch-with-cli = true
EOF'
green "  Cargo configuré avec mold"

step "6/10 — Configuration PostgreSQL"
# Arrêter PostgreSQL pour déplacer les données
systemctl stop postgresql

# Déplacer les données existantes vers SSD2
if [ -d /var/lib/postgresql/data ] && [ ! "$(ls -A /var/lib/postgresql/data 2>/dev/null)" ]; then
    rsync -av /var/lib/postgresql/main/ /var/lib/postgresql/data/main/ 2>/dev/null || true
fi

# Configurer datadir
PG_CONF="/etc/postgresql/15/main/postgresql.conf"
if [ -f "$PG_CONF" ]; then
    sed -i "s|^#*data_directory = .*|data_directory = '/var/lib/postgresql/data/main'|" "$PG_CONF"
fi

systemctl start postgresql
systemctl enable postgresql

# Créer la DB et l'utilisateur
sudo -u postgres psql -c "CREATE DATABASE neuro_db;" 2>/dev/null || green "  DB neuro_db existe déjà"
sudo -u postgres psql -c "CREATE USER neuro WITH PASSWORD 'neuro_prod_$(openssl rand -hex 8)';" 2>/dev/null || green "  User neuro existe déjà"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE neuro_db TO neuro;" 2>/dev/null || true
sudo -u postgres psql -c "ALTER DATABASE neuro_db OWNER TO neuro;" 2>/dev/null || true

# Afficher le mot de passe généré
DB_PASS=$(sudo -u postgres psql -t -c "SELECT passwd FROM pg_shadow WHERE usename='neuro';" 2>/dev/null | tr -d ' ')
green "  PostgreSQL configuré — mot de passe neuro: $DB_PASS"
echo "$DB_PASS" > /tmp/neuro_db_password

# Configurer redis
systemctl enable redis-server
systemctl start redis-server
green "  Redis configuré"

step "7/10 — Construction de oul-c (llama.cpp)"
if [ -d "${APP_DIR}/third_party/oul-c/build" ]; then
    green "  oul-c déjà construit"
else
    su - "$DEPLOY_USER" -c "
        cd ${APP_DIR}/third_party/oul-c
        cmake -B build -DCMAKE_BUILD_TYPE=Release \
            -DBUILD_SHARED_LIBS=ON \
            -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \
            -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF \
            -DLLAMA_BUILD_TOOLS=OFF -DLLAMA_BUILD_SERVER=OFF
        cmake --build build -j\$(nproc)
    "
    green "  oul-c construit"
fi

step "8/10 — Build neuro-api + neuro-worker (release)"
su - "$DEPLOY_USER" -c "
    cd ${APP_DIR}
    source ~/.cargo/env
    cargo build --release -p neuro-api -p neuro-worker 2>&1 | tail -5
"
# Copier les binaires
cp "${APP_DIR}/target/release/neuro-api" "/home/${DEPLOY_USER}/neuro-api"
cp "${APP_DIR}/target/release/neuro-worker" "/home/${DEPLOY_USER}/neuro-worker"
chmod +x "/home/${DEPLOY_USER}/neuro-api" "/home/${DEPLOY_USER}/neuro-worker"
chown "${DEPLOY_USER}:${DEPLOY_USER}" "/home/${DEPLOY_USER}/neuro-api" "/home/${DEPLOY_USER}/neuro-worker"
green "  Binaires construits et installés"

step "9/10 — Installation Caddy"
if command -v caddy &>/dev/null; then
    green "  Caddy déjà installé"
else
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
    apt update
    apt install -y caddy
    green "  Caddy installé"
fi

# Installer la config Caddy
cp "${APP_DIR}/deploy/Caddyfile" /etc/caddy/Caddyfile
mkdir -p /var/log/caddy
systemctl enable caddy
systemctl restart caddy
green "  Caddy configuré"

step "10/10 — Systemd services + backup"
# Installer les services
cp "${APP_DIR}/deploy/systemd/neuro-api.service" /etc/systemd/system/
cp "${APP_DIR}/deploy/systemd/neuro-worker.service" /etc/systemd/system/

# Adapter le mot de passe dans le .env
DB_PASS=$(cat /tmp/neuro_db_password)
if [ -f "${APP_DIR}/.env" ]; then
    sed -i "s|CHANGE_ME_STRONG_PASSWORD|${DB_PASS}|g" "${APP_DIR}/.env"
fi

systemctl daemon-reload
systemctl enable neuro-api neuro-worker
systemctl start neuro-api neuro-worker
green "  Services démarrés"

# Backup script
chmod +x "${APP_DIR}/deploy/backup.sh"
mkdir -p "$BACKUP_DIR"
(sudo crontab -l 2>/dev/null; echo "0 3 * * * ${APP_DIR}/deploy/backup.sh") | sudo crontab -
green "  Backup quotidien configuré (3h du matin)"

# ── Résumé ───────────────────────────────────────────────
echo ""
bold "═══════════════════════════════════════════════════════"
bold "  DÉPLOIEMENT TERMINÉ"
bold "═══════════════════════════════════════════════════════"
echo ""
echo "  Utilisateur : $DEPLOY_USER"
echo "  App dir     : $APP_DIR"
echo "  Binaire     : ~/neuro-api (port 3000)"
echo "  Frontend    : ~/rootaccess/frontend/dist/"
echo "  PostgreSQL  : neuro_db (user: neuro)"
echo "  Redis       : localhost:6379"
echo "  Caddy       : port 80"
echo ""
echo "  Mot de passe DB : $DB_PASS"
echo "  (sauvegardé dans /tmp/neuro_db_password)"
echo ""
echo "  Prochaines étapes :"
echo "    1. Éditer ${APP_DIR}/.env avec les vrais secrets"
echo "    2. Copier les modèles GGUF dans ${APP_DIR}/models/"
echo "    3. Lancer les migrations : cd ${APP_DIR} && ./scripts/run_migrations.sh"
echo "    4. Tester : ${APP_DIR}/deploy/test-deployment.sh"
echo ""
