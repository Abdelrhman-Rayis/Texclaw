import * as vscode from 'vscode';
import { LatexCompiler } from './compiler/LatexCompiler';
import { CompilationWatcher } from './compiler/CompilationWatcher';
import { DiagnosticsProvider } from './compiler/DiagnosticsProvider';
import { PdfPreviewPanel } from './pdf/PdfPreviewPanel';
import { PdfWatcher } from './pdf/PdfWatcher';
import { ChatViewProvider } from './chat/ChatViewProvider';

export function activate(context: vscode.ExtensionContext) {
  const config = vscode.workspace.getConfiguration('latex-ide');
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

  if (!workspaceRoot) {
    return;
  }

  console.log('LaTeX IDE: Activating...');

  // === Subsystem 1: LaTeX Compilation ===
  const diagnostics = vscode.languages.createDiagnosticCollection('latex-ide');
  const diagnosticsProvider = new DiagnosticsProvider(diagnostics);
  const compiler = new LatexCompiler(workspaceRoot, config, diagnosticsProvider);
  const watcher = new CompilationWatcher(compiler, config);

  // === Subsystem 2: PDF Preview ===
  const pdfWatcher = new PdfWatcher(workspaceRoot, config);

  // === Subsystem 3: AI Chat Sidebar ===
  const chatProvider = new ChatViewProvider(
    context.extensionUri,
    workspaceRoot,
    config
  );

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      ChatViewProvider.viewType,
      chatProvider
    )
  );

  // === Wire up: compilation complete → refresh PDF ===
  compiler.onCompilationComplete((result) => {
    if (result.success && PdfPreviewPanel.currentPanel) {
      // Small delay to let the file system flush
      setTimeout(() => {
        PdfPreviewPanel.currentPanel?.refreshPdf();
      }, 300);
    }
  });

  // === Also watch PDF file directly (catches external compilations) ===
  pdfWatcher.onPdfChanged(() => {
    if (PdfPreviewPanel.currentPanel) {
      setTimeout(() => {
        PdfPreviewPanel.currentPanel?.refreshPdf();
      }, 500);
    }
  });

  // === Register commands ===
  context.subscriptions.push(
    vscode.commands.registerCommand('latex-ide.compile', () => {
      compiler.compile();
    }),

    vscode.commands.registerCommand('latex-ide.showPdf', () => {
      PdfPreviewPanel.createOrShow(context.extensionUri, workspaceRoot, config);
    }),

    vscode.commands.registerCommand('latex-ide.compileAndPreview', async () => {
      PdfPreviewPanel.createOrShow(context.extensionUri, workspaceRoot, config);
      await compiler.compile();
    }),

    vscode.commands.registerCommand('latex-ide.stopCompilation', () => {
      compiler.stop();
    }),

    vscode.commands.registerCommand('latex-ide.cleanAuxFiles', () => {
      compiler.clean();
    }),

    diagnostics,
    watcher,
    pdfWatcher
  );

  console.log('LaTeX IDE: Activated successfully');
}

export function deactivate() {}
