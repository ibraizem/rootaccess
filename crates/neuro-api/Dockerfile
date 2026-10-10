# Build stage
FROM rust:1.80-slim as builder

WORKDIR /app

# Install dependencies
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Copy workspace files
COPY Cargo.toml Cargo.lock ./
COPY crates/neuro-models ./crates/neuro-models
COPY crates/neuro-lib ./crates/neuro-lib
COPY crates/neuro-api ./crates/neuro-api

# Build the application
RUN cargo build --release -p neuro-api

# Runtime stage
FROM debian:bookworm-slim

WORKDIR /app

# Install runtime dependencies
RUN apt-get update && apt-get install -y \
    ca-certificates \
    libssl3 \
    && rm -rf /var/lib/apt/lists/*

# Copy binary from builder
COPY --from=builder /app/target/release/neuro-api ./neuro-api

EXPOSE 3000

CMD ["./neuro-api"]
