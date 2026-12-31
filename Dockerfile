FROM rust:bookworm AS builder
WORKDIR /src
COPY backend/Cargo.toml backend/Cargo.lock* ./
COPY backend/crates ./crates
COPY backend/migrations ./migrations
COPY backend/config ./config
RUN cargo build --release --bin fightfor-api

FROM debian:bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
RUN groupadd --system app && useradd --system --gid app --home-dir /app app
WORKDIR /app
COPY --from=builder /src/target/release/fightfor-api /app/fightfor-api
COPY --from=builder /src/config /app/config
RUN mkdir -p /app/data/media/public /app/data/media/private && chown -R app:app /app
USER app
EXPOSE 8080
ENTRYPOINT ["/app/fightfor-api"]
CMD ["serve"]
