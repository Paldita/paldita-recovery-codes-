import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { createInstructionSigner } from '../security/instruction.js';
import { verifyFrameSignature } from '../security/hmac-verify.js';
import { generateWithFallback, OPIA_MODELS } from '../providers/opia/index.js';
import { createAutoCommit } from '../git/sugargit/ai-commits.js';
import { GhostWorkspace, type GhostWorkspaceConfig, type GhostWorkspaceResult } from '../ghost-workspace/index.js';
import { reserve, commitTx, releaseTx } from '../fuel/calculator.js';
import { storeMemory, getMemory } from '../memory/index.js';
import type { Pool } from 'pg';
import type { RedisClientType as Redis } from 'redis';
import type { GenerationResponse } from '../providers/opia/index.js';
import AGENT_TEMPLATES from './templates.json' with { type: 'json' };
import { createSugarCubeAgent } from './sugarcube-agent.js';

export interface AgentTemplate {
  name: string;
  category: string;
  systemPrompt: string;
  toolsAllowed: string[];
  fuelEstimate: number;
  approvalGatesRequired: number;
  description: string;
}

export interface AgentSubtask {
  id: string;
  title: string;
  description: string;
  targetFile?: string;
}

export interface FileChange {
  filePath: string;
  newContent: string;
  description?: string;
}

export interface WorkerAgentResult {
  agentId: string;
  subtask: AgentSubtask;
  status: 'pending' | 'running' | 'success' | 'failed';
  output: string;
  fuelUsed: number;
  startedAt: Date;
  endedAt?: Date;
  fileChanges: FileChange[];
  error?: string;
}

export interface AgentOrchestratorResult {
  summary: string;
  results: WorkerAgentResult[];
  conflictReport?: string;
  ghostWorkspace?: GhostWorkspaceResult;
}

const readFile = promisify(fs.readFile);
const writeFile = promisify(fs.writeFile);

function safeParseJson<T>(text: string): T | undefined {
  const jsonMatch = text.match(/(\[\s*\{[\s\S]*\}|\{[\s\S]*\})/);
  if (!jsonMatch) return undefined;
  try {
    return JSON.parse(jsonMatch[0]) as T;
  } catch {
    return undefined;
  }
}

function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\//, '');
}

function createAgentId(): string {
  return `agent-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isStableTask(task: string): boolean {
  return task.length < 80 || /fix|bug|update|optimi[sz]e|add|remove/i.test(task);
}

export class WorkerAgent {
  public status: 'pending' | 'running' | 'success' | 'failed' = 'pending';
  public output = '';
  public fuelUsed = 0;
  public startedAt = new Date();
  public endedAt?: Date;
  public fileChanges: FileChange[] = [];
  public error?: string;

  constructor(
    public agentId: string,
    public subtask: AgentSubtask,
    private orchestrator: AgentOrchestrator,
    private userId: string,
    private pool?: Pool,
  ) {}

  private signMessage(payload: unknown) {
    return this.orchestrator.signMessage({ from: 'coordinator', to: this.agentId, payload, timestamp: Date.now() });
  }

  private async verifyMessage(message: unknown) {
    const verification = await verifyFrameSignature(message, this.orchestrator.hmacSecret);
    if (!verification.valid) {
      throw new Error(`Agent message invalid: ${verification.error}`);
    }
    return verification.instruction;
  }

  private extractFileChanges(output: string): FileChange[] {
    const parsed = safeParseJson<{ filePath?: string; content?: string; description?: string }[]>(output);
    if (!parsed) return [];
    return parsed
      .filter((entry) => entry.filePath && entry.content)
      .map((entry) => ({ filePath: normalizePath(entry.filePath ?? ''), newContent: entry.content ?? '', description: entry.description }));
  }

  public async execute(): Promise<WorkerAgentResult> {
    this.status = 'running';
    this.startedAt = new Date();
    let txId: number | undefined;
    try {
      const signed = this.signMessage({ subtask: this.subtask });
      await this.verifyMessage(signed);

      // Reserve fuel
      const fuelReserve = await reserve({ userId: this.userId, modelType: this.orchestrator.modelSize, amount: OPIA_MODELS[this.orchestrator.modelSize].fuelCost });
      txId = fuelReserve.txId as unknown as number | undefined;

      const prompt = `Worker agent: ${this.subtask.title}\n` +
        `Task: ${this.subtask.description}\n` +
        `If relevant, return optional JSON array of file changes in the shape [{\n  "filePath": "relative/path.ext",\n  "content": "new file body",\n  "description": "why the change"\n}]. Otherwise respond with the action summary.`;
      const response = await generateWithFallback(
        { modelSize: this.orchestrator.modelSize, prompt, maxTokens: 400, temperature: 0.45 },
        this.userId,
        this.pool,
      );
      this.output = response.response.trim();
      this.fuelUsed = response.fuelUsed;
      this.fileChanges = this.extractFileChanges(this.output);

      if (typeof txId === 'number') {
        await commitTx(txId);
      }

      this.status = 'success';
      this.endedAt = new Date();
      return this.toResult();
    } catch (err: any) {
      // Release fuel on failure
      try {
        if (typeof txId === 'number') {
          await releaseTx(txId);
        }
      } catch (_err: any) {
        // Release transaction failed
      }
      this.status = 'failed';
      this.error = String(err.message ?? err);
      this.endedAt = new Date();
      return this.toResult();
    }
  }

  public toResult(): WorkerAgentResult {
    return {
      agentId: this.agentId,
      subtask: this.subtask,
      status: this.status,
      output: this.output,
      fuelUsed: this.fuelUsed,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
      fileChanges: this.fileChanges,
      error: this.error,
    };
  }
}

export class AgentOrchestrator {
  public readonly taskGraph = new Map<string, string[]>();
  public readonly hmacSecret: string;
  private checkpointPath: string;
  private memory: any;
  private agent: any; // SugarCubeAgent
  private pool: Pool;
  private redis: Redis;

  constructor(public readonly userId: string, public readonly modelSize: 'fast' | 'smart' | 'deep' = 'fast', pool?: Pool, redis?: Redis) {
    this.hmacSecret = process.env.HMAC_SECRET ?? 'dev-hmac-secret-32chars-minimum-please-000';
    this.checkpointPath = path.resolve(process.cwd(), '.sugar', 'agent-checkpoint.json');
    this.pool = pool || null as any;
    this.redis = redis || null as any;
    this.memory = null as any;
    this.agent = pool ? createSugarCubeAgent(userId, pool, null as any) : null as any;
  }

  // Simple runTask loop: retrieve recent memory, call model, store memory
  public async runTask(input: string): Promise<string> {
    // Retrieve semantic memory relevant to the input
    const memRows = await getMemory(this.userId, null, input, 5);
    const past = Array.isArray(memRows) ? memRows.map((m: any) => m.content).join('\n') : '';
    const fullPrompt = `Previous context:\n${past}\n\nUser:\n${input}`;
    const response = await generateWithFallback({ prompt: fullPrompt, modelSize: this.modelSize, maxTokens: 800 }, this.userId, this.pool);
    const text = response.response ?? String(response);
    // store semantic memory scoped by user
    await storeMemory(this.userId, null, `User: ${input}\nAI: ${text}`);
    return text;
  }

  private get templateMap(): Record<string, AgentTemplate> {
    return AGENT_TEMPLATES.reduce((acc: Record<string, AgentTemplate>, template: AgentTemplate) => {
      acc[template.name] = template;
      return acc;
    }, {});
  }

  public signMessage(payload: unknown) {
    const signer = createInstructionSigner(this.hmacSecret);
    return signer.sign(payload);
  }

  public async spawnAgents(task: string): Promise<WorkerAgent[]> {
    let subtasks: AgentSubtask[] = [];

    if (this.agent) {
      const memoryContext = this.memory ? await this.memory.query({ userId: this.userId, query: task }) : { compressedContext: '' };
      const planPrompt = `Based on memory and task, break into subtasks. Memory: ${memoryContext.compressedContext}\nTask: ${task}\nReturn JSON array of subtasks with id, title, description.`;
      const plan = await this.agent.execute(planPrompt);
      try {
        const parsed = safeParseJson<AgentSubtask[]>(plan);
        if (parsed) {
          subtasks = parsed.map((entry, index) => ({
            id: entry.id ?? `subtask-${index + 1}`,
            title: entry.title ?? `Subtask ${index + 1}`,
            description: entry.description ?? entry.title ?? task,
          }));
        }
      } catch (_err: any) {
        // JSON parse failed
      }
    } else {
      // Fallback to old way
      const count = isStableTask(task) ? 1 : Math.min(5, Math.max(2, Math.floor(task.length / 80) + 1));
      const systemPrompt = `Break the following user request into ${count} parallel subtasks and return a JSON array of objects with id, title, description, and optional targetFile fields. Do not add markdown.`;
      try {
        const response = await generateWithFallback({ modelSize: 'smart', prompt: `${systemPrompt}\nRequest: ${task}`, maxTokens: 400, temperature: 0.2 }, this.userId, this.pool);
        const parsed = safeParseJson<AgentSubtask[]>(response.response);
        if (parsed && parsed.length >= 1) {
          subtasks = parsed.map((entry, index) => ({
            id: entry.id ?? `subtask-${index + 1}`,
            title: entry.title ?? `Subtask ${index + 1}`,
            description: entry.description ?? entry.title ?? task,
            targetFile: entry.targetFile ? normalizePath(entry.targetFile) : undefined,
          }));
        }
      } catch (_err: any) {
        // JSON parse failed
      }
    }

    if (subtasks.length === 0) {
      subtasks = [{ id: 'subtask-1', title: 'Perform the requested work', description: task }];
    }

    const workers = subtasks.map((subtask) => new WorkerAgent(createAgentId(), subtask, this, this.userId, this.pool));
    const ids = workers.map((w) => w.agentId);
    this.taskGraph.set(task, ids);
    return workers;
  }

  public async distributeWork(workers: WorkerAgent[]): Promise<WorkerAgentResult[]> {
    const promises = workers.map((worker) =>
      this.withTimeout(worker.execute(), 5 * 60 * 1000).catch((err) => {
        worker.status = 'failed';
        worker.error = String(err?.message ?? err);
        worker.endedAt = worker.endedAt ?? new Date();
        return worker.toResult();
      }),
    );
    const settled = await Promise.all(promises);
    await this.saveCheckpoint({ results: settled.map((result) => ({ ...result, endedAt: result.endedAt?.toISOString() })) });
    return settled;
  }

  public async aggregateResults(results: WorkerAgentResult[]): Promise<string> {
    const successful = results.filter((result) => result.status === 'success');
    if (successful.length === 0) {
      return 'No successful agent results were produced.';
    }
    if (successful.length === 1) {
      const summary = successful[0].output;
      if (this.memory) await this.memory.store({ userId: this.userId, type: 'task', content: summary, metadata: { results }, relevance: 0.8 });
      return summary;
    }
    const summaryPrompt = `Aggregate the following ${successful.length} agent outputs into a unified result. Preserve any action items and highlight conflicts.`;
    const combined = successful.map((result, index) => `Agent ${result.agentId} (${result.subtask.title}):\n${result.output}`).join('\n\n');
    const response = await generateWithFallback({ modelSize: 'deep', prompt: `${summaryPrompt}\n\n${combined}`, maxTokens: 400, temperature: 0.2 }, this.userId, this.pool);
    const summary = response.response.trim();
    if (this.memory) await this.memory.store({ userId: this.userId, type: 'decision', content: summary, metadata: { results }, relevance: 0.9 });
    return summary;
  }

  public resolveConflicts(results: WorkerAgentResult[]): string | undefined {
    const fileMap = new Map<string, WorkerAgentResult[]>();
    for (const result of results) {
      for (const change of result.fileChanges) {
        const key = normalizePath(change.filePath);
        const list = fileMap.get(key) ?? [];
        list.push(result);
        fileMap.set(key, list);
      }
    }
    const conflicts: string[] = [];
    for (const [filePath, workersForFile] of fileMap.entries()) {
      if (workersForFile.length > 1) {
        const entries = workersForFile.map((result) => `--- ${result.agentId} (${result.subtask.title})\n${result.output}`);
        conflicts.push(`Conflict for ${filePath}:\n${entries.join('\n---\n')}`);
      }
    }
    if (conflicts.length === 0) return undefined;
    return conflicts.join('\n\n');
  }

  public async monitorAgents(workers: WorkerAgent[]): Promise<() => void> {
    let active = true;
    const refresh = () => {
      process.stdout.write('\x1Bc');
      process.stdout.write('Sugar Cube Agent Monitor\n');
      process.stdout.write(`Task graph size: ${this.taskGraph.size}\n`);
      process.stdout.write('AgentId | Status | Fuel | Elapsed | Subtask\n');
      process.stdout.write('-'.repeat(80) + '\n');
      for (const worker of workers) {
        const elapsed = worker.endedAt ? `${Math.floor((worker.endedAt.getTime() - worker.startedAt.getTime()) / 1000)}s` : `${Math.floor((Date.now() - worker.startedAt.getTime()) / 1000)}s`;
        process.stdout.write(`${worker.agentId} | ${worker.status} | ${worker.fuelUsed} | ${elapsed} | ${worker.subtask.title}\n`);
      }
      process.stdout.write('\n');
    };
    refresh();
    const interval = setInterval(() => { if (!active) return; refresh(); }, 500);
    return () => { active = false; clearInterval(interval); };
  }

  // buildGhostWorkspace implementation is declared later in the file

  public async applyGhostChanges(ghost: GhostWorkspace): Promise<void> {
    await ghost.applyToRealFiles();
  }

  public async saveCheckpoint(data: Record<string, unknown>): Promise<void> {
    try {
      const dir = path.dirname(this.checkpointPath);
      fs.mkdirSync(dir, { recursive: true });
      await writeFile(this.checkpointPath, JSON.stringify(data, null, 2), 'utf-8');
    } catch {
      // ignore checkpoint persistence failures
    }
  }

  public async recoverCheckpoint(): Promise<Record<string, unknown> | null> {
    try {
      const text = await readFile(this.checkpointPath, 'utf-8');
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  public async buildGhostWorkspace(task: string, fileChanges: FileChange[]): Promise<GhostWorkspaceResult> {
    const ghost = new GhostWorkspace({ projectPath: process.cwd(), tempDir: process.env.TMPDIR ?? process.env.TEMP ?? path.join(process.cwd(), '.tmp'), maxLoops: 3, timeoutMs: 30000 });
    await ghost.initialize();
    for (const change of fileChanges) {
      const target = path.join(process.cwd(), change.filePath);
      const existing = fs.existsSync(target) ? fs.readFileSync(target, 'utf-8') : '';
      await ghost.applyChange(target, change.newContent);
    }
    const verification = await ghost.verifyChanges();
    const diff = await ghost.getDiff();

    // Additional verification
    const isSafe = await this.verifyChanges(fileChanges);
    if (!isSafe) {
      throw new Error('Proposed changes failed security verification');
    }

    return { success: verification.passed, ...verification, diff, approval: false, appliedToReal: false } as GhostWorkspaceResult;
  }

  private async verifyChanges(changes: FileChange[]): Promise<boolean> {
    for (const change of changes) {
      // Check for dangerous patterns
      const dangerous = /eval\(|exec\(|require\(['"`]\/etc|rm\s+-rf|delete\s+from/i.test(change.newContent);
      if (dangerous) return false;
      // Check file types
      if (change.filePath.endsWith('.env') || change.filePath.includes('config') && change.newContent.includes('password')) return false;
    }
    return true;
  }

  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Agent execution timed out')), timeoutMs);
      promise.then((value) => { clearTimeout(timer); resolve(value); }, (err) => { clearTimeout(timer); reject(err); });
    });
  }
}
