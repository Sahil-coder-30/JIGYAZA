#!/usr/bin/env bash
# Creates (or updates) the Kubernetes secrets from Backend/.env with `kubectl create secret`.
# Usage: ./k8s/create-secrets.sh [path to .env]
set -euo pipefail

ENV_FILE="${1:-$(cd "$(dirname "$0")/.." && pwd)/Backend/.env}"
[ -f "$ENV_FILE" ] || { echo "Env file not found: $ENV_FILE" >&2; exit 1; }

umask 077
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

# Prints the value of one key. Accepts KEY=value, KEY = value and quoted values.
read_env() {
  awk -v key="$1" '
    { sub(/\r$/, "") }
    match($0, /^[ \t]*[A-Za-z_][A-Za-z0-9_]*[ \t]*=/) {
      name = substr($0, 1, RLENGTH - 1); gsub(/[ \t]/, "", name)
      if (name != key) next
      value = substr($0, RLENGTH + 1); sub(/^[ \t]+/, "", value)
      quote = substr(value, 1, 1)
      if (quote == "\"" || quote == "\047") {
        value = substr(value, 2); value = substr(value, 1, index(value, quote) - 1)
      } else { sub(/#.*/, "", value); sub(/[ \t]+$/, "", value) }
      found = 1
    }
    END { if (!found) exit 1; printf "%s", value }
  ' "$ENV_FILE"
}

create_secret() {
  local name="$1" key; shift
  mkdir "$TMP_DIR/$name"
  for key in "$@"; do
    read_env "$key" > "$TMP_DIR/$name/$key" || { echo "Missing $key in $ENV_FILE" >&2; exit 1; }
  done
  # Values go through files, so they never show up in the process list or shell history
  kubectl create secret generic "$name" --from-file="$TMP_DIR/$name" --dry-run=client -o yaml | kubectl apply -f -
}

create_secret database MONGO_URI PORT REDIS_PASSWORD REDIS_HOST REDIS_PORT
create_secret google GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GOOGLE_REFRESH_TOKEN GOOGLE_USER \
  GOOGLE_ACCESS_TOKEN GOOGLE_APP_PASSWORD GOOGLE_AUTH_CLIENT_ID GOOGLE_AUTH_CLIENT_SECRET
create_secret ai MISTRAL_API_KEY TAVILY_API_KEY GOOGLE_GEMINI_API GOOGLE_GEMINI_API_KEY
create_secret jwt JWT_SECRET
