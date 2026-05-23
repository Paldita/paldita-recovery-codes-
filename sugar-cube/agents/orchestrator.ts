import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { createInstructionSigner } from '../security/instruction.js';
import { verifyFrameSignature } from '../security/hmac-verify.js';
import { OPIA_MODELS } from '../providers/opia/index.js';
import { createAutoCommit } from '../git/sugargit/ai-commits.js';
import { GhostWorkspace, type GhostWorkspaceConfig, type GhostWorkspaceResult } from '../ghost-workspace/index.js';
import { reserve, commitTx, releaseTx } from '../fuel/calculator.js';
import { storeMemory, getMemory, MemoryManager } from '../memory/index.js';
import { ClaudeMemoryAdapter, OpenClawMemoryAdapter, PostgresMemoryAdapter } from '../memory/adapters.js';
import { WorkerPool, type WorkerResult } from '../execution/worker.js';
import { AIProviderOrchestrator, AIProviderFactory, type AIGenerationResponse } from '../execution/providers.js';
import { AIModelExecutor } from '../execution/engine.js';
import { ExecutionReportGenerator } from '../execution/reporting.js';
import { AgentLifecycleManager } from '../execution/lifecycle.js';
import { TaskRouter, type RoutedTaskPriority } from '../execution/task-router.js';
import { ExecutionCostTracker, type CostLedgerEntry } from '../execution/cost-tracker.js';
import { buildEffectiveSystemPrompt, buildWorkerSystemPrompt } from '../prompts/system.js';
import type { Pool } from 'pg';
import type { AdapterRegistry } from '../adapters/factory.js';
import { AdapterFactory } from '../adapters/factory.js';
import type { RedisClientType as Redis } from 'redis';
import type { GenerationResponse } from '../providers/opia/index.js';
import AGENT_TEMPLATES from './templates.json' with { type: 'json' };
import { createSugarCubeAgent } from './sugarcube-agent.js';
import { OrchestrationRuntime } from '../orchestration/runtime.js';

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
  priority?: RoutedTaskPriority;
  dependencies?: string[];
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
    let costEntry: CostLedgerEntry | undefined;
    try {
      const signed = this.signMessage({ subtask: this.subtask });
      await this.verifyMessage(signed);
      this.orchestrator.lifecycle.assign(this.agentId, this.subtask.id);
      this.orchestrator.lifecycle.start(this.agentId);

      // Reserve fuel
      const fuelReserve = await reserve({ userId: this.userId, modelType: this.orchestrator.modelSize, amount: OPIA_MODELS[this.orchestrator.modelSize].fuelCost });
      txId = fuelReserve.txId as unknown as number | undefined;

      const prompt = `Worker agent: ${this.subtask.title}\n` +
        `Task: ${this.subtask.description}\n` +
        `If relevant, return optional JSON array of file changes in the shape [{\n  "filePath": "relative/path.ext",\n  "content": "new file body",\n  "description": "why the change"\n}]. Otherwise respond with the action summary.`;
      const template = this.orchestrator.selectTemplateForTask(this.subtask);
      const systemPrompt = buildWorkerSystemPrompt({
        template,
        taskTitle: this.subtask.title,
        targetFile: this.subtask.targetFile,
      });
      const provider = this.orchestrator.providerOrchestrator;
      let providerResponse: AIGenerationResponse | undefined;
      const executor = new AIModelExecutor(this.subtask.id, this.agentId, async (modelPrompt) => {
        providerResponse = await provider.generate({
          prompt: modelPrompt,
          systemPrompt,
          maxTokens: 700,
          temperature: 0.35,
        });
        costEntry = this.orchestrator.costTracker.charge(providerResponse, {
          taskId: this.subtask.id,
          agentId: this.agentId,
        });
        return providerResponse.output;
      });

      const workerResult = await this.orchestrator.workerPool.executeTask({
        id: this.subtask.id,
        agentId: this.agentId,
        description: this.subtask.description,
        input: prompt,
        executor,
        context: {
          systemPrompt,
          targetFile: this.subtask.targetFile,
          templateName: template?.name,
        },
      });
      await this.saveExecutionReport(workerResult);
      if (!workerResult.success) {
        throw workerResult.error ?? new Error('Real worker execution failed validation');
      }

      this.output = String(workerResult.output ?? '').trim();
      this.fuelUsed = providerResponse?.tokensUsed ?? costEntry?.tokensUsed ?? 0;
      this.fileChanges = this.extractFileChanges(this.output);

      if (typeof txId === 'number') {
        await commitTx(txId);
      }

      this.status = 'success';
      this.orchestrator.lifecycle.finish(this.agentId, true, costEntry?.costUsd ?? 0);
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
      try {
        this.orchestrator.lifecycle.finish(this.agentId, false, costEntry?.costUsd ?? 0);
      } catch {
        // Lifecycle already failed or archived; keep original execution error.
      }
      this.endedAt = new Date();
      return this.toResult();
    }
  }

  private async saveExecutionReport(workerResult: WorkerResult): Promise<void> {
    const report = this.orchestrator.reportGenerator.generateReport(workerResult);
    await this.orchestrator.reportGenerator.saveReport(report);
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
  private orchestrationRuntime: OrchestrationRuntime;
  public readonly workerPool: WorkerPool;
  public readonly providerOrchestrator: AIProviderOrchestrator;
  public readonly reportGenerator: ExecutionReportGenerator;
  public readonly lifecycle: AgentLifecycleManager;
  public readonly taskRouter: TaskRouter;
  public readonly costTracker: ExecutionCostTracker;
  public adapters?: AdapterRegistry;

  constructor(public readonly userId: string, public readonly modelSize: 'fast' | 'smart' | 'deep' = 'fast', pool?: Pool, redis?: Redis, adapters?: AdapterRegistry) {
    this.hmacSecret = process.env.HMAC_SECRET ?? 'dev-hmac-secret-32chars-minimum-please-000';
    this.checkpointPath = path.resolve(process.cwd(), '.sugar', 'agent-checkpoint.json');
    this.pool = pool || null as any;
    this.redis = redis || null as any;
    this.memory = null as any;
    this.agent = pool ? createSugarCubeAgent(userId, pool, null as any) : null as any;
    this.orchestrationRuntime = new OrchestrationRuntime();
    this.workerPool = new WorkerPool(3);
    this.providerOrchestrator = AIProviderFactory.createFromEnv();
    this.reportGenerator = new ExecutionReportGenerator(process.env.EXECUTION_REPORT_DIR ?? path.resolve(process.cwd(), '.sugar', 'reports'));
    this.lifecycle = new AgentLifecycleManager();
    this.taskRouter = new TaskRouter();
    this.costTracker = new ExecutionCostTracker(undefined, Number(process.env.EXECUTION_BUDGET_USD ?? Number.POSITIVE_INFINITY));
    this.adapters = adapters;
  }

  public async initAdapters(baseDir = process.cwd()): Promise<void> {
    if (this.adapters) return;

    try {
      const memoryManager = new MemoryManager();
      if (this.pool) {
        memoryManager.registerAdapter('postgres', new PostgresMemoryAdapter(this.pool));
      }
      memoryManager.registerAdapter('openclaw', new OpenClawMemoryAdapter(baseDir));
      memoryManager.registerAdapter('claude', new ClaudeMemoryAdapter(baseDir));
      await memoryManager.initAll();

      const registry = AdapterFactory.createRegistry(memoryManager, this.pool, baseDir);
      await AdapterFactory.initializeRegistry(registry);
      this.adapters = registry;
    } catch (err: any) {
      console.warn('Failed to initialize orchestrator adapters:', err?.message ?? err);
      this.adapters = undefined;
    }
  }

  // Simple runTask loop: retrieve recent memory, call model, store memory
  public async runTask(input: string): Promise<string> {
    // Retrieve semantic memory relevant to the input
    const memRows = await getMemory(this.userId, null, input, 5);
    const past = Array.isArray(memRows) ? memRows.map((m: any) => m.content).join('\n') : '';
    const fullPrompt = `Previous context:\n${past}\n\nUser:\n${input}`;
    const providerResp = await this.providerOrchestrator.generate({
      prompt: fullPrompt,
      systemPrompt: buildEffectiveSystemPrompt(),
      maxTokens: 800,
      temperature: 0.7,
    });
    const text = (providerResp as any).output ?? (providerResp as any).response ?? String(providerResp);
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

  public selectTemplateForTask(subtask: AgentSubtask): AgentTemplate | undefined {
    const text = `${subtask.title} ${subtask.description}`.toLowerCase();
    const templates = this.templateMap;
    if (/test|spec|coverage/.test(text)) return templates['Test Writer'];
    if (/review|audit/.test(text)) return templates['Code Review'];
    if (/doc|readme/.test(text)) return templates['Documentation Writer'];
    if (/bug|fix|debug|error/.test(text)) return templates['Bug Fix'];
    if (/database|schema|migration|query/.test(text)) return templates['Database Designer'];
    if (/api|endpoint|route/.test(text)) return templates['API Builder'];
    if (/website|frontend|html|css|ui/.test(text)) return templates['Website Builder'];
    if (/clean|delete|remove|unused/.test(text)) return templates['File Cleaner'];
    return templates['Refactor Assistant'] ?? templates['Bug Fix'];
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
      const resp = await this.providerOrchestrator.generate({
        prompt: `${systemPrompt}\nRequest: ${task}`,
        systemPrompt: buildEffectiveSystemPrompt(),
        maxTokens: 400,
        temperature: 0.2,
      });
      const parsed = safeParseJson<AgentSubtask[]>((resp as any).output ?? (resp as any).response ?? String(resp));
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

    const orderedSubtasks = this.taskRouter.resolveExecutionOrder(
      subtasks.map((subtask) => ({
        id: subtask.id,
        title: subtask.title,
        description: subtask.description,
        priority: subtask.priority ?? 'normal',
        dependencies: subtask.dependencies,
        targetFile: subtask.targetFile,
      })),
    );
    const byId = new Map(subtasks.map((subtask) => [subtask.id, subtask]));
    const workers = orderedSubtasks.map((ordered) => {
      const subtask: AgentSubtask = byId.get(ordered.id) ?? {
        id: ordered.id,
        title: (ordered.title ?? ordered.description.slice(0, 80)) || 'Subtask',
        description: ordered.description,
        targetFile: ordered.targetFile,
        priority: ordered.priority,
        dependencies: ordered.dependencies,
      };
      const agentId = createAgentId();
      const template = this.selectTemplateForTask(subtask);
      this.lifecycle.spawn({
        id: agentId,
        role: template?.name ?? 'worker',
        capabilities: template?.toolsAllowed ?? ['ollama'],
        metadata: { subtaskId: subtask.id, targetFile: subtask.targetFile },
      });
      return new WorkerAgent(agentId, subtask, this, this.userId, this.pool);
    });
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
    const failed = results.filter((result) => result.status === 'failed');

    // Store failures to failurePattern layer
    if (failed.length > 0 && this.memory?.storeLayerMemory) {
      const failureSummary = failed.map((r) => `${r.subtask.title}: ${r.error ?? 'unknown error'}`).join('\n');
      await this.memory.storeLayerMemory('failurePattern', this.userId, null, failureSummary, {
        agentIds: failed.map((r) => r.agentId),
        taskCount: failed.length,
      });
    }

    if (successful.length === 0) {
      const failures = results.map((result) => `${result.agentId}: ${result.error ?? 'failed without output'}`).join('\n');
      return `All agent executions failed. No changes were applied.\n${failures}`;
    }
    if (successful.length === 1) {
      const summary = successful[0].output;
      if (this.memory) {
        // Store to old API for backward compatibility
        await this.memory.store({ userId: this.userId, type: 'task', content: summary, metadata: { results }, relevance: 0.8 });
        // Also store to procedural layer (how-to knowledge)
        if (this.memory.storeLayerMemory) {
          await this.memory.storeLayerMemory('procedural', this.userId, null, summary, {
            subtask: successful[0].subtask.title,
            successRate: 1.0,
          });
        }
      }
      return summary;
    }
    const summaryPrompt = `Aggregate the following ${successful.length} agent outputs into a unified result. Preserve any action items and highlight conflicts.`;
    const combined = successful.map((result, index) => `Agent ${result.agentId} (${result.subtask.title}):\n${result.output}`).join('\n\n');
    const resp = await this.providerOrchestrator.generate({
      prompt: `${summaryPrompt}\n\n${combined}`,
      systemPrompt: buildEffectiveSystemPrompt(),
      maxTokens: 400,
      temperature: 0.2,
    });
    const summary = ((resp as any).output ?? (resp as any).response ?? String(resp)).trim();
    if (this.memory) {
      // Store to old API for backward compatibility
      await this.memory.store({ userId: this.userId, type: 'decision', content: summary, metadata: { results }, relevance: 0.9 });
      // Also store to hindsight layer (reflection knowledge) and procedural layer
      if (this.memory.storeLayerMemory) {
        await this.memory.storeLayerMemory('hindsight', this.userId, null, summary, {
          agentCount: successful.length,
          conflictCount: this.resolveConflicts(results) ? 1 : 0,
        });
        const successRate = successful.length / results.length;
        await this.memory.storeLayerMemory('procedural', this.userId, null, `Parallel execution of ${successful.length} agents: ${summary}`, {
          parallelCount: successful.length,
          successRate,
        });
      }
    }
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

  /**
   * Main orchestration method - integrates with the new orchestration runtime
   */
  public async orchestrate(task: string, options?: {
    teamName?: string;
    maxDepth?: number;
    maxConcurrent?: number;
    fuelPool?: number;
    useGhostWorkspace?: boolean;
    autoCommit?: boolean;
  }): Promise<AgentOrchestratorResult> {
    const opts = {
      teamName: `Team-${Date.now()}`,
      maxDepth: 3,
      maxConcurrent: 3,
      fuelPool: 10000,
      useGhostWorkspace: true,
      autoCommit: false,
      ...options
    };

    try {
      // Initialize team with orchestration runtime
      const team = this.orchestrationRuntime.initializeTeam({
        name: opts.teamName,
        description: `Orchestration team for task: ${task}`,
        leader_id: this.userId,
        max_depth: opts.maxDepth,
        max_concurrent: opts.maxConcurrent,
        fuel_pool: opts.fuelPool
      });

      // Create task in orchestration runtime
      const orchestrationTask = await this.orchestrationRuntime.createTask({
        team_id: team.id,
        request: task,
        plan: `Execute task: ${task}`,
        priority: 'high',
        fuel_required: 1000,
        timeout_ms: 300000 // 5 minutes
      });

      if (!orchestrationTask) {
        throw new Error('Failed to create orchestration task');
      }

      // Use existing spawnAgents and distributeWork for backward compatibility
      const workers = await this.spawnAgents(task);
      const results = await this.distributeWork(workers);
      const summary = await this.aggregateResults(results);

      // Build ghost workspace if requested
      let ghostResult: GhostWorkspaceResult | undefined;
      if (opts.useGhostWorkspace) {
        const allChanges = results.flatMap(r => r.fileChanges);
        if (allChanges.length > 0) {
          ghostResult = await this.buildGhostWorkspace(task, allChanges);
        }
      }

      // Auto-commit changes if requested
      if (opts.autoCommit && ghostResult?.success) {
        await this.applyGhostChanges(new GhostWorkspace({ 
          projectPath: process.cwd(),
          tempDir: process.env.TMPDIR ?? process.env.TEMP ?? path.join(process.cwd(), '.tmp'),
          maxLoops: 3,
          timeoutMs: 30000
        }));
        if (opts.autoCommit) {
          await createAutoCommit(process.cwd(), this.userId, `Auto-commit: ${task}`);
        }
      }

      // Check for conflicts
      const conflictReport = this.resolveConflicts(results);

      return {
        summary,
        results,
        conflictReport,
        ghostWorkspace: ghostResult
      };

    } catch (error: any) {
      // Fallback to simple task execution
      const simpleResult = await this.runTask(task);
      return {
        summary: simpleResult,
        results: [],
        conflictReport: undefined,
        ghostWorkspace: undefined
      };
    }
  }
}
