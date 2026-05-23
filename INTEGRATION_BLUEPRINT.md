# Sugar Cube v2: Real Execution Runtime Integration Blueprint

## ✅ PHASE 1: Core Execution Layer (COMPLETE)

### Modules Created:

1. **mock-detection.ts** - MockDetectionEngine
   - 7 detection rules
   - Validates execution is NOT simulated
   - Blocks fake completions

2. **engine.ts** - RealExecutor abstract + implementations
   - AIModelExecutor (AI generation with tracing)
   - FileIOExecutor (real file I/O)
   - ToolExecutor (registered tool calls)
   - Strict state machine enforcement

3. **worker.ts** - RealAgentWorker + WorkerPool
   - Task execution with real executor
   - MockDetectionEngine validation before success
   - Strict state transitions (pending → running → succeeded|failed)
   - NO fake completions allowed

4. **reporting.ts** - ExecutionReportGenerator
   - JSON report per execution
   - CSV export capability
   - Audit log generation
   - Full trace visualization

5. **providers.ts** - Multi-provider AI abstraction
   - OllamaProvider (local)
   - OpenAIProvider (remote)
   - AIProviderOrchestrator (fallback chain)
   - No dependency on broken Opia

---

## 🔄 PHASE 2: Reference Framework Analysis (IN PROGRESS)

### Frameworks to Study:

1. **OpenClaw** (local/already present)
   - Location: `./openclaw/`
   - Key files to read:
     - `src/plugins/types.ts` - Plugin registry pattern
     - `src/plugins/public-surface-loader.ts` - Loading pattern
     - `src/channels/plugins/types.plugin.ts` - Channel execution model
     - `src/gateway/protocol/schema.ts` - Message protocol

2. **claude-code** (GitHub: chauncygu/collection-claude-code-source-code)
   - Claude's internal orchestration patterns
   - Agent spawn/monitor logic
   - Conflict resolution
   - State management for distributed agents

3. **ruflo** (GitHub: ruvnet/ruflo)
   - Workflow orchestration framework
   - Task dependency resolution
   - Retry/recovery patterns
   - Resource constraint handling

4. **paperclip** (GitHub: paperclipai/paperclip)
   - Agent management system
   - Spawn/lifecycle control
   - Performance monitoring
   - Agent pool management

### Key Patterns to Extract:

- [ ] Plugin/provider discovery mechanism
- [ ] Execution protocol (how tasks flow through system)
- [ ] State synchronization in distributed agents
- [ ] Error handling and recovery
- [ ] Resource management and cleanup
- [ ] Monitoring and health checks

---

## 🏗️ PHASE 3: Orchestrator Refactor (PLANNED)

### Current Problem:
`sugar-cube/agents/orchestrator.ts` is mock-based.
- Fakes success without real execution
- No trace validation
- No state enforcement

### Solution:
Replace with real orchestrator that:

1. **Integrates execution layer**
   ```typescript
   const worker = new RealAgentWorker(taskId);
   const executor = new AIModelExecutor(taskId, agentId, modelProvider);
   const result = await worker.execute({ executor, input, ... });
   
   // Result includes:
   // - success: boolean (validated by MockDetectionEngine)
   // - trace: ExecutionTrace (full audit trail)
   // - report: generated and saved to disk
   ```

2. **Enforces real execution**
   - No faking of completion
   - Wait for actual results
   - Validate through mock detector

3. **Uses multi-provider AI**
   ```typescript
   const orchestrator = new AIProviderOrchestrator();
   orchestrator.addProvider(new OllamaProvider());
   orchestrator.addProvider(new OpenAIProvider(apiKey));
   
   const aiResponse = await orchestrator.generate(request);
   ```

### New File:
`sugar-cube/agents/real-orchestrator.ts`

---

## 🔗 PHASE 4: OpenClaw Integration (PLANNED)

### Strategy: Learn then Merge

1. **Extract patterns from OpenClaw**:
   - Plugin discovery → Agent factory pattern
   - Channel execution → Task routing pattern
   - Protocol handling → Message serialization

2. **Merge key components**:
   - OpenClaw's provider registry → AI Provider pool
   - OpenClaw's plugin loader → Tool loader
   - OpenClaw's channel manager → Task distribution
   - OpenClaw's error recovery → RealExecutor failure handling

3. **Files to merge**:

   | OpenClaw File | Purpose | Integration Point |
   |---|---|---|
   | `src/plugins/types.ts` | Plugin contracts | Tool registry |
   | `src/channels/plugins/types.plugin.ts` | Execution model | Task executor |
   | `src/gateway/protocol/schema.ts` | Message protocol | Trace format |
   | `src/infra/errors.ts` | Error handling | Executor exceptions |
   | `src/plugins/public-surface-loader.ts` | Plugin loading | Provider loading |

---

## 📦 PHASE 5: Sugar Cube v2 Creation (PLANNED)

### Structure:

```
sugar-cube-v2/
├── agents/
│   ├── orchestrator-v2.ts (NEW: real execution)
│   ├── orchestrator.ts (refactored from OpenClaw patterns)
│   ├── templates.json
│   └── sugarcube-agent.ts (updated with real executor)
├── execution/
│   ├── engine.ts ✅
│   ├── worker.ts ✅
│   ├── mock-detection.ts ✅
│   ├── reporting.ts ✅
│   ├── providers.ts ✅
│   └── index.ts ✅
├── orchestration/ (merged from OpenClaw)
│   ├── runtime.ts (enhanced)
│   ├── plugin-registry.ts (NEW: from OpenClaw patterns)
│   ├── task-distribution.ts (NEW)
│   ├── error-recovery.ts (NEW)
│   └── monitoring.ts (NEW: from execution layer)
├── tools/
│   ├── registry.ts (enhanced with real loader)
│   ├── loader.ts (NEW: from OpenClaw plugin-loader patterns)
│   └── sandbox.ts (enhanced)
├── memory/
│   ├── index.ts (existing, but used by real executor)
│   └── semantic-store.ts (enhanced)
├── security/
│   ├── instruction.ts (existing)
│   ├── session.ts (existing)
│   ├── walls.ts (existing)
│   └── isolation.ts (NEW: from OpenClaw security patterns)
├── providers/ (enhanced)
│   ├── opia/
│   │   ├── index.ts (kept for compatibility)
│   │   └── client.ts (kept for compatibility)
│   ├── openai.ts (NEW)
│   ├── anthropic.ts (NEW)
│   └── registry.ts (NEW: multi-provider orchestration)
├── reports/
│   ├── schema.ts (NEW: standardized report format)
│   ├── generator.ts (execution/reporting.ts alias)
│   └── archive/ (auto-generated)
├── config.ts (enhanced)
├── runtime.ts (enhanced to use real execution)
├── cli.ts (updated for real CLI experience)
└── README-v2.md (documentation)
```

---

## 🔌 PHASE 6: Wire Multiple Providers (PLANNED)

### Configuration (.env.local):

```env
# REAL PROVIDERS (not mocks)
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=phi

OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4

ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-3-opus

# Sugar Cube Config
AI_PROVIDER_PRIORITY=openai,ollama,anthropic
EXECUTION_TIMEOUT=300000
MOCK_DETECTION_STRICT=true
REPORT_DIR=./reports
```

### Startup Logic:

```typescript
const providers = new AIProviderOrchestrator();

if (process.env.OLLAMA_URL) {
  providers.addProvider(new OllamaProvider({
    baseUrl: process.env.OLLAMA_URL,
    model: process.env.OLLAMA_MODEL
  }));
}

if (process.env.OPENAI_API_KEY) {
  providers.addProvider(new OpenAIProvider({
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL
  }));
}

// Real execution with fallback chain
const executor = new AIModelExecutor(taskId, agentId, 
  (prompt) => providers.generate({ prompt })
);
```

---

## 📊 PHASE 7: Test + Validation (PLANNED)

### QA Test Mode:

```typescript
// tests/stress-execution.ts
const scenarios = [
  'missing_backend_simulation',
  'forced_execution_failure',
  'timeout_simulation',
  'corrupted_output_injection',
  'parallel_agent_overload'
];

for (const scenario of scenarios) {
  const result = await runStressTest(scenario);
  
  // MUST fail safely, NOT fake success
  if (result.success) {
    throw new Error(`Scenario ${scenario} faked success`);
  }
}
```

---

## 🎯 NEXT IMMEDIATE STEPS:

1. **Read OpenClaw files** to understand plugin/channel patterns
2. **Read external repos** (claude-code, ruflo, paperclip) for orchestration patterns
3. **Refactor orchestrator.ts** to use RealAgentWorker + execution layer
4. **Create sugar-cube-v2** folder with merged architecture
5. **Wire providers** with environment configuration
6. **Add stress tests** to prevent mock behavior
7. **Merge tool loading** from OpenClaw plugin system

---

## ⚠️ HARD CONSTRAINTS:

- ✅ NO TODO implementations
- ✅ NO placeholder returns
- ✅ NO fake success responses
- ✅ NO silent error swallowing
- ✅ NO state bypassing
- ✅ Mock detection MUST block fake completions
- ✅ Every execution MUST produce a report
- ✅ Every state transition MUST be logged
- ✅ Every failure MUST be deterministic and traceable

---

## 📝 STATUS:

| Phase | Status | Files |
|-------|--------|-------|
| 1: Core Execution | ✅ COMPLETE | 5 modules + index |
| 2: Framework Analysis | 🔄 IN PROGRESS | - |
| 3: Orchestrator Refactor | ⏳ PENDING | orchestrator-v2.ts |
| 4: OpenClaw Integration | ⏳ PENDING | Multiple |
| 5: Sugar Cube v2 | ⏳ PENDING | New folder |
| 6: Multi-Provider Wiring | ⏳ PENDING | .env config |
| 7: Stress Testing | ⏳ PENDING | tests/ |

---

## 📖 READ ORDER FOR EXTERNAL FRAMEWORKS:

1. `openclaw/AGENTS.md` - Architecture overview ✅
2. `openclaw/src/plugins/types.ts` - Plugin contracts
3. `claude-code` README + orchestration code
4. `ruflo` README + task distribution
5. `paperclip` README + agent lifecycle

After reading, document patterns in: `INTEGRATION_PATTERNS.md`
