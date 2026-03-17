import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { getNonce } from '../util/nonce';

export class PdfPreviewPanel {
  public static currentPanel: PdfPreviewPanel | undefined;
  private static readonly viewType = 'latex-ide.pdfPreview';

  private readonly panel: vscode.WebviewPanel;
  private readonly extensionUri: vscode.Uri;
  private readonly workspaceRoot: string;
  private readonly mainFile: string;
  private disposables: vscode.Disposable[] = [];

  static createOrShow(
    extensionUri: vscode.Uri,
    workspaceRoot: string,
    config: vscode.WorkspaceConfiguration
  ): void {
    const column = vscode.ViewColumn.Beside;

    if (PdfPreviewPanel.currentPanel) {
      PdfPreviewPanel.currentPanel.panel.reveal(column);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      PdfPreviewPanel.viewType,
      'PDF Preview',
      column,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.joinPath(extensionUri, 'vendor', 'pdfjs'),
          vscode.Uri.joinPath(extensionUri, 'webview', 'pdf'),
        ],
      }
    );

    PdfPreviewPanel.currentPanel = new PdfPreviewPanel(
      panel,
      extensionUri,
      workspaceRoot,
      config
    );
  }

  private constructor(
    panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    workspaceRoot: string,
    config: vscode.WorkspaceConfiguration
  ) {
    this.panel = panel;
    this.extensionUri = extensionUri;
    this.workspaceRoot = workspaceRoot;
    this.mainFile = config.get<string>('mainFile', 'thesis.tex')!;

    this.panel.webview.html = this.getHtmlForWebview();

    this.panel.webview.onDidReceiveMessage(
      (message) => this.handleMessage(message),
      null,
      this.disposables
    );

    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);

    // Load PDF after a brief delay to let webview initialize
    setTimeout(() => this.refreshPdf(), 500);
  }

  public refreshPdf(): void {
    const pdfPath = path.join(
      this.workspaceRoot,
      this.mainFile.replace('.tex', '.pdf')
    );

    try {
      const pdfData = fs.readFileSync(pdfPath);
      const base64 = pdfData.toString('base64');
      this.panel.webview.postMessage({
        type: 'loadPdf',
        data: base64,
      });
    } catch {
      this.panel.webview.postMessage({
        type: 'error',
        message: 'PDF not found. Compile first with Cmd+Alt+B.',
      });
    }
  }

  private handleMessage(message: { type: string }): void {
    switch (message.type) {
      case 'ready':
        this.refreshPdf();
        break;
    }
  }

  private getHtmlForWebview(): string {
    const webview = this.panel.webview;
    const nonce = getNonce();

    const pdfjsUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'vendor', 'pdfjs', 'pdf.min.mjs')
    );
    const workerUri = webview.asWebviewUri(
      vscode.Uri.joinPath(
        this.extensionUri,
        'vendor',
        'pdfjs',
        'pdf.worker.min.mjs'
      )
    );

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' blob:; style-src 'unsafe-inline'; worker-src blob:;">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #1e1e1e; overflow: hidden; font-family: sans-serif; }
    #toolbar {
      position: fixed; top: 0; left: 0; right: 0; height: 40px;
      background: #2d2d2d; display: flex; align-items: center;
      padding: 0 12px; gap: 8px; z-index: 100; border-bottom: 1px solid #444;
    }
    #toolbar button {
      background: #3c3c3c; color: #ccc; border: 1px solid #555;
      padding: 4px 10px; border-radius: 3px; cursor: pointer; font-size: 13px;
    }
    #toolbar button:hover { background: #505050; }
    #toolbar span { color: #aaa; font-size: 13px; }
    #container {
      position: absolute; top: 40px; bottom: 0; left: 0; right: 0;
      overflow-y: auto; background: #525659;
    }
    .page-canvas {
      display: block; margin: 8px auto; box-shadow: 0 2px 8px rgba(0,0,0,0.5);
    }
    #status {
      color: #888; text-align: center; padding: 40px; font-size: 16px;
    }
  </style>
</head>
<body>
  <div id="toolbar">
    <button id="zoomOut" title="Zoom out">-</button>
    <span id="zoomLevel">100%</span>
    <button id="zoomIn" title="Zoom in">+</button>
    <button id="fitWidth" title="Fit width">Fit</button>
    <span style="margin-left: auto;" id="pageInfo"></span>
  </div>
  <div id="container">
    <div id="status">Loading PDF...</div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const container = document.getElementById('container');
    const statusEl = document.getElementById('status');
    const pageInfoEl = document.getElementById('pageInfo');
    const zoomLevelEl = document.getElementById('zoomLevel');

    let pdfDoc = null;
    let scale = 1.3;
    let savedScrollTop = 0;
    let pdfjsLib = null;

    // Import pdf.js as ES module via blob
    async function initPdfJs() {
      const resp = await fetch('${pdfjsUri}');
      const text = await resp.text();
      const blob = new Blob([text], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      pdfjsLib = await import(url);
      pdfjsLib.GlobalWorkerOptions.workerSrc = '${workerUri}';
      vscode.postMessage({ type: 'ready' });
    }

    async function renderPdf(base64Data) {
      if (!pdfjsLib) return;

      savedScrollTop = container.scrollTop;
      const raw = atob(base64Data);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);

      try {
        pdfDoc = await pdfjsLib.getDocument({ data: bytes }).promise;
        container.innerHTML = '';
        pageInfoEl.textContent = pdfDoc.numPages + ' pages';

        for (let i = 1; i <= pdfDoc.numPages; i++) {
          const page = await pdfDoc.getPage(i);
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.className = 'page-canvas';
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          container.appendChild(canvas);

          const ctx = canvas.getContext('2d');
          await page.render({ canvasContext: ctx, viewport }).promise;
        }

        // Restore scroll position
        container.scrollTop = savedScrollTop;
      } catch (err) {
        container.innerHTML = '<div id="status">Error rendering PDF: ' + err.message + '</div>';
      }
    }

    // Zoom controls
    document.getElementById('zoomIn').addEventListener('click', () => {
      scale = Math.min(scale + 0.2, 4.0);
      zoomLevelEl.textContent = Math.round(scale * 100 / 1.3) + '%';
      if (pdfDoc) rerender();
    });
    document.getElementById('zoomOut').addEventListener('click', () => {
      scale = Math.max(scale - 0.2, 0.5);
      zoomLevelEl.textContent = Math.round(scale * 100 / 1.3) + '%';
      if (pdfDoc) rerender();
    });
    document.getElementById('fitWidth').addEventListener('click', () => {
      if (!pdfDoc) return;
      pdfDoc.getPage(1).then(page => {
        const vp = page.getViewport({ scale: 1.0 });
        scale = (container.clientWidth - 20) / vp.width;
        zoomLevelEl.textContent = Math.round(scale * 100 / 1.3) + '%';
        rerender();
      });
    });

    async function rerender() {
      if (!pdfDoc) return;
      savedScrollTop = container.scrollTop;
      container.innerHTML = '';
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.className = 'page-canvas';
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        container.appendChild(canvas);
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport }).promise;
      }
      container.scrollTop = savedScrollTop;
    }

    // Handle messages from extension
    window.addEventListener('message', event => {
      const msg = event.data;
      switch (msg.type) {
        case 'loadPdf':
          renderPdf(msg.data);
          break;
        case 'error':
          container.innerHTML = '<div id="status">' + msg.message + '</div>';
          break;
      }
    });

    initPdfJs();
  </script>
</body>
</html>`;
  }

  private dispose(): void {
    PdfPreviewPanel.currentPanel = undefined;
    this.panel.dispose();
    while (this.disposables.length) {
      const d = this.disposables.pop();
      if (d) d.dispose();
    }
  }
}
