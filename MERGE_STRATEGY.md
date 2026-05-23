# Sugar Cube + OpenClaw: Intelligent Merge Strategy
**Goal**: Merge all OpenClaw code into Sugar Cube without dual files, conflicting ownership, or code chaos.

---

## Phase 1: Architecture Analysis (MAPPING PHASE)

### Subsystem Ownership Matrix

| Subsystem | Sugar Cube Status | OpenClaw Status | Decision | Owner | Action |
|-----------|------------------|-----------------|----------|-------|--------|
| **Runtime** | `runtime.ts` (system init) | `runtime.ts` (output env) | Different scope | Sugar Cube | Merge: SC runtime calls OC runtime for output/logging |
| **Entry Point** | `cli.ts` | `index.ts` + `entry.ts` | OC more complete | OpenClaw | Adopt OC's entry.ts, retire SC cli.ts |
| **Config** | None (ad-hoc) | `config/config.ts` + io.js | OC production-ready | OpenClaw | Adopt OC config system entirely |
| **Sessions** | `memory/` (custom) | `sessions/` (rich) | OC more complete | OpenClaw + SC Memory | Sessions in OC, SC memory for semantic storage |
| **Gateway** | None | `gateway/` (full) | OC exclusive | OpenClaw | Adopt OC gateway, wire into SC orchestrator |
| **Channels** | None | `channels/` (rich) | OC exclusive | OpenClaw | Adopt OC channel system |
| **Plugins** | None | `plugins/` (rich) | OC exclusive | OpenClaw | Adopt OC plugin system |
| **Auth/Credentials** | `security/` (basic) | `auth/`, `credentials/` (rich) | OC more complete | OpenClaw | Adopt OC auth, keep SC security isolation layer |
| **Agents** | `agents/orchestrator.ts` (mock) | `agents/pi-embedded-runner/` (real) | OC more real | OpenClaw | Replace SC mock orchestrator with OC agent runner |
| **Tools** | `tools/` (basic) | `tools/` (advanced invoke) | OC more advanced | OpenClaw | Adopt OC tools, merge with SC tool registry |
| **Memory** | 10-layer architecture | `memory/` | SC more semantic, OC manages lifecycle | Both | SC: semantic storage. OC: lifecycle + decay. Integrate. |
| **MCP** | None | `mcp/` | OC exclusive | OpenClaw | Adopt OC MCP runtime |
| **Media/TTS** | None | `media/`, `tts/`, `image-generation/` | OC exclusive | OpenClaw | Adopt OC media features |
| **CLI Tooling** | Basic | `cli/`, `wizard/`, `terminal/` | OC more complete | OpenClaw | Adopt OC CLI infrastructure |
| **Infra** | Basic logging | `infra/` (rich diagnostics) | OC more complete | OpenClaw | Adopt OC infra: errors, restart-trace, diagnostics |
| **Process/Exec** | Basic | `process/exec.js` (production) | OC more robust | OpenClaw | Adopt OC exec wrapper |

---

## Phase 2: Consolidation Plan (WHAT TO MERGE/DELETE)

### Files to KEEP (Sugar Cube Core - Preserve)
- `sugar-cube/src/security/` - hand-written security isolation
- `sugar-cube/src/memory/` - 10-layer semantic memory (integrate with OC session lifecycle)
- `sugar-cube/src/agents/orchestrator.ts` - refactor to use OC's pi-embedded-runner instead
- `sugar-cube/src/terminal-engine/` - keep if unique to SC
- `sugar-cube/src/execution/` - keep SC's execution layer

### Directories to DELETE (Already Covered by OpenClaw)
- `sugar-cube/src/openclaw_gateway/` - merge back into the unified `gateway/` from OpenClaw
- `sugar-cube/src/cli.ts` - replace with OpenClaw's `entry.ts`
- `sugar-cube/src/config/` - if empty/basic, delete; adopt OpenClaw's `config/`

### Directories to ADOPT (From OpenClaw into `sugar-cube/src/`)
1. `config/` - load config from JSON, env overrides, runtime snapshots
2. `gateway/` - WebSocket + HTTP server, auth, OpenAI compat
3. `channels/` - messaging channel plugins
4. `plugins/` - plugin discovery, activation, runtime
5. `agents/pi-embedded-runner/` - real agent execution (replaces mock orchestrator)
6. `auth/`, `credentials/` - auth resolution, token handling
7. `sessions/` - lifecycle, persistence, compaction
8. `tools/` - tool probing, invocation, policies
9. `mcp/` - Model Context Protocol runtime
10. `infra/` - errors, diagnostics, restart-trace, paths
11. `media/`, `tts/`, `image-generation/` - media features
12. `cli/`, `wizard/`, `terminal/` - CLI tooling
13. `hooks/` - gateway hooks system
14. `auto-reply/` - reply templating
15. `process/` - exec wrapper
16. `logging/` - subsystem logging
17. `secrets/` - runtime secrets management
18. `daemon/`, `cron/`, `task/` - background jobs
19. `web/`, `web-fetch/`, `web-search/` - web utilities

### Files to CONSOLIDATE (Decide Ownership)
- `runtime.ts`: 
  - Sugar Cube's `initializeSugarCube()` = main system startup
  - OpenClaw's `RuntimeEnv` = output/logging infrastructure
  - **Merge**: SC runtime.ts calls OC RuntimeEnv helpers
  - **Result**: One unified runtime.ts that inits SC + OC together

- `index.ts`:
  - Sugar Cube's `index.ts` (if exists) = library exports
  - OpenClaw's `index.ts` = CLI entry + library exports
  - **Merge**: Adopt OC's index.ts, add SC exports
  - **Result**: One index.ts that exports both SC + OC APIs

- `package.json`:
  - SC's deps: pg, redis, ws, fastify, commander, dotenv
  - OC's deps: @earendil-works, chalk, chokidar, zod, typebox, vitest, ...
  - **Merge**: Union both dependency sets
  - **Result**: One package.json with all required packages

---

## Phase 3: Integration Points (HOW TO WIRE THEM)

### Sugar Cube Runtime → OpenClaw Gateway
```
initializeSugarCube()
  ├── Initialize PostgreSQL, Redis, Memory (SC)
  ├── Initialize Orchestrator → replaced with OC AgentRunner
  ├── Initialize Adapters (SC)
  └── startGatewayServer() 
      ├── Load gateway config (OC)
      ├── Bootstrap plugins (OC)
      ├── Start WebSocket + HTTP (OC)
      └── Expose gateway methods that call SC orchestrator
```

### Sugar Cube Memory + OpenClaw Sessions
```
SC Memory (10-layer semantic)
  ↓ stores to
PostgreSQL via OC Session Lifecycle
  ↓ persists
OC Session Store + Compaction
  ↓ uses
SC Memory Manager for retrieval
```

### Sugar Cube Orchestrator → OpenClaw Agent Runner
```
Old SC Orchestrator (mock)
  → delete
OC pi-embedded-runner (real execution)
  ← adopt
Wrapped by SC execution layer (real + mock detection)
```

---

## Phase 4: Execution Order (MERGE STEPS)

1. **Prepare Package.json**
   - Merge dependencies from openclaw/package.json
   - Install packages
   - Update tsconfig.json to accept OC modules

2. **Adopt OpenClaw Core Subsystems**
   - Copy config/, gateway/, channels/, plugins/, agents/, auth/, sessions/
   - Remove openclaw_gateway/ folder
   - Update import paths to reflect new structure

3. **Consolidate Runtime**
   - Merge OC RuntimeEnv helpers into SC runtime.ts
   - Ensure SC system init happens first
   - Add gateway startup to SC runtime

4. **Consolidate Entry Points**
   - Adopt OC's entry.ts
   - Update to call initializeSugarCube() after config load
   - Wire CLI commands through SC orchestrator

5. **Replace Overlapping Systems**
   - Replace SC agents/orchestrator.ts with wrapper around OC pi-embedded-runner
   - Adopt OC auth/sessions
   - Integrate OC tools with SC tool registry

6. **Validate & Test**
   - Run tsc -p sugar-cube/tsconfig.json
   - Smoke test: gateway startup
   - Smoke test: session management
   - Smoke test: message flow through channels

---

## Phase 5: Conflict Resolution Rules (IF CHAOS OCCURS)

**Rule 1: System Init Ownership**
- SC owns: database init, cache init, memory init
- OC owns: config load, gateway init, plugin load
- Resolution: SC calls OC for config before SC init

**Rule 2: Message/Session Ownership**
- OC owns: sessions, message persistence, chat history
- SC owns: semantic memory, execution state
- Resolution: OC persists, SC enhances with semantics

**Rule 3: Authentication**
- OC owns: token resolution, auth policies
- SC owns: security isolation, audit
- Resolution: OC auth → SC audit trail

**Rule 4: Tool Invocation**
- OC owns: tool discovery, hooks, invocation protocol
- SC owns: real execution detection, mock prevention
- Resolution: OC invokes → SC validates → execute

**Rule 5: Agent Execution**
- OC owns: pi-embedded-runner, subagent spawn
- SC owns: execution tracing, failure detection
- Resolution: OC executor → SC tracer wraps it

---

## Success Criteria

✅ **No dual files or folders** - every subsystem owned by one authority  
✅ **No circular dependencies** - SC core → OC features (unidirectional)  
✅ **Single runtime.ts** - not two separate initialization paths  
✅ **Single entry point** - not openclaw_gateway/ folder + runtime.ts competing  
✅ **Compile without errors** - tsc -p sugar-cube/tsconfig.json passes  
✅ **Gateway starts** - startGatewayServer() runs alongside SC system init  
✅ **No code duplication** - each subsystem exists once, clearly owned  

---

## Next Steps

1. Review this strategy with user
2. Execute Phase 1-2 immediately (copy OC dirs, consolidate runtime)
3. Validate compile
4. Test integration end-to-end
5. Document final merge in FINAL_DELIVERY_CHECKLIST.md
