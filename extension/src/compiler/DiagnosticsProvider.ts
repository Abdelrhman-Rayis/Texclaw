import * as vscode from 'vscode';
import * as path from 'path';
import { ParsedDiagnostic } from './LogParser';

export class DiagnosticsProvider {
  constructor(private collection: vscode.DiagnosticCollection) {}

  update(
    errors: ParsedDiagnostic[],
    warnings: ParsedDiagnostic[],
    workspaceRoot: string
  ): void {
    this.collection.clear();
    const diagnosticMap = new Map<string, vscode.Diagnostic[]>();

    for (const item of [...errors, ...warnings]) {
      if (!item.file) continue;

      const filePath = path.isAbsolute(item.file)
        ? item.file
        : path.join(workspaceRoot, item.file);
      const key = filePath;
      const line = Math.max(0, item.line - 1);
      const range = new vscode.Range(line, 0, line, 1000);
      const severity =
        item.severity === 'error'
          ? vscode.DiagnosticSeverity.Error
          : vscode.DiagnosticSeverity.Warning;

      const diag = new vscode.Diagnostic(range, item.message, severity);
      diag.source = 'LaTeX IDE';

      const existing = diagnosticMap.get(key) || [];
      existing.push(diag);
      diagnosticMap.set(key, existing);
    }

    for (const [filePath, diags] of diagnosticMap) {
      this.collection.set(vscode.Uri.file(filePath), diags);
    }
  }
}
