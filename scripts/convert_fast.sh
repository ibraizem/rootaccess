#!/bin/bash
set -e

echo "🚀 Conversion de Neuro-fast (Safetensors -> AIC, Q8)..."

# Création du dossier de destination s'il n'existe pas
mkdir -p models/neuro-fast

# Suppression de l'éventuel ancien modèle corrompu
rm -f models/neuro-fast/*.aic

# Lancement de nc-convert en release pour de meilleures perf
cargo run --release --bin nc-convert -- \
    --config models/fast/config.json \
    --model models/fast/model.safetensors \
    --output models/neuro-fast/neuro_fast_v3.aic \
    --format q8

echo "✅ Modèle converti et disponible dans models/neuro-fast/neuro_fast_v3.aic"
