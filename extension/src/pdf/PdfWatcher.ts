import * as vscode from 'vscode';
import * as path from 'path';

export class PdfWatcher implements vscode.Disposable {
  private watcher: vscode.FileSystemWatcher;
  private _onPdfChanged = new vscode.EventEmitter<void>();
  readonly onPdfChanged = this._onPdfChanged.event;

  constructor(
    workspaceRoot: string,
    config: vscode.WorkspaceConfiguration
  ) {
    const mainFile = config.get<string>('mainFile', 'thesis.tex')!;
    const pdfName = mainFile.replace('.tex', '.pdf');
    const pdfPattern = new vscode.RelativePattern(workspaceRoot, pdfName);

    this.watcher = vscode.workspace.createFileSystemWatcher(pdfPattern);
    this.watcher.onDidChange(() => this._onPdfChanged.fire());
    this.watcher.onDidCreate(() => this._onPdfChanged.fire());
  }

  dispose(): void {
    this.watcher.dispose();
    this._onPdfChanged.dispose();
  }
}
