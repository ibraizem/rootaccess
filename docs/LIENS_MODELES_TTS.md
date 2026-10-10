# Liens de téléchargement — Modèles TTS

## Modèle LLM (DarijaTTS)
- **Déjà présent** : `models/darija-tts-q8_0.gguf` (512MB)
- Repo : https://huggingface.co/KandirResearch/DarijaTTS-v0.1-500M
- Fichier GGUF : `unsloth.Q8_0.gguf`

## WavTokenizer — Vocoder (déjà présent)
- **Déjà présent** : `models/wavtokenizer-large-75-f16.gguf` (125MB)
- Converti depuis `novateur/WavTokenizer-large-speech-75token`

## WavTokenizer — Encoder (MANQUANT, nécessaire pour voice cloning)
- **Taille** : 1.67 GB
- **Lien** : https://huggingface.co/novateur/WavTokenizer-large-speech-75token/resolve/main/wavtokenizer_large_speech_320_v2.ckpt
- **Destination** : `third_party/oul-c/WavTokenizer-large-speech-75token/wavtokenizer_large_speech_320_v2.ckpt`

### Commandes de téléchargement

```bash
# Option 1 — wget
cd third_party/oul-c/WavTokenizer-large-speech-75token
wget "https://huggingface.co/novateur/WavTokenizer-large-speech-75token/resolve/main/wavtokenizer_large_speech_320_v2.ckpt"

# Option 2 — git lfs
cd third_party/oul-c/WavTokenizer-large-speech-75token
git lfs install && git lfs pull

# Option 3 — curl
cd third_party/oul-c/WavTokenizer-large-speech-75token
curl -L -o wavtokenizer_large_speech_320_v2.ckpt \
  "https://huggingface.co/novateur/WavTokenizer-large-speech-75token/resolve/main/wavtokenizer_large_speech_320_v2.ckpt"
```

## Après téléchargement

```bash
# Extraire les codes speaker depuis un fichier audio
python3 scripts/extract_speaker.py models/ref_darija.mp3 /tmp/speaker.json

# Tester le TTS avec voice cloning
./third_party/oul-c/build/bin/llama-tts \
  -m models/darija-tts-q8_0.gguf \
  -mv models/wavtokenizer-large-75-f16.gguf \
  -p "السلام عليكم كيداير" \
  -o /tmp/test.wav \
  --tts-speaker-file /tmp/speaker.json
```
