import * as fs from 'fs';

export interface ParsedDiagnostic {
  file: string;
  line: number;
  message: string;
  severity: 'error' | 'warning';
}

export class LogParser {
  private static ERROR_PATTERN = /^! (.+)$/;
  private static LINE_PATTERN = /^l\.(\d+)\s/;
  private static WARNING_PATTERN = /LaTeX Warning: (.+?)(?:\s+on input line (\d+))?\.$/;
  private static OVERFULL_PATTERN = /^(Over|Under)full \\[hv]box .+? at lines? (\d+)/;
  private static FILE_OPEN_PATTERN = /\(([^()\s]+\.tex)/;

  static parseLogFile(logPath: string): {
    errors: ParsedDiagnostic[];
    warnings: ParsedDiagnostic[];
  } {
    const errors: ParsedDiagnostic[] = [];
    const warnings: ParsedDiagnostic[] = [];

    try {
      const content = fs.readFileSync(logPath, 'utf-8');
      const lines = content.split('\n');
      let currentFile = '';

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Track current file
        const fileMatch = line.match(LogParser.FILE_OPEN_PATTERN);
        if (fileMatch) {
          currentFile = fileMatch[1];
        }

        // Match errors: "! <message>" followed by "l.<number>"
        const errorMatch = line.match(LogParser.ERROR_PATTERN);
        if (errorMatch) {
          let lineNum = 0;
          for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
            const lm = lines[j].match(LogParser.LINE_PATTERN);
            if (lm) {
              lineNum = parseInt(lm[1]);
              break;
            }
          }
          errors.push({
            file: currentFile,
            line: lineNum,
            message: errorMatch[1],
            severity: 'error',
          });
        }

        // Match warnings
        const warnMatch = line.match(LogParser.WARNING_PATTERN);
        if (warnMatch) {
          warnings.push({
            file: currentFile,
            line: warnMatch[2] ? parseInt(warnMatch[2]) : 0,
            message: warnMatch[1],
            severity: 'warning',
          });
        }

        // Match overfull/underfull boxes
        const boxMatch = line.match(LogParser.OVERFULL_PATTERN);
        if (boxMatch) {
          warnings.push({
            file: currentFile,
            line: parseInt(boxMatch[2]),
            message: line.trim(),
            severity: 'warning',
          });
        }
      }
    } catch {
      // Log file may not exist yet
    }

    return { errors, warnings };
  }
}
