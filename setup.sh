#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "=== LaTeX IDE Setup ==="
echo ""

# 1. Check Node.js
echo "[1/6] Checking prerequisites..."
if ! command -v node &>/dev/null; then
    echo "  Node.js not found. Installing via Homebrew..."
    if command -v brew &>/dev/null; then
        brew install node
    else
        echo "  ERROR: Neither Node.js nor Homebrew found."
        echo "  Install Node.js from https://nodejs.org/ or Homebrew from https://brew.sh/"
        exit 1
    fi
fi
echo "  Node.js: $(node --version)"

# 2. Check Docker
export PATH="/Applications/Docker.app/Contents/Resources/bin:/usr/local/bin:$PATH"
if ! command -v docker &>/dev/null; then
    echo "  ERROR: Docker not found. Install Docker Desktop from https://docker.com"
    exit 1
fi
echo "  Docker: $(docker --version 2>/dev/null || echo 'installed')"

# 3. Install code-server
echo "[2/6] Installing code-server..."
if ! command -v code-server &>/dev/null; then
    if command -v brew &>/dev/null; then
        brew install code-server
    else
        curl -fsSL https://code-server.dev/install.sh | sh
    fi
fi
echo "  code-server: $(code-server --version 2>/dev/null | head -1)"

# 4. Pull Docker image
echo "[3/6] Pulling TeX Live Docker image (this may take a while on first run)..."
docker pull --platform linux/amd64 ghcr.io/xu-cheng/texlive-full:latest

# 5. Build extension
echo "[4/6] Building LaTeX IDE extension..."
cd extension

# Download pdf.js if not present
if [ ! -d "vendor/pdfjs" ]; then
    echo "  Downloading pdf.js..."
    mkdir -p vendor/pdfjs
    PDFJS_VERSION="4.9.124"
    curl -sL "https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.min.mjs" -o vendor/pdfjs/pdf.min.mjs
    curl -sL "https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs" -o vendor/pdfjs/pdf.worker.min.mjs
    echo "  pdf.js ${PDFJS_VERSION} downloaded"
fi

# Download marked.js for chat markdown rendering
if [ ! -f "webview/chat/marked.min.js" ]; then
    echo "  Downloading marked.js..."
    curl -sL "https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js" -o webview/chat/marked.min.js
    echo "  marked.js downloaded"
fi

npm install
npm run compile
npx @vscode/vsce package --no-dependencies
cd ..

# 6. Install extension into code-server
echo "[5/6] Installing extension into code-server..."
VSIX_FILE=$(ls extension/*.vsix 2>/dev/null | head -1)
if [ -n "$VSIX_FILE" ]; then
    code-server --install-extension "$VSIX_FILE" --force
    echo "  Extension installed: $VSIX_FILE"
else
    echo "  ERROR: No .vsix file found. Build may have failed."
    exit 1
fi

# 7. Configure code-server
echo "[6/6] Configuring code-server..."
mkdir -p ~/.config/code-server
cp code-server-config/config.yaml ~/.config/code-server/config.yaml

# Create .env from template if it doesn't exist
if [ ! -f .env ]; then
    cp .env.example .env
    echo ""
    echo "  IMPORTANT: Edit latex-ide/.env and add your Anthropic API key:"
    echo "    ANTHROPIC_API_KEY=sk-ant-..."
fi

echo ""
echo "=== Setup complete! ==="
echo ""
echo "To start the IDE, run:"
echo "  cd latex-ide && ./launch.sh /path/to/your/thesis"
echo ""
echo "Example:"
echo "  ./launch.sh \"$(dirname "$(pwd)")\""
