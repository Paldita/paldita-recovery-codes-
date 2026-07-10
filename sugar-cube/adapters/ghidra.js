import { execFile } from 'child_process';
import path from 'path';

/**
 * Ghidra Adapter (headless analyze wrapper)
 * execute({ binaryName, binariesDir?, scriptName?, projectDir?, projectName?, scriptPath? })
 *
 * Expects:
 * - GHIDRA_RUN_PATH: path to analyzeHeadless
 * - GHIDRA_PROJ_DIR: projects root directory
 * - GHIDRA_SCRIPT_DIR: directory containing ghidra scripts
 * - GHIDRA_BRIDGE_SCRIPT: script filename (default: ghidra_bridge.py)
 *
 * Optional:
 * - GHIDRA_OUTPUT_PROJECT_NAME (default: SugarCubePipelineProject)
 * - GHIDRA_CALLBACK_URL (default: http://127.0.0.1:3000/api/adapters/ghidra/callback)
 */
export class GhidraAdapter {
  async execute(input) {
    const binaryName = input?.binaryName;
    if (!binaryName) {
      return { success: false, error: "Missing 'binaryName' parameter.", data: null, input };
    }

    const ghidraRunPath = process.env.GHIDRA_RUN_PATH;
    const ghidraProjDir = process.env.GHIDRA_PROJ_DIR;
    const ghidraScriptDir =
      input?.scriptPath ?? process.env.GHIDRA_SCRIPT_DIR ?? process.env.SCRIPT_DIR;

    const bridgeScript = input?.scriptName ?? process.env.GHIDRA_BRIDGE_SCRIPT ?? 'ghidra_bridge.py';
    const projName = input?.projectName ?? process.env.GHIDRA_OUTPUT_PROJECT_NAME ?? 'SugarCubePipelineProject';

    const binariesDir =
      input?.binariesDir ?? process.env.BINARIES_DIR ?? path.join(process.cwd(), 'binaries');

    const targetBinaryPath = path.isAbsolute(binaryName) ? binaryName : path.join(binariesDir, binaryName);

    const callbackUrl =
      input?.callbackUrl ?? process.env.GHIDRA_CALLBACK_URL ?? 'http://127.0.0.1:3000/api/adapters/ghidra/callback';

    if (!ghidraRunPath || !ghidraProjDir) {
      return {
        success: false,
        error: 'Missing GHIDRA_RUN_PATH or GHIDRA_PROJ_DIR in environment.',
        data: null,
        input,
      };
    }

    const targetExists = await (async () => {
      try {
        const fs = await import('fs');
        return fs.existsSync(targetBinaryPath);
      } catch {
        return true; // best-effort
      }
    })();

    if (!targetExists) {
      return { success: false, error: `Binary not found at: ${targetBinaryPath}`, data: null, input };
    }

    const args = [
      ghidraProjDir,
      projName,
      '-import',
      targetBinaryPath,
      '-scriptPath',
      ghidraScriptDir,
      '-postScript',
      bridgeScript,
      '-overwrite',
    ];

    // Ensure callback URL is available to the Python/Jython script.
    // Many scripts read this from env; we provide both env + templating hooks via -D (not always supported).
    const childEnv = {
      ...process.env,
      GHIDRA_CALLBACK_URL: callbackUrl,
      GHIDRA_TARGET_BINARY_PATH: targetBinaryPath,
      GHIDRA_BUNDLE_BINARY_NAME: binaryName,
    };

    const runHeadless = () =>
      new Promise((resolve) => {
        execFile(ghidraRunPath, args, { env: childEnv, timeout: input?.timeoutMs ?? 1000 * 60 * 30 }, (err, stdout, stderr) => {
          if (err) {
            resolve({
              success: false,
              error: err?.message ?? 'Ghidra analyzeHeadless execution failed.',
              data: { stdout: stdout?.toString?.() ?? String(stdout), stderr: stderr?.toString?.() ?? String(stderr) },
              input,
            });
            return;
          }
          resolve({
            success: true,
            data: {
              message: 'Ghidra analyzeHeadless completed.',
              stdout: stdout?.toString?.() ?? String(stdout),
              stderr: stderr?.toString?.() ?? String(stderr),
            },
            input,
          });
        });
      });

    // For now run synchronously and let main-engine choose async spawning if needed.
    return runHeadless();
  }
}
