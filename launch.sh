#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

# Load environment variables
if [ -f .env ]; then
    set -a
    source .env
    set +a
fi

# Docker PATH
export PATH="/Applications/Docker.app/Contents/Resources/bin:/usr/local/bin:$PATH"

# Thesis directory: argument or parent directory
THESIS_DIR="${1:-$(dirname "$(pwd)")}"
PORT="${PORT:-8443}"
BIND_ADDR="127.0.0.1:${PORT}"

# Verify thesis directory
if [ ! -f "$THESIS_DIR/thesis.tex" ]; then
    echo "ERROR: No thesis.tex found in $THESIS_DIR"
    echo ""
    echo "Usage: ./launch.sh /path/to/thesis/directory"
    exit 1
fi

echo "=== LaTeX IDE ==="
echo "  Thesis: $THESIS_DIR"
echo "  URL:    http://${BIND_ADDR}/?folder=${THESIS_DIR}"
echo ""

# Ensure Docker is running
if ! docker info &>/dev/null 2>&1; then
    echo "Starting Docker Desktop..."
    open -a Docker
    printf "Waiting for Docker"
    while ! docker info &>/dev/null 2>&1; do
        printf "."
        sleep 2
    done
    echo " ready!"
fi

echo "Starting code-server..."
echo "Open http://${BIND_ADDR} in your browser"
echo ""

exec code-server \
    --bind-addr "$BIND_ADDR" \
    --auth none \
    --disable-telemetry \
    --disable-update-check \
    "$THESIS_DIR"
