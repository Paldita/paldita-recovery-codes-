// filepath: src/tools/adapters/ghidra.ts
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import type { ToolAdapter, AdapterInput, AdapterOutput } from './index.js';

const DEFAULT_TIMEOUT = 120000; // 2 minutes (decompilation can take time)
const GHIDRA_HEADLESS_BIN = process.env.GHIDRA_HEADLESS_BIN || 'support/analyzeHeadless';
const GHIDRA_PROJECTS_DIR = process.env.GHIDRA_PROJECTS_DIR || './ghidra_projects';

export class GhidraAdapter implements ToolAdapter {
  name = 'ghidra';

  async execute(input: AdapterInput): Promise<AdapterOutput> {
    const startTime = Date.now();

    try {
      const projectName = input.options?.project as string || 'agent_default';
      const analysisTarget = input.options?.target as string;
      
      if (!analysisTarget) {
        return { success: false, error: 'Missing target path', metadata: { duration: 0, tool: this.name } };
      }

      const sanitizedTarget = this.sanitizePath(analysisTarget);
      if (!sanitizedTarget) {
        return { success: false, error: 'Unsafe path characters', metadata: { duration: 0, tool: this.name } };
      }

      // Point directly to the script we created in Step 1
      const scriptPath = path.resolve('src/tools/scripts/DecompileJson.py');
      if (!fs.existsSync(scriptPath)) {
        return { success: false, error: `Script missing at: ${scriptPath}`, metadata: { duration: 0, tool: this.name } };
      }

      const ghidraArgs = [
        path.resolve(GHIDRA_PROJECTS_DIR),
        projectName,
        '-import', path.resolve(sanitizedTarget),
        '-overwrite',
        '-postScript', scriptPath // Instructs Ghidra to run our extraction code
      ];

      const result = await this.runProcess(
        GHIDRA_HEADLESS_BIN,
        ghidraArgs,
        input.options?.timeout as number || DEFAULT_TIMEOUT
      );

      if (result.exitCode !== 0) {
        return {
          success: false,
          error: `Ghidra exited with code ${result.exitCode}. Error: ${result.output.stderr}`,
          metadata: { duration: Date.now() - startTime, tool: this.name }
        };
      }

      // Extract and clean the JSON data block out of Ghidra's system logs
      const extractedData = this.parseGhidraOutput(result.output.stdout);

      return {
        success: true,
        data: extractedData,
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Ghidra execution failed',
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    }
  }

  private parseGhidraOutput(stdout: string): unknown {
    try {
      // Find our markers inside the terminal stream
      const startMarker = "---GHIDRA_JSON_START---";
      const endMarker = "---GHIDRA_JSON_END---";
      
      const startIndex = stdout.indexOf(startMarker);
      const endIndex = stdout.indexOf(endMarker);

      if (startIndex === -1 || endIndex === -1) {
        return { raw_output: "Failed to locate structured JSON data boundaries in analysis stream." };
      }

      const jsonString = stdout.substring(startIndex + startMarker.length, endIndex).trim();
      return JSON.parse(jsonString); // Return clean Javascript Array/Object
    } catch {
      return { raw_output: "Failed to parse structured response payload." };
    }
  }

  private runProcess(cmd: string, args: string[], timeout: number): Promise<{ exitCode: number; output: { stdout: string; stderr: string } }> {
    return new Promise((resolve) => {
      const proc = spawn(cmd, args, { shell: false });
      let stdout = '';
      let stderr = '';
      
      const timer = setTimeout(() => {
        proc.kill();
        resolve({ exitCode: -1, output: { stdout, stderr: 'Timeout' } });
      }, timeout);

      proc.stdout.on('data', (data) => { stdout += data.toString(); });
      proc.stderr.on('data', (data) => { stderr += data.toString(); });
      
      proc.on('close', (code) => {
        clearTimeout(timer);
        resolve({ exitCode: code ?? -1, output: { stdout, stderr } });
      });
    });
  }

  private sanitizePath(pathStr: string): string | null {
    if (/^[a-zA-Z0-9._\-/:\\]+$/.test(pathStr)) return pathStr;
    return null;
  }
}
