import * as vscode from 'vscode';
import { getNonce } from '../util/nonce';
import { ClaudeApiClient } from './ClaudeApiClient';
import { ContextBuilder } from './ContextBuilder';

export class ChatViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'latex-ide.chatView';
  private view?: vscode.WebviewView;
  private claudeClient: ClaudeApiClient;
  private contextBuilder: ContextBuilder;

  constructor(
    private readonly extensionUri: vscode.Uri,
    workspaceRoot: string,
    config: vscode.WorkspaceConfiguration
  ) {
    const model = config.get<string>('claudeModel', 'claude-sonnet-4-20250514')!;
    this.claudeClient = new ClaudeApiClient(model);
    this.contextBuilder = new ContextBuilder(workspaceRoot);
  }

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this.view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    webviewView.webview.html = this.getHtmlForWebview(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (message) => {
      switch (message.type) {
        case 'sendMessage':
          await this.handleChatMessage(message.text, message.includeContext);
          break;
        case 'cancelStream':
          this.claudeClient.cancelCurrentStream();
          break;
        case 'clearHistory':
          this.claudeClient.clearHistory();
          break;
        case 'insertAtCursor':
          this.insertTextAtCursor(message.text);
          break;
      }
    });
  }

  private async handleChatMessage(
    text: string,
    includeContext: boolean
  ): Promise<void> {
    if (!this.view) return;

    let fullMessage = text;
    if (includeContext) {
      const context = this.contextBuilder.getEditorContext();
      if (context) {
        fullMessage += context;
      }
    }

    const systemPrompt = this.contextBuilder.getSystemPrompt();

    try {
      await this.claudeClient.streamMessage(
        fullMessage,
        systemPrompt,
        (token: string) => {
          this.view?.webview.postMessage({
            type: 'streamToken',
            token,
          });
        }
      );

      this.view.webview.postMessage({ type: 'streamEnd' });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.view.webview.postMessage({
        type: 'error',
        message: errorMsg,
      });
    }
  }

  private insertTextAtCursor(text: string): void {
    const editor = vscode.window.activeTextEditor;
    if (editor) {
      editor.edit((editBuilder) => {
        if (editor.selection.isEmpty) {
          editBuilder.insert(editor.selection.active, text);
        } else {
          editBuilder.replace(editor.selection, text);
        }
      });
    }
  }

  private getHtmlForWebview(webview: vscode.Webview): string {
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline';">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: var(--vscode-font-family, sans-serif);
      font-size: var(--vscode-font-size, 13px);
      color: var(--vscode-foreground);
      background: var(--vscode-sideBar-background);
      display: flex; flex-direction: column; height: 100vh;
    }
    #header {
      padding: 8px 12px;
      border-bottom: 1px solid var(--vscode-panel-border);
      display: flex; align-items: center; justify-content: space-between;
    }
    #header h3 { font-size: 13px; font-weight: 600; }
    #header button {
      background: none; border: none; color: var(--vscode-foreground);
      cursor: pointer; font-size: 12px; opacity: 0.7;
    }
    #header button:hover { opacity: 1; }
    #messages {
      flex: 1; overflow-y: auto; padding: 8px 12px;
    }
    .message {
      margin-bottom: 12px; padding: 8px 10px;
      border-radius: 6px; font-size: 13px; line-height: 1.5;
      word-wrap: break-word;
    }
    .message.user {
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, #444);
    }
    .message.assistant {
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border, #333);
    }
    .message.error {
      background: var(--vscode-inputValidation-errorBackground, #5a1d1d);
      border: 1px solid var(--vscode-inputValidation-errorBorder, #be1100);
      color: #f88;
    }
    .message pre {
      background: var(--vscode-textCodeBlock-background, #1e1e1e);
      padding: 8px; border-radius: 4px; margin: 6px 0;
      overflow-x: auto; font-size: 12px; position: relative;
      font-family: var(--vscode-editor-font-family, monospace);
    }
    .message code {
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 12px;
    }
    .message p { margin: 4px 0; }
    .message ul, .message ol { margin: 4px 0 4px 20px; }
    .message strong { font-weight: 600; }
    .insert-btn {
      position: absolute; top: 4px; right: 4px;
      background: var(--vscode-button-background); color: var(--vscode-button-foreground);
      border: none; padding: 2px 8px; border-radius: 3px;
      font-size: 11px; cursor: pointer; opacity: 0;
      transition: opacity 0.2s;
    }
    pre:hover .insert-btn { opacity: 1; }
    .insert-btn:hover {
      background: var(--vscode-button-hoverBackground);
    }
    #inputArea {
      padding: 8px 12px;
      border-top: 1px solid var(--vscode-panel-border);
    }
    #contextRow {
      display: flex; align-items: center; gap: 6px;
      margin-bottom: 6px; font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }
    #contextRow input[type="checkbox"] { margin: 0; }
    #inputRow { display: flex; gap: 6px; }
    #chatInput {
      flex: 1; padding: 6px 8px;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border, #444);
      border-radius: 4px; font-size: 13px; resize: none;
      font-family: var(--vscode-font-family, sans-serif);
      min-height: 36px; max-height: 120px;
    }
    #chatInput:focus { outline: 1px solid var(--vscode-focusBorder); }
    #sendBtn, #cancelBtn {
      padding: 6px 12px; border: none; border-radius: 4px;
      cursor: pointer; font-size: 13px;
    }
    #sendBtn {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    #sendBtn:hover { background: var(--vscode-button-hoverBackground); }
    #sendBtn:disabled { opacity: 0.5; cursor: default; }
    #cancelBtn {
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
      display: none;
    }
    .typing-indicator { color: var(--vscode-descriptionForeground); font-style: italic; }
  </style>
</head>
<body>
  <div id="header">
    <h3>AI Chat</h3>
    <button id="clearBtn" title="Clear conversation">Clear</button>
  </div>
  <div id="messages">
    <div class="message assistant">
      <p>Hi! I'm your LaTeX writing assistant. Ask me to help write, edit, or fix your thesis content.</p>
      <p style="margin-top:6px;font-size:11px;opacity:0.7;">Tip: Select text in the editor before asking, and I'll see it as context.</p>
    </div>
  </div>
  <div id="inputArea">
    <div id="contextRow">
      <input type="checkbox" id="includeContext" checked>
      <label for="includeContext">Include editor context</label>
    </div>
    <div id="inputRow">
      <textarea id="chatInput" placeholder="Ask about your thesis..." rows="1"></textarea>
      <button id="sendBtn">Send</button>
      <button id="cancelBtn">Stop</button>
    </div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const messagesEl = document.getElementById('messages');
    const chatInput = document.getElementById('chatInput');
    const sendBtn = document.getElementById('sendBtn');
    const cancelBtn = document.getElementById('cancelBtn');
    const clearBtn = document.getElementById('clearBtn');
    const includeContextCb = document.getElementById('includeContext');

    let isStreaming = false;
    let currentResponseEl = null;
    let currentResponseText = '';

    // Simple markdown-to-HTML converter
    function renderMarkdown(text) {
      let html = text
        // Code blocks
        .replace(/\`\`\`(\\w*)?\\n([\\s\\S]*?)\`\`\`/g, (_, lang, code) => {
          const escaped = code.replace(/</g, '&lt;').replace(/>/g, '&gt;');
          return '<pre><code>' + escaped + '</code><button class="insert-btn" onclick="insertCode(this)">Insert</button></pre>';
        })
        // Inline code
        .replace(/\`([^\`]+)\`/g, '<code>$1</code>')
        // Bold
        .replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>')
        // Italic
        .replace(/\\*(.+?)\\*/g, '<em>$1</em>')
        // Line breaks
        .replace(/\\n\\n/g, '</p><p>')
        .replace(/\\n/g, '<br>');

      return '<p>' + html + '</p>';
    }

    function addMessage(role, content) {
      const div = document.createElement('div');
      div.className = 'message ' + role;
      if (role === 'assistant' || role === 'error') {
        div.innerHTML = renderMarkdown(content);
      } else {
        div.textContent = content;
      }
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      return div;
    }

    function sendMessage() {
      const text = chatInput.value.trim();
      if (!text || isStreaming) return;

      addMessage('user', text);
      chatInput.value = '';
      chatInput.style.height = 'auto';

      isStreaming = true;
      sendBtn.disabled = true;
      cancelBtn.style.display = 'inline-block';

      currentResponseText = '';
      currentResponseEl = addMessage('assistant', '');
      currentResponseEl.innerHTML = '<span class="typing-indicator">Thinking...</span>';

      vscode.postMessage({
        type: 'sendMessage',
        text: text,
        includeContext: includeContextCb.checked,
      });
    }

    // Handle messages from extension
    window.addEventListener('message', event => {
      const msg = event.data;
      switch (msg.type) {
        case 'streamToken':
          if (currentResponseEl) {
            currentResponseText += msg.token;
            currentResponseEl.innerHTML = renderMarkdown(currentResponseText);
            messagesEl.scrollTop = messagesEl.scrollHeight;
          }
          break;

        case 'streamEnd':
          isStreaming = false;
          sendBtn.disabled = false;
          cancelBtn.style.display = 'none';
          currentResponseEl = null;
          break;

        case 'error':
          isStreaming = false;
          sendBtn.disabled = false;
          cancelBtn.style.display = 'none';
          if (currentResponseEl) {
            currentResponseEl.remove();
          }
          addMessage('error', 'Error: ' + msg.message);
          currentResponseEl = null;
          break;
      }
    });

    // Insert code at cursor
    window.insertCode = function(btn) {
      const code = btn.previousElementSibling.textContent;
      vscode.postMessage({ type: 'insertAtCursor', text: code });
    };

    // Event listeners
    sendBtn.addEventListener('click', sendMessage);

    cancelBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'cancelStream' });
      isStreaming = false;
      sendBtn.disabled = false;
      cancelBtn.style.display = 'none';
    });

    clearBtn.addEventListener('click', () => {
      messagesEl.innerHTML = '';
      addMessage('assistant', 'Conversation cleared. How can I help?');
      vscode.postMessage({ type: 'clearHistory' });
    });

    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    // Auto-resize textarea
    chatInput.addEventListener('input', () => {
      chatInput.style.height = 'auto';
      chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + 'px';
    });
  </script>
</body>
</html>`;
  }
}
