#!/bin/bash

# Script to generate favicons using ffmpeg
# ffmpeg can extract frames from ico files and resize

PUBLIC_DIR="/home/devlink/Bureau/RootAccess-v2/crm-frontend/public"

# Generate PNG favicons from ICO using ffmpeg
# ffmpeg -i input.ico -vf "scale=16:16" output-16x16.png

ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=16:16" "$PUBLIC_DIR/favicon-16x16.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=32:32" "$PUBLIC_DIR/favicon-32x32.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=48:48" "$PUBLIC_DIR/favicon-48x48.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=72:72" "$PUBLIC_DIR/favicon-72x72.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=96:96" "$PUBLIC_DIR/favicon-96x96.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=128:128" "$PUBLIC_DIR/favicon-128x128.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=144:144" "$PUBLIC_DIR/favicon-144x144.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=152:152" "$PUBLIC_DIR/favicon-152x152.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=192:192" "$PUBLIC_DIR/favicon-192x192.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=384:384" "$PUBLIC_DIR/favicon-384x384.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=512:512" "$PUBLIC_DIR/favicon-512x512.png" 2>/dev/null

# Apple touch icon
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=180:180" "$PUBLIC_DIR/apple-touch-icon.png" 2>/dev/null

# Microsoft tile icons
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=70:70" "$PUBLIC_DIR/favicon-70x70.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=150:150" "$PUBLIC_DIR/favicon-150x150.png" 2>/dev/null
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=310:310" "$PUBLIC_DIR/favicon-310x310.png" 2>/dev/null

# Wide tile
ffmpeg -y -i "$PUBLIC_DIR/favicon.ico" -vf "scale=310:150,pad=310:150:0:0:white" "$PUBLIC_DIR/favicon-310x150.png" 2>/dev/null

echo "Favicons generated successfully using ffmpeg!"
