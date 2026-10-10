#!/bin/bash
set -e

echo "🚀 Conversion de Neuro-web (Safetensors -> AIC, Q8)..."

# Lancement de nc-convert en release
cargo run --release --bin nc-convert -- \
    --config models/web/config.json \
    --model models/web/model.safetensors \
    --output models/neuro-web/neuro_web_v10.aic \
    --format q8

echo "✅ Modèle Neuro-web converti et disponible dans models/neuro-web/neuro_web_v10.aic"
