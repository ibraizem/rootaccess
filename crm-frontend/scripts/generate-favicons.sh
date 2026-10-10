#!/bin/bash

# Script to generate all favicon sizes from the source favicon.ico
# Requires ImageMagick (convert command)

SOURCE_ICO="/home/devlink/Bureau/RootAccess-v2/crm-frontend/public/favicon.ico"
PUBLIC_DIR="/home/devlink/Bureau/RootAccess-v2/crm-frontend/public"

# Generate PNG favicons from ICO
convert "$SOURCE_ICO" -resize 16x16 "$PUBLIC_DIR/favicon-16x16.png"
convert "$SOURCE_ICO" -resize 32x32 "$PUBLIC_DIR/favicon-32x32.png"
convert "$SOURCE_ICO" -resize 48x48 "$PUBLIC_DIR/favicon-48x48.png"
convert "$SOURCE_ICO" -resize 72x72 "$PUBLIC_DIR/favicon-72x72.png"
convert "$SOURCE_ICO" -resize 96x96 "$PUBLIC_DIR/favicon-96x96.png"
convert "$SOURCE_ICO" -resize 128x128 "$PUBLIC_DIR/favicon-128x128.png"
convert "$SOURCE_ICO" -resize 144x144 "$PUBLIC_DIR/favicon-144x144.png"
convert "$SOURCE_ICO" -resize 152x152 "$PUBLIC_DIR/favicon-152x152.png"
convert "$SOURCE_ICO" -resize 192x192 "$PUBLIC_DIR/favicon-192x192.png"
convert "$SOURCE_ICO" -resize 384x384 "$PUBLIC_DIR/favicon-384x384.png"
convert "$SOURCE_ICO" -resize 512x512 "$PUBLIC_DIR/favicon-512x512.png"

# Generate apple-touch-icon (180x180)
convert "$SOURCE_ICO" -resize 180x180 "$PUBLIC_DIR/apple-touch-icon.png"

# Generate Microsoft tile icons
convert "$SOURCE_ICO" -resize 70x70 "$PUBLIC_DIR/favicon-70x70.png"
convert "$SOURCE_ICO" -resize 150x150 "$PUBLIC_DIR/favicon-150x150.png"
convert "$SOURCE_ICO" -resize 310x310 "$PUBLIC_DIR/favicon-310x310.png"
convert "$SOURCE_ICO" -resize 310x150 "$PUBLIC_DIR/favicon-310x150.png"

echo "Favicons generated successfully!"
