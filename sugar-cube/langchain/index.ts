/**
 * Sugar Cube agent-tool integration.
 *
 * This module intentionally avoids a hard LangChain runtime dependency. The
 * package can still expose a tool-calling agent surface in production builds,
 * while downstream apps may adapt these tools into LangChain, MCP, or another
 * orchestration framework at the edge.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import type { Pool } from 'pg';
import { createAutoCommit } from '../git/sugargit/ai-commits.js';
import { generateWithFallback } from '../providers/opia/index.js';
import { run_in_terminal } from '../terminal-engine/index.js';

export interface SugarCubeToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface SugarCubeTool {
  name: string;
  description: string;
  execute(args: Record<string, unknown>): Promise<string>;
}

export class FileReadTool implements SugarCubeTool {
  name = 'file_read';
  description = 'Read the contents of a project file. Provide filePath.';

  async execute(args: Record<string, unknown>): Promise<string> {
    const filePath = requireString(args.filePath, 'filePath');
    try {
      return await fs.readFile(resolveProjectPath(filePath), 'utf-8');
    } catch (err: any) {
      return `Error reading file: ${err.message}`;
    }
  }
}

export class FileWriteTool implements SugarCubeTool {
  name = 'file_write';
  description = 'Write content to a project file. Provide filePath and content.';

  async execute(args: Record<string, unknown>): Promise<string> {
    const filePath = requireString(args.filePath, 'filePath');
    const content = requireString(args.content, 'content');
    try {
      await fs.mkdir(path.dirname(resolveProjectPath(filePath)), { recursive: true });
      await fs.writeFile(resolveProjectPath(filePath), content, 'utf-8');
      return 'File written successfully';
    } catch (err: any) {
      return `Error writing file: ${err.message}`;
    }
  }
}

export class TerminalTool implements SugarCubeTool {
  name = 'terminal';
  description = 'Execute a terminal command. Provide command.';

  async execute(args: Record<string, unknown>): Promise<string> {
    const command = requireString(args.command, 'command');
    try {
      const result = await run_in_terminal(command, { mode: 'sync', timeout: 30000 });
      return result.output || 'Command executed';
    } catch (err: any) {
      return `Error executing command: ${err.message}`;
    }
  }
}

export class GitCommitTool implements SugarCubeTool {
  name = 'git_commit';
  description = 'Create an AI-generated commit for changes. Provide diff.';

  constructor(private readonly userId: string) {}

  async execute(args: Record<string, unknown>): Promise<string> {
    const diff = requireString(args.diff, 'diff');
    try {
      const commit = await createAutoCommit(process.cwd(), diff, this.userId);
      return `Commit created: ${commit.hash}`;
    } catch (err: any) {
      return `Error creating commit: ${err.message}`;
    }
  }
}

export class SugarCubeAgent {
  private readonly toolMap: Map<string, SugarCubeTool>;

  constructor(
    private readonly userId: string,
    private readonly pool: Pool | undefined,
    tools: SugarCubeTool[],
    private readonly memory?: any,
  ) {
    this.toolMap = new Map(tools.map((tool) => [tool.name, tool]));
  }

  async execute(input: string, context = ''): Promise<string> {
    const memoryContext = await this.loadMemory(input);
    const prompt = [
      context,
      memoryContext ? `Memory:\n${memoryContext}` : '',
      `Task:\n${input}`,
      `Available tools:\n${this.listTools()}`,
    ].filter(Boolean).join('\n\n');

    const response = await generateWithFallback(
      { modelSize: 'smart', prompt, maxTokens: 800, temperature: 0.2 },
      this.userId,
      this.pool,
    );
    return response.response ?? String(response);
  }

  async executeTool(call: SugarCubeToolCall): Promise<string> {
    const tool = this.toolMap.get(call.name);
    if (!tool) return `Unknown tool: ${call.name}`;
    return tool.execute(call.args);
  }

  listTools(): string {
    return Array.from(this.toolMap.values())
      .map((tool) => `- ${tool.name}: ${tool.description}`)
      .join('\n');
  }

  private async loadMemory(input: string): Promise<string> {
    if (!this.memory?.query) return '';
    try {
      const result = await this.memory.query({ userId: this.userId, query: input });
      return result?.compressedContext ?? '';
    } catch {
      return '';
    }
  }
}

export function createSugarCubeAgent(userId: string, pool?: Pool, memory?: any): SugarCubeAgent {
  const tools: SugarCubeTool[] = [
    new FileReadTool(),
    new FileWriteTool(),
    new TerminalTool(),
    new GitCommitTool(userId),
  ];

  return new SugarCubeAgent(userId, pool, tools, memory);
}

function requireString(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
  return value;
}

function resolveProjectPath(filePath: string): string {
  const root = process.cwd();
  const resolved = path.resolve(root, filePath);
  if (!resolved.startsWith(root)) {
    throw new Error('File path must stay inside the project directory');
  }
  return resolved;
}
