#!/usr/bin/env bash
# Adtrak One-Line Installer
# Usage: curl -fsSL https://raw.githubusercontent.com/yourusername/adtrak/main/install.sh | bash

set -euo pipefail

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

REPO_URL="https://github.com/yourusername/adtrak.git"  # <-- UPDATE THIS TO YOUR REPO
INSTALL_DIR="${1:-$HOME/adtrak}"
NODE_MIN_VERSION=22

log() { echo -e "${BLUE}[adtrak]${NC} $*"; }
ok() { echo -e "${GREEN}[ok]${NC} $*"; }
warn() { echo -e "${YELLOW}[warn]${NC} $*"; }
err() { echo -e "${RED}[err]${NC} $*" >&2; }

check_node() {
  if ! command -v node >/dev/null; then
    err "Node.js not found. Install Node.js ${NODE_MIN_VERSION}+ first: https://nodejs.org"
    exit 1
  fi
  local version
  version=$(node --version | sed 's/v//' | cut -d. -f1)
  if (( version < NODE_MIN_VERSION )); then
    err "Node.js ${NODE_MIN_VERSION}+ required. Found v${version}."
    exit 1
  fi
  ok "Node.js $(node --version)"
}

check_git() {
  if ! command -v git >/dev/null; then
    err "git not found. Install git first."
    exit 1
  fi
  ok "git found"
}

prompt_config() {
  echo
  log "Configuration required:"
  echo

  read -rp "Admin email: " ADMIN_EMAIL
  while [[ -z "$ADMIN_EMAIL" ]]; do
    read -rp "Admin email (required): " ADMIN_EMAIL
  done

  read -rsp "Admin password (min 8 chars): " ADMIN_PASSWORD
  echo
  while [[ ${#ADMIN_PASSWORD} -lt 8 ]]; do
    read -rsp "Admin password too short (min 8 chars): " ADMIN_PASSWORD
    echo
  done

  read -rp "Public Base URL (e.g., https://track.example.com): " BASE_URL
  while [[ -z "$BASE_URL" || ! "$BASE_URL" =~ ^https?:// ]]; do
    read -rp "Base URL must start with http:// or https://: " BASE_URL
  done
  BASE_URL="${BASE_URL%/}"  # strip trailing slash

  # Generate secure session secret
  SESSION_SECRET=$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | xxd -p -c 64)
}

write_env() {
  cat > "$INSTALL_DIR/.env" <<EOF
# Server
PORT=8080
NODE_ENV=production
BASE_URL=$BASE_URL

# Data layer
DB_DRIVER=json
DATA_DIR=./data
DB_STRICT=1

# Sessions / cookies
SESSION_SECRET=$SESSION_SECRET
COOKIE_SECURE=true
TRUST_PROXY=1

# First admin account
ADMIN_EMAIL=$ADMIN_EMAIL
ADMIN_PASSWORD=$ADMIN_PASSWORD

# Logging
LOG_CLICKS=1

# Event bus
BUS_DRIVER=direct
BUS_FLUSH_MS=500
BUS_BATCH=500

# Rate limiting
COLLECT_RATE_PER_MIN=120
EOF
  ok ".env written to $INSTALL_DIR/.env"
}

main() {
  echo
  echo "╔══════════════════════════════════════╗"
  echo "║       Adtrak One-Line Installer     ║"
  echo "╚══════════════════════════════════════╝"
  echo

  check_node
  check_git

  # Clone or update
  if [[ -d "$INSTALL_DIR/.git" ]]; then
    log "Directory exists, pulling latest..."
    git -C "$INSTALL_DIR" pull
  else
    log "Cloning to $INSTALL_DIR..."
    git clone "$REPO_URL" "$INSTALL_DIR"
  fi

  cd "$INSTALL_DIR"

  # Install deps
  log "Installing dependencies..."
  npm ci --omit=dev 2>&1 | tail -5
  ok "Dependencies installed"

  # Config
  prompt_config
  write_env

  # Optional seed
  echo
  read -rp "Seed demo data? (y/N): " SEED_ANSWER
  if [[ "${SEED_ANSWER,,}" == "y" ]]; then
    log "Seeding demo data..."
    npm run seed
    ok "Demo data seeded"
  fi

  # Start
  echo
  log "Starting Adtrak on port 8080..."
  echo
  ok "Install complete! Access at: $BASE_URL (or http://localhost:8080)"
  ok "Login with: $ADMIN_EMAIL"
  echo
  echo "Press Ctrl+C to stop."
  echo

  # Run in foreground
  exec npm start
}

main "$@"