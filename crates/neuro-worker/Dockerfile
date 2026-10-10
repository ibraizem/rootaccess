# Dockerfile pour neuro-worker
# Construction multi-étapes pour optimiser la taille et la sécurité

# Étape de build
FROM rust:1.80-slim as builder

# Labels pour métadonnées
LABEL maintainer="Neuro Leads Team"
LABEL description="Worker backend pour Neuro Leads - Génération de leads B2B"
LABEL version="1.0"

# Variables d'environnement pour l'optimisation
ENV CARGO_HOME=/usr/local/cargo
ENV CARGO_TARGET_DIR=/app/target

# Création d'un utilisateur non-root pour la sécurité
RUN useradd --create-home --shell /bin/bash --user-group --uid 1001 rust

WORKDIR /app

# Installation des dépendances système nécessaires
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

# Copie des fichiers de configuration du workspace
COPY Cargo.toml Cargo.lock ./

# Copie des crates internes (pour optimiser le cache Docker)
COPY crates/neuro-models ./crates/neuro-models
COPY crates/neuro-lib ./crates/neuro-lib
COPY crates/neuro-worker ./crates/neuro-worker

# Changement de propriétaire pour l'utilisateur rust
RUN chown -R rust:rust /app
USER rust

# Build de l'application en mode release
RUN cargo build --release -p neuro-worker

# Étape d'exécution
FROM debian:bookworm-slim

# Labels pour la sécurité et les métadonnées
LABEL maintainer="Neuro Leads Team"
LABEL description="Runtime pour neuro-worker"
LABEL version="1.0"

# Variables d'environnement d'exécution
ENV RUST_LOG=neuro_worker=info
ENV APP_USER=neuro-worker

# Création d'un utilisateur non-root pour la sécurité
RUN groupadd --gid 1001 neuro-worker && \
    useradd --create-home --shell /bin/bash --uid 1001 --gid 1001 neuro-worker

WORKDIR /app

# Installation des dépendances d'exécution minimales
RUN apt-get update && apt-get install -y \
    ca-certificates \
    libssl3 \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

# Copie du binaire depuis l'étape de build
COPY --from=builder /app/target/release/neuro-worker ./neuro-worker

# Changement de propriétaire et permissions sécurisées
RUN chown neuro-worker:neuro-worker ./neuro-worker && \
    chmod 755 ./neuro-worker

# Passage à l'utilisateur non-root
USER neuro-worker

# Exposition du port (si nécessaire pour métriques/health)
EXPOSE 9090

# Health check pour vérifier que l'application fonctionne
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD ["./neuro-worker", "--health"] || exit 1

# Commande d'exécution
CMD ["./neuro-worker"]
