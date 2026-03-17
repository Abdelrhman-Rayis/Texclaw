import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export class ContextBuilder {
  constructor(private workspaceRoot: string) {}

  getEditorContext(): string {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return '';

    const doc = editor.document;
    const relPath = path.relative(this.workspaceRoot, doc.uri.fsPath);
    const selection = editor.selection;

    if (!selection.isEmpty) {
      const selectedText = doc.getText(selection);
      return `\n\n[Current file: ${relPath}, selected lines ${selection.start.line + 1}-${selection.end.line + 1}]\n\`\`\`latex\n${selectedText}\n\`\`\``;
    }

    // No selection: send ~40 lines around cursor
    const cursorLine = selection.active.line;
    const startLine = Math.max(0, cursorLine - 20);
    const endLine = Math.min(doc.lineCount - 1, cursorLine + 20);
    const range = new vscode.Range(startLine, 0, endLine, doc.lineAt(endLine).text.length);
    const text = doc.getText(range);

    return `\n\n[Current file: ${relPath}, cursor at line ${cursorLine + 1}]\n\`\`\`latex\n${text}\n\`\`\``;
  }

  getSystemPrompt(): string {
    return `You are a LaTeX writing assistant for a PhD thesis. The thesis is titled "A Semantic Microservice Strategy for Enhancing the Geographical Information Systems (GIS) User Experience" by Abdelrhman Rayis at Keele University.

Key LaTeX conventions in this project:
- Uses biblatex with biber backend. Citations use \\parencite{key} or \\textcite{key}
- Section short titles: \\section[short]{long} for running headers
- Custom class: PhDThesisPSnPDF
- Packages: subcaption, siunitx, enumitem, nomencl, hyperref
- Chapters are in separate files (Chapter1/chapter1.tex, etc.)

When asked to write or edit LaTeX:
- Return ONLY the LaTeX code, wrapped in a latex code block
- Be concise and academic in tone
- Preserve existing formatting conventions
- When fixing errors, explain what was wrong briefly`;
  }
}
