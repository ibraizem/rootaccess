#!/bin/bash
# ============================================================
# RootAccess v2 — Backup PostgreSQL quotidien
# ============================================================
# Installer le cron :
#   (sudo crontab -l 2>/dev/null; echo "0 3 * * * /home/deploy/rootaccess/deploy/backup.sh") | sudo crontab -
# ============================================================

set -euo pipefail

BACKUP_DIR="/home/deploy/backups"
DATE=$(date +%Y%m%d_%H%M%S)
DB_NAME="neuro_db"
DB_USER="neuro"
RETENTION_DAYS=30

# Créer le répertoire de backup
mkdir -p "$BACKUP_DIR"

# Backup avec compression
PGPASSWORD="${DB_PASSWORD:-}" pg_dump -U "$DB_USER" -h localhost "$DB_NAME" \
    | gzip > "$BACKUP_DIR/${DB_NAME}_${DATE}.sql.gz"

# Vérifier la taille du backup
BACKUP_SIZE=$(du -h "$BACKUP_DIR/${DB_NAME}_${DATE}.sql.gz" | cut -f1)
echo "[$(date)] Backup terminé : ${DB_NAME}_${DATE}.sql.gz ($BACKUP_SIZE)"

# Nettoyer les backups vieux de plus de RETENTION_DAYS jours
find "$BACKUP_DIR" -name "*.sql.gz" -mtime +"$RETENTION_DAYS" -delete
REMAINING=$(find "$BACKUP_DIR" -name "*.sql.gz" | wc -l)
echo "[$(date)] Backups restants : $REMAINING"
