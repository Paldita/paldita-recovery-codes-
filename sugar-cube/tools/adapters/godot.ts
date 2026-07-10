// filepath: src/tools/adapters/godot.ts
import { spawn } from 'child_process';
import type { ToolAdapter, AdapterInput, AdapterOutput } from './index.js';

const DEFAULT_TIMEOUT = 20000; // 20 seconds max

export interface ParsedError {
  line: number;
  column: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface GodotAdapter extends ToolAdapter {
  name: string;
  execute(input: AdapterInput): Promise<AdapterOutput>;
  runHeadless(projectPath: string, options?: { timeout?: number }): Promise<string>;
  checkErrors(log: string): ParsedError[];
  createProject(path: string, template?: '2d' | '2.5d' | '3d'): Promise<void>;
  exportBuild(projectPath: string, platform: string): Promise<void>;
}

export class GodotAdapterImpl implements GodotAdapter {
  name = 'godot';
  private godotPath: string;

  constructor(godotPath?: string) {
    this.godotPath = godotPath || process.env.GODOT_BIN || 'godot';
  }

  async execute(input: AdapterInput): Promise<AdapterOutput> {
    const startTime = Date.now();
    const command = input.options?.command as string || 'run';
    const projectPath = input.options?.projectPath as string;

    try {
      let result: string;
      
      switch (command) {
        case 'create':
          if (!projectPath) {
            return { success: false, error: 'Missing projectPath', metadata: { duration: Date.now() - startTime, tool: this.name } };
          }
          const template = input.options?.template as '2d' | '2.5d' | '3d' || '2d';
          await this.createProject(projectPath, template);
          result = `Project created at ${projectPath}`;
          break;
          
        case 'run':
          if (!projectPath) {
            return { success: false, error: 'Missing projectPath', metadata: { duration: Date.now() - startTime, tool: this.name } };
          }
          result = await this.runHeadless(projectPath, { timeout: input.options?.timeout as number });
          break;
          
        case 'export':
          if (!projectPath) {
            return { success: false, error: 'Missing projectPath', metadata: { duration: Date.now() - startTime, tool: this.name } };
          }
          const platform = input.options?.platform as string || 'export';
          await this.exportBuild(projectPath, platform);
          result = `Build exported for ${platform}`;
          break;
          
        default:
          return { success: false, error: `Unknown command: ${command}`, metadata: { duration: Date.now() - startTime, tool: this.name } };
      }

      return {
        success: true,
        data: { output: result },
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Godot execution failed',
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    }
  }

  async runHeadless(projectPath: string, options?: { timeout?: number }): Promise<string> {
    const timeout = options?.timeout || DEFAULT_TIMEOUT;
    const sanitized = this.sanitizePath(projectPath);
    if (!sanitized) {
      throw new Error('Invalid project path');
    }

    return new Promise((resolve, reject) => {
      const proc = spawn(this.godotPath, ['--headless', '--path', sanitized, '--quit-after', '1'], {
        shell: true
      });

      let stdout = '';
      let stderr = '';

      const timer = setTimeout(() => {
        proc.kill();
        resolve(stdout + '\n[TIMEOUT]');
      }, timeout);

      proc.stdout.on('data', (data) => { stdout += data.toString(); });
      proc.stderr.on('data', (data) => { stderr += data.toString(); });

      proc.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0 || code === null) {
          resolve(stdout);
        } else {
          resolve(stdout + '\n[ERROR] ' + stderr);
        }
      });

      proc.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  checkErrors(log: string): ParsedError[] {
    const errors: ParsedError[] = [];
    const lines = log.split('\n');
    
    // Godot error patterns
    const errorPattern = /E(\d+):(\d+): (.+)/g;
    const warningPattern = /W(\d+):(\d+): (.+)/g;
    
    for (const line of lines) {
      let match;
      
      // Check for errors
      while ((match = errorPattern.exec(line)) !== null) {
        errors.push({
          line: parseInt(match[1], 10),
          column: parseInt(match[2], 10),
          message: match[3],
          severity: 'error'
        });
      }
      
      // Check for warnings
      while ((match = warningPattern.exec(line)) !== null) {
        errors.push({
          line: parseInt(match[1], 10),
          column: parseInt(match[2], 10),
          message: match[3],
          severity: 'warning'
        });
      }
    }
    
    return errors;
  }

  async createProject(path: string, template: '2d' | '2.5d' | '3d' = '2d'): Promise<void> {
    const sanitized = this.sanitizePath(path);
    if (!sanitized) {
      throw new Error('Invalid project path');
    }

    // Create project.godot file
    const projectContent = this.generateProjectFile(template);
    
    // Use fs directly for project creation
    const fs = await import('fs');
    const pathModule = await import('path');
    
    // Ensure directory exists
    if (!fs.existsSync(sanitized)) {
      fs.mkdirSync(sanitized, { recursive: true });
    }
    
    fs.writeFileSync(
      pathModule.join(sanitized, 'project.godot'),
      projectContent
    );
  }

  async exportBuild(projectPath: string, platform: string): Promise<void> {
    const sanitized = this.sanitizePath(projectPath);
    if (!sanitized) {
      throw new Error('Invalid project path');
    }

    // Run export command
    return new Promise((resolve, reject) => {
      const proc = spawn(this.godotPath, [
        '--headless',
        '--path', sanitized,
        '--export-release', platform, 'export/'
      ], { shell: true });

      const timer = setTimeout(() => {
        proc.kill();
        resolve();
      }, DEFAULT_TIMEOUT);

      proc.on('close', () => {
        clearTimeout(timer);
        resolve();
      });

      proc.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  private sanitizePath(path: string): string | null {
    // Only allow safe characters
    if (/^[a-zA-Z0-9._\-/\\]+$/.test(path)) {
      return path;
    }
    return null;
  }

  private generateProjectFile(template: '2d' | '2.5d' | '3d'): string {
    const config: Record<string, string> = {
      '2d': '2d',
      '2.5d': '2d',
      '3d': '3d'
    };

    return `; Engine configuration file.
; It's best edited using the editor UI and not directly,
; since the parameters that go here are not all obvious.
;
; Format:
;   [section] ; section goes between []
;   param=value ; assign values to parameters

config_version=5

[application]

config/name=Generated Game
run/main_scene="res://main.tscn"
config/features=PackedStringArray("4.2", "Forward Plus")
config/icon="res://icon.svg"

[rendering]

renderer/rendering_method="gl_compatibility"
renderer/rendering_method.mobile="gl_compatibility"
textures/canvas_textures/default_texture_filter/filter=0
`;
  }
}

// Export both interface and implementation
export const GodotAdapter = GodotAdapterImpl;