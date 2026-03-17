import * as vscode from 'vscode';
import { LatexCompiler } from './LatexCompiler';

export class CompilationWatcher implements vscode.Disposable {
  private watcher: vscode.FileSystemWatcher;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private compiler: LatexCompiler,
    private config: vscode.WorkspaceConfiguration
  ) {
    this.watcher = vscode.workspace.createFileSystemWatcher(
      '**/*.{tex,bib,cls,sty}'
    );

    this.watcher.onDidChange((uri) => this.onFileChanged(uri));
    this.watcher.onDidCreate((uri) => this.onFileChanged(uri));
  }

  private onFileChanged(_uri: vscode.Uri): void {
    if (!this.config.get<boolean>('compileOnSave', true)) {
      return;
    }

    const debounceMs = this.config.get<number>('compileDebounceMs', 1500)!;

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      this.compiler.compile();
      this.debounceTimer = null;
    }, debounceMs);
  }

  dispose(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.watcher.dispose();
  }
}
