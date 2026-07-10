// filepath: src/tools/langchain/index.ts
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Pool } from 'pg';
import { createAutoCommit } from '../git/sugargit/ai-commits.js';
import { generateWithFallback } from '../providers/opia/index.js';
import { run_in_terminal } from '../terminal-engine/index.js';
/**
 * NOTE: `ToolAdapter` is not exported from `sugar-cube/adapters/index.ts` in this codebase.
 * To keep production compilation stable, we define the minimal compatible interface here.
 */
export interface ToolAdapter {
  execute(input: Record<string, unknown>): Promise<{
    success: boolean;
    error?: string;
    data?: unknown;
  }>;
}

// Import our adapters to enable optional bundling inside createSugarCubeAgent
import { GodotAdapter } from '../adapters/godot.js';
import { GhidraAdapter } from '../adapters/ghidra.js';
import { OTXClient } from '../adapters/otx.js';

export interface SugarCubeToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface SugarCubeTool {
  name: string;
  description: string;
  execute(args: Record<string, unknown>): Promise<string>;
}

/**
 * Universal Bridge Adapter:
 * Wrap any custom ToolAdapter (Ghidra, Godot, OTX) into the SugarCubeTool layout.
 */
export class AdapterWrapTool implements SugarCubeTool {
  constructor(
    public name: string,
    public description: string,
    private adapter: ToolAdapter
  ) {}

  async execute(args: Record<string, unknown>): Promise<string> {
    try {
      // Map args smoothly into your standard adapter setup
      const result = await this.adapter.execute({
        query: args.query as string || '',
        options: args
      });

      if (!result.success) {
        return `Execution Failed: ${result.error}`;
      }
      return typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2);
    } catch (err: any) {
      return `Adapter processing error: ${err.message}`;
    }
  }
}

export class FileReadTool implements SugarCubeTool {
  name = 'file_read';
  description = 'Read the contents of a project file. Provide JSON: {"filePath": "src/main.ts"}';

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
  description = 'Write content to a project file. Provide JSON: {"filePath": "path", "content": "text"}';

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
  description = 'Execute a terminal command. Provide JSON: {"command": "ls -la"}';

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
  description = 'Create an AI-generated commit for changes. Provide JSON: {"diff": "..."}';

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

  /**
   * FIXED: Implements an autonomous evaluation loop.
   * Allows the model to continually invoke tools until final termination constraints match.
   */
  async execute(input: string, context = ''): Promise<string> {
    const memoryContext = await this.loadMemory(input);
    let executionHistory: string[] = [];
    const maxIterations = 5;

    for (let i = 0; i < maxIterations; i++) {
      const prompt = [
        context,
        memoryContext ? `Memory Context:\n${memoryContext}` : '',
        executionHistory.length > 0 ? `Previous Tool Execution Log:\n${executionHistory.join('\n')}` : '',
        `Task Directive:\n${input}`,
        `Available Tool Registry:\n${this.listTools()}`,
        `CRITICAL INSTRUCTION: To run a tool, you must reply exclusively with a JSON format string block:`,
        `{"tool_call": {"name": "tool_name", "args": {"key": "value"}}}`,
        `If your task is complete or no tool is needed, respond with standard prose text directly.`
      ].filter(Boolean).join('\n\n');

      const response = await generateWithFallback(
        { modelSize: 'smart', prompt, maxTokens: 800, temperature: 0.1 },
        this.userId,
        this.pool,
      );

      const textResponse = response.response ?? String(response);

      // Look for a structured tool call inside the AI response stream
      const toolCall = this.parseToolCall(textResponse);
      if (!toolCall) {
        return textResponse; // Stop the loop: the agent replied with a final message
      }

      // Execute tool choice
      executionHistory.push(`> Agent chose tool: [${toolCall.name}]`);
      const toolResult = await this.executeTool(toolCall);
      executionHistory.push(`[Result]: ${toolResult}\n`);
    }

    return "Agent execution terminated: reached maximum reasoning context step limit.";
  }

  async executeTool(call: SugarCubeToolCall): Promise<string> {
    const tool = this.toolMap.get(call.name);
    if (!tool) return `Unknown tool selection error: ${call.name}`;
    return tool.execute(call.args);
  }

  listTools(): string {
    return Array.from(this.toolMap.values())
      .map((tool) => `- ${tool.name}: ${tool.description}`)
      .join('\n');
  }

  private parseToolCall(response: string): SugarCubeToolCall | null {
    try {
      const match = response.match(/\{[\s\S]*"tool_call"[\s\S]*\}/);
      if (!match) return null;
      
      const parsed = JSON.parse(match[0]);
      if (parsed.tool_call?.name && parsed.tool_call?.args) {
        return parsed.tool_call as SugarCubeToolCall;
      }
      return null;
    } catch {
      return null;
    }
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
  // Built-in foundational utility tools
  const tools: SugarCubeTool[] = [
    new FileReadTool(),
    new FileWriteTool(),
    new TerminalTool(),
    new GitCommitTool(userId),
    
    // Injecting our custom tools safely using the unified adapter bridge configuration
    new AdapterWrapTool(
      'godot', 
      'Manage game engine workflows. Args: {"command": "create"|"run"|"export", "projectPath": "path"}', 
      new GodotAdapter()
    ),
    new AdapterWrapTool(
      'ghidra', 
      'Extract decompiled C representations headlessly from binaries. Args: {"target": "bin_path"}', 
      new GhidraAdapter()
    ),
    new AdapterWrapTool(
      'otx', 
      'Query AlienVault threat feeds for network indicator details. Args: {"query": "ip_or_hash"}', 
      new OTXClient()
    )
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
