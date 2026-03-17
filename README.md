# Texclaw

**An Overleaf-like LaTeX IDE with AI chat, built on VS Code (code-server)**

Texclaw gives you a full VS Code editor in your browser with live PDF preview, auto-compilation, and an AI-powered chat sidebar — all running locally on your machine.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-macOS-lightgrey.svg)
![VS Code](https://img.shields.io/badge/code--server-4.x-blue.svg)

---

## Features

| Feature | Description |
|---|---|
| **VS Code in the Browser** | Full code-server IDE with syntax highlighting, autocomplete, and extensions |
| **Live PDF Preview** | Side-by-side PDF viewer using pdf.js — auto-refreshes on save with scroll position preserved |
| **Auto-Compile on Save** | File watcher triggers `latexmk` via Docker after a 1.5s debounce |
| **AI Chat Sidebar** | Claude-powered assistant that understands your LaTeX project and can insert suggestions at your cursor |
| **Error Diagnostics** | Parses `thesis.log` and surfaces errors/warnings in the VS Code Problems panel with file and line info |
| **Docker Compilation** | No native LaTeX install needed — compiles inside the `texlive-full` Docker image |

---

## Quick Start

### Prerequisites

| Software | Install |
|---|---|
| [Node.js](https://nodejs.org/) 20+ | `brew install node` |
| [Docker Desktop](https://docker.com) | `brew install --cask docker` |

### 1. Clone and set up

```bash
git clone https://github.com/Abdelrhman-Rayis/Texclaw.git
cd Texclaw
chmod +x setup.sh launch.sh
./setup.sh
```

This installs code-server, pulls the TeX Live Docker image (~4.5 GB), builds the extension, and installs it.

### 2. Add your API key (for AI chat)

```bash
cp .env.example .env
# Edit .env and add your Anthropic API key:
# ANTHROPIC_API_KEY=sk-ant-api03-YOUR-KEY-HERE
```

Get an API key at [console.anthropic.com](https://console.anthropic.com/).

### 3. Launch

```bash
./launch.sh /path/to/your/latex/project
```

Open **http://localhost:8443** in your browser.

---

## Usage

### Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Cmd+Alt+B` | Compile LaTeX |
| `Cmd+Alt+V` | Show PDF Preview |

### Commands (Command Palette)

- **LaTeX IDE: Compile** — Run `latexmk` via Docker
- **LaTeX IDE: Show PDF Preview** — Open the PDF viewer panel
- **LaTeX IDE: Compile and Show PDF** — Both at once
- **LaTeX IDE: Stop Compilation** — Kill a running compilation
- **LaTeX IDE: Clean Auxiliary Files** — Run `latexmk -C`

### AI Chat

1. Click the **LaTeX IDE** icon in the left activity bar
2. Type your question in the chat input
3. Enable **"Include editor context"** to send your current selection or cursor position as context
4. Click **"Insert"** on any code block in the AI response to insert it at your cursor

**Example prompts:**
- "Rewrite this paragraph to be more concise"
- "Fix the LaTeX error on this line"
- "Add a table summarising these three approaches"
- "What citation command should I use for biblatex?"

---

## Project Structure

```
Texclaw/
├── setup.sh                         # One-time installation
├── launch.sh                        # Daily launcher
├── .env.example                     # API key template
├── code-server-config/
│   └── config.yaml                  # code-server settings
│
└── extension/                       # VS Code extension
    ├── package.json                 # Manifest (commands, views, config)
    ├── src/
    │   ├── extension.ts             # Entry point
    │   ├── compiler/
    │   │   ├── LatexCompiler.ts     # Docker latexmk runner
    │   │   ├── CompilationWatcher.ts # Auto-compile on save
    │   │   ├── LogParser.ts         # thesis.log parser
    │   │   └── DiagnosticsProvider.ts # VS Code Problems panel
    │   ├── pdf/
    │   │   ├── PdfPreviewPanel.ts   # PDF viewer (pdf.js webview)
    │   │   └── PdfWatcher.ts        # Watches thesis.pdf changes
    │   └── chat/
    │       ├── ChatViewProvider.ts  # AI chat sidebar
    │       ├── ClaudeApiClient.ts   # Claude API with streaming
    │       └── ContextBuilder.ts    # Editor context for AI
    └── vendor/
        └── pdfjs/                   # pdf.js (downloaded at setup)
```

---

## Configuration

All settings are configurable via VS Code Settings (`Cmd+,`) under **LaTeX IDE**:

| Setting | Default | Description |
|---|---|---|
| `latex-ide.mainFile` | `thesis.tex` | Main LaTeX file to compile |
| `latex-ide.compileOnSave` | `true` | Auto-compile when `.tex` files are saved |
| `latex-ide.compileDebounceMs` | `1500` | Delay before triggering compilation |
| `latex-ide.useDocker` | `true` | Use Docker for compilation |
| `latex-ide.dockerImage` | `ghcr.io/xu-cheng/texlive-full:latest` | Docker image |
| `latex-ide.claudeModel` | `claude-sonnet-4-20250514` | Claude model for AI chat |

---

## How It Works

```
Browser (localhost:8443)
┌──────────┬──────────────────┬──────────────────┐
│ AI Chat  │  Monaco Editor   │  PDF Preview     │
│ Sidebar  │  (.tex files)    │  (pdf.js canvas) │
│          │                  │                  │
│ Claude   │  Auto-compile    │  Scroll preserve │
│ streaming│  on save         │  Zoom controls   │
└──────────┴────────┬─────────┴──────────────────┘
                    │
        ┌───────────┴───────────┐
   Claude API            Docker: texlive-full
   (HTTPS)               └─ latexmk → thesis.pdf
```

1. **Edit** — You edit `.tex` files in the Monaco editor
2. **Compile** — On save, the file watcher triggers `latexmk` inside a Docker container
3. **Preview** — When `thesis.pdf` is updated, the PDF panel re-renders via pdf.js, preserving your scroll position
4. **Chat** — The AI sidebar sends your editor context to Claude and streams back responses with insertable code blocks

---

## Troubleshooting

### Docker not running
The launch script auto-starts Docker Desktop on macOS. If it fails:
```bash
open -a Docker
# Wait for Docker to start, then try again
```

### Extension not loading
Reinstall the extension:
```bash
cd extension
npm run compile
npx @vscode/vsce package --no-dependencies
code-server --install-extension latex-ide-0.1.0.vsix --force
```

### AI chat says "API key not set"
Make sure `.env` exists in the project root with:
```
ANTHROPIC_API_KEY=sk-ant-api03-...
```
Then restart code-server.

### PDF preview is blank
Run **LaTeX IDE: Compile** (`Cmd+Alt+B`) first to generate `thesis.pdf`, then **LaTeX IDE: Show PDF Preview** (`Cmd+Alt+V`).

---

## License

MIT

---

Built with [code-server](https://github.com/coder/code-server), [pdf.js](https://mozilla.github.io/pdf.js/), and [Claude](https://www.anthropic.com/claude).
