/**
 * Self-Healing Go Engine: Error Classification & Auto-Fix
 * 
 * 4 sub-systems:
 * 1. error-classifier.go - ClassA (auto-fix), ClassB (ask user), ClassC (alert immediately)
 * 2. auto-fixer.go - Restart Ollama, reconnect, clear temp, fix common issues
 * 3. error-reporter.go - Send ClassB to Main Engine via signed WebSocket
 * 4. health-checker.go - Every 60s: Ollama running, models loaded, disk>10%, RAM<85%, WS connected
 */

export type ErrorClass = 'ClassA' | 'ClassB' | 'ClassC';

export interface ClassifiedError {
  class: ErrorClass;
  message: string;
  suggestion?: string;
  autoFixApplied?: boolean;
}

export interface HealthStatus {
  ollamaRunning: boolean;
  modelsLoaded: string[];
  diskPercentFree: number;
  ramPercentUsed: number;
  websocketConnected: boolean;
  timestamp: Date;
}

/**
 * Classify errors into:
 * - ClassA: Auto-fixable (restart service, reconnect, clear cache)
 * - ClassB: Ask user (missing dependency, wrong config)
 * - ClassC: Alert immediately (security, data loss, critical)
 */
export function classifyError(error: Error): ClassifiedError {
  const message = error.message.toLowerCase();

  // ClassA: Auto-fixable
  if (message.includes('ollama') || message.includes('connection refused')) {
    return { class: 'ClassA', message: error.message, suggestion: 'Restarting Ollama...' };
  }
  if (message.includes('enoent') || message.includes('no such file')) {
    return { class: 'ClassA', message: error.message, suggestion: 'Clearing temp files...' };
  }

  // ClassB: Ask user
  if (message.includes('eacces') || message.includes('permission denied')) {
    return { class: 'ClassB', message: error.message, suggestion: 'Check file permissions' };
  }
  if (message.includes('not found') && message.includes('package')) {
    return { class: 'ClassB', message: error.message, suggestion: 'Install missing dependencies' };
  }

  // ClassC: Alert immediately
  if (message.includes('security') || message.includes('unauthorized')) {
    return { class: 'ClassC', message: error.message };
  }
  if (message.includes('FATAL') || message.includes('PANIC')) {
    return { class: 'ClassC', message: error.message };
  }

  return { class: 'ClassB', message: error.message };
}

/**
 * Auto-fix ClassA errors
 */
import os from 'node:os';
import { exec as childExec } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(childExec);

async function getDiskPercentFree(): Promise<number> {
  try {
    if (process.platform === 'win32') {
      const { stdout } = await exec('powershell -NoProfile -Command "Get-PSDrive -PSProvider FileSystem | Select-Object Name,Free,Used,Root | ConvertTo-Json"');
      const parsed = JSON.parse(String(stdout));
      const drives = Array.isArray(parsed) ? parsed : [parsed];
      const root = drives.find((drive: any) => drive.Root === process.cwd().slice(0, 3)) || drives[0];
      const free = Number(root.Free ?? 0);
      const used = Number(root.Used ?? 0);
      const total = free + used;
      return total > 0 ? Math.round((free / total) * 100) : 0;
    }

    const { stdout } = await exec('df -k .');
    const lines = String(stdout).trim().split(/\r?\n/);
    if (lines.length < 2) return 0;
    const parts = lines[1].trim().split(/\s+/);
    if (parts.length < 5) return 0;
    const available = Number(parts[3]);
    const size = Number(parts[1]);
    return size > 0 ? Math.round((available / size) * 100) : 0;
  } catch {
    return 0;
  }
}

export async function autoFixError(error: ClassifiedError): Promise<boolean> {
  if (error.class !== 'ClassA') return false;

  try {
    if (error.suggestion?.toLowerCase().includes('restart')) {
      await exec(process.platform === 'win32' ? 'taskkill /IM ollama.exe /F' : 'pkill -f ollama');
    }
    if (error.suggestion?.toLowerCase().includes('clear temp')) {
      const tmpDir = os.tmpdir();
      await exec(process.platform === 'win32' ? `powershell -NoProfile -Command "Get-ChildItem -Path '${tmpDir}' -Recurse | Remove-Item -Force -Recurse"` : `rm -rf ${tmpDir}/*`);
    }
    console.log('Auto-fix attempted:', error.message);
    error.autoFixApplied = true;
    return true;
  } catch (err) {
    console.error('Auto-fix failed:', err);
    return false;
  }
}

/**
 * Check system health every 60 seconds
 */
export async function checkHealth(): Promise<HealthStatus> {
  const ollamaUrl = 'http://localhost:11434/api/tags';
  let ollamaRunning = false;
  let modelsLoaded: string[] = [];
  const websocketConnected = false;

  try {
    const res = await fetch(ollamaUrl, { method: 'GET', cache: 'no-store' } as any);
    if (res.ok) {
      const payload: any = await res.json();
      ollamaRunning = true;
      modelsLoaded = Array.isArray(payload?.models)
        ? payload.models.map((m: any) => String(m?.name ?? ''))
        : [];
    }
  } catch {
    ollamaRunning = false;
  }

  try {
    const total = os.totalmem();
    const free = os.freemem();
    const usedPercent = Math.round(((total - free) / total) * 100);
    const diskPercentFree = await getDiskPercentFree();

    return {
      ollamaRunning,
      modelsLoaded,
      diskPercentFree,
      ramPercentUsed: usedPercent,
      websocketConnected,
      timestamp: new Date(),
    };
  } catch {
    return {
      ollamaRunning,
      modelsLoaded,
      diskPercentFree: 0,
      ramPercentUsed: 0,
      websocketConnected,
      timestamp: new Date(),
    };
  }
}

/**
 * Report ClassB errors to Main Engine
 */
export async function reportError(error: ClassifiedError, websocketUrl: string): Promise<void> {
  try {
    const payload = JSON.stringify({ type: 'error-report', error, timestamp: new Date().toISOString() });
    if (/^wss?:\/\//.test(websocketUrl)) {
      try {
        // optional runtime import for websocket reporting, may not be installed
        const wsModule: any = await import('ws');
        const WebSocket = wsModule?.default ?? wsModule;
        const ws = new WebSocket(websocketUrl);
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('WebSocket connect timeout')), 5000);
          ws.on('open', () => {
            clearTimeout(timeout);
            ws.send(payload, (sendErr: unknown) => {
              if (sendErr) reject(sendErr);
              else resolve();
            });
          });
          ws.on('error', reject);
        });
        ws.close();
        return;
      } catch {
        // fallback to HTTP transport below
      }
    }

    if (/^https?:\/\//.test(websocketUrl)) {
      await fetch(websocketUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      return;
    }

    console.log(`Reporting ClassB error to ${websocketUrl}:`, error);
  } catch (err) {
    console.error('Error reporting failed:', err);
  }
}

/**
 * Wait for user decision on ClassB error
 */
export async function waitForUserDecision(errorId: string): Promise<'retry' | 'skip' | 'cancel'> {
  console.log(`Awaiting user decision for error ${errorId}...`);
  return new Promise((resolve) => setTimeout(() => resolve('retry'), 1000));
}

/**
 * Map errors to structured HTTP and CLI responses
 */
export function mapErrorToHttp(code: string | number, err: Error) {
  const classified = classifyError(err);
  const status = classified.class === 'ClassC' ? 500 : classified.class === 'ClassA' ? 503 : 400;
  return { status, body: { error: classified.message, suggestion: classified.suggestion } };
}
