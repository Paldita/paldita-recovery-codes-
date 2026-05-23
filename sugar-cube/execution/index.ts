/**
 * Sugar Cube Execution Layer
 * 
 * Real, anti-mock execution runtime with:
 * - Strict state enforcement
 * - Mock detection and blocking
 * - Execution tracing
 * - Multi-provider AI support
 * - Comprehensive reporting
 */

export {
  MockDetectionEngine,
  MockPatternType,
  ExecutionStep,
  ExecutionTrace,
  MockDetectionResult,
} from './mock-detection.js';

export {
  RealExecutor,
  AIModelExecutor,
  FileIOExecutor,
  ToolExecutor,
  ExecutionResult,
  ExecutionRequest,
  ToolCall,
  TaskState,
} from './engine.js';

export {
  RealAgentWorker,
  WorkerPool,
  WorkerTask,
  WorkerResult,
} from './worker.js';

export {
  ExecutionReportGenerator,
  ExecutionReport,
} from './reporting.js';

export {
  AIProvider,
  OllamaProvider,
  OpenAIProvider,
  AnthropicProvider,
  AIProviderOrchestrator,
  AIProviderFactory,
  AIGenerationRequest,
  AIGenerationResponse,
  AIProviderConfig,
  AIProviderType,
} from './providers.js';

export {
  AgentLifecycleManager,
  LifecycleState,
  AgentLifecycleRecord,
  AgentLifecycleSnapshot,
} from './lifecycle.js';

export {
  TaskRouter,
  RoutableTask,
  RoutableAgent,
  TaskAssignment,
  RoutedTaskPriority,
} from './task-router.js';

export {
  ExecutionCostTracker,
  CostRate,
  CostLedgerEntry,
} from './cost-tracker.js';
