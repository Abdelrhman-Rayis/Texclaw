import * as vscode from 'vscode';
import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import { DiagnosticsProvider } from './DiagnosticsProvider';
import { LogParser, ParsedDiagnostic } from './LogParser';

export interface CompilationResult {
  success: boolean;
  errors: ParsedDiagnostic[];
  warnings: ParsedDiagnostic[];
  duration: number;
}

export class LatexCompiler {
  private process: ChildProcess | null = null;
  private _onCompilationComplete = new vscode.EventEmitter<CompilationResult>();
  readonly onCompilationComplete = this._onCompilationComplete.event;

  private outputChannel: vscode.OutputChannel;
  private statusBarItem: vscode.StatusBarItem;

  constructor(
    private workspaceRoot: string,
    private config: vscode.WorkspaceConfiguration,
    private diagnosticsProvider: DiagnosticsProvider
  ) {
    this.outputChannel = vscode.window.createOutputChannel('LaTeX IDE');
    this.statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Left,
      100
    );
  }

  async compile(): Promise<void> {
    if (this.process) {
      vscode.window.showWarningMessage(
        'LaTeX IDE: Compilation already in progress'
      );
      return;
    }

    const mainFile = this.config.get<string>('mainFile', 'thesis.tex')!;
    const useDocker = this.config.get<boolean>('useDocker', true)!;
    const dockerImage = this.config.get<string>(
      'dockerImage',
      'ghcr.io/xu-cheng/texlive-full:latest'
    )!;

    this.outputChannel.clear();
    this.outputChannel.show(true);
    this.statusBarItem.text = '$(sync~spin) Compiling LaTeX...';
    this.statusBarItem.show();

    const startTime = Date.now();
    let command: string;
    let args: string[];

    if (useDocker) {
      command = 'docker';
      args = [
        'run',
        '--rm',
        '--platform',
        'linux/amd64',
        '-v',
        `${this.workspaceRoot}:/workdir`,
        '-w',
        '/workdir',
        dockerImage,
        'latexmk',
        '-pdf',
        '-interaction=nonstopmode',
        mainFile,
      ];
    } else {
      command = 'latexmk';
      args = ['-pdf', '-interaction=nonstopmode', mainFile];
    }

    return new Promise<void>((resolve) => {
      const dockerPath =
        '/Applications/Docker.app/Contents/Resources/bin:/usr/local/bin';
      const env = {
        ...process.env,
        PATH: `${dockerPath}:${process.env.PATH || ''}`,
      };

      this.process = spawn(command, args, {
        cwd: useDocker ? undefined : this.workspaceRoot,
        env,
      });

      this.process.stdout?.on('data', (data: Buffer) => {
        this.outputChannel.append(data.toString());
      });

      this.process.stderr?.on('data', (data: Buffer) => {
        this.outputChannel.append(data.toString());
      });

      this.process.on('error', (err) => {
        this.process = null;
        this.statusBarItem.text = '$(error) Compilation failed';
        setTimeout(() => this.statusBarItem.hide(), 5000);
        vscode.window.showErrorMessage(
          `LaTeX IDE: Failed to start compilation: ${err.message}`
        );
        resolve();
      });

      this.process.on('close', (code) => {
        const duration = Date.now() - startTime;
        this.process = null;

        // Parse log file for errors/warnings
        const logPath = path.join(
          this.workspaceRoot,
          mainFile.replace('.tex', '.log')
        );
        const { errors, warnings } = LogParser.parseLogFile(logPath);
        this.diagnosticsProvider.update(errors, warnings, this.workspaceRoot);

        const result: CompilationResult = {
          success: code === 0,
          errors,
          warnings,
          duration,
        };

        if (code === 0) {
          const secs = (duration / 1000).toFixed(1);
          this.statusBarItem.text = `$(check) Compiled (${secs}s)`;
          this.outputChannel.appendLine(`\n=== Compilation succeeded in ${secs}s ===`);
        } else {
          this.statusBarItem.text = '$(error) Compilation failed';
          this.outputChannel.appendLine(
            `\n=== Compilation failed with ${errors.length} error(s) ===`
          );
        }

        setTimeout(() => this.statusBarItem.hide(), 8000);
        this._onCompilationComplete.fire(result);
        resolve();
      });
    });
  }

  stop(): void {
    if (this.process) {
      this.process.kill('SIGTERM');
      this.process = null;
      this.statusBarItem.text = '$(circle-slash) Cancelled';
      this.outputChannel.appendLine('\n=== Compilation cancelled ===');
      setTimeout(() => this.statusBarItem.hide(), 3000);
    }
  }

  async clean(): Promise<void> {
    const useDocker = this.config.get<boolean>('useDocker', true)!;
    const dockerImage = this.config.get<string>(
      'dockerImage',
      'ghcr.io/xu-cheng/texlive-full:latest'
    )!;

    const cmd = useDocker ? 'docker' : 'latexmk';
    const args = useDocker
      ? [
          'run', '--rm', '--platform', 'linux/amd64',
          '-v', `${this.workspaceRoot}:/workdir`,
          '-w', '/workdir', dockerImage, 'latexmk', '-C',
        ]
      : ['-C'];

    const dockerPath =
      '/Applications/Docker.app/Contents/Resources/bin:/usr/local/bin';
    spawn(cmd, args, {
      cwd: this.workspaceRoot,
      env: { ...process.env, PATH: `${dockerPath}:${process.env.PATH || ''}` },
    });

    vscode.window.showInformationMessage('LaTeX IDE: Cleaning auxiliary files...');
  }

  dispose(): void {
    this.stop();
    this.outputChannel.dispose();
    this.statusBarItem.dispose();
  }
}
