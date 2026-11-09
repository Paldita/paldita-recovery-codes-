<div align="center">

# Paldita

### Terminal-First AI Coding Agent — Two-Engine Architecture

<sub>Formerly <strong>Sugar Cube</strong> · <code>@sugarcube/core</code></sub>

<br/>

[![Status](https://img.shields.io/badge/Status-fucking not working -orange?style=for-the-badge)](#known-limitations)
[![Version](https://img.shields.io/badge/Version-2026.1.0-blue?style=for-the-badge)](#overview)
[![License](https://img.shields.io/badge/License-UNLICENSED-red?style=for-the-badge)](#license)
[![Confidentiality](https://img.shields.io/badge/Confidentiality-Internal%20%2F%20Licensed%20Only-critical?style=for-the-badge)](#confidentiality-notice)

[![TypeScript](https://img.shields.io/badge/-TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](#technology-stack--dependencies)
[![Go](https://img.shields.io/badge/-Go-00ADD8?style=flat-square&logo=go&logoColor=white)](#technology-stack--dependencies)
[![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=flat-square&logo=node.js&logoColor=white)](#configuration--environment)
[![Fastify](https://img.shields.io/badge/-Fastify-000000?style=flat-square&logo=fastify&logoColor=white)](#architecture-overview)
[![PostgreSQL](https://img.shields.io/badge/-PostgreSQL%2016-4169E1?style=flat-square&logo=postgresql&logoColor=white)](#database-layer)
[![Redis](https://img.shields.io/badge/-Redis%207-DC382D?style=flat-square&logo=redis&logoColor=white)](#database-layer)
[![Docker](https://img.shields.io/badge/-Docker-2496ED?style=flat-square&logo=docker&logoColor=white)](#deployment)
[![Kubernetes](https://img.shields.io/badge/-Kubernetes-326CE5?style=flat-square&logo=kubernetes&logoColor=white)](#deployment)
[![Ollama](https://img.shields.io/badge/-Ollama-000000?style=flat-square&logo=ollama&logoColor=white)](#provider-abstraction)
[![Vitest](https://img.shields.io/badge/-Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white)](#testing-strategy)

**Tags:** `ai-coding-agent` `terminal-agent` `two-engine-architecture` `fastify` `golang` `websocket` `hmac-signed` `local-inference` `ollama` `fuel-metering` `multi-agent-orchestration` `sandboxed-execution` `enterprise-internal` `proprietary`

</div>

---

> **Confidential — Internal / Licensed Use Only**
>
> This repository is private, proprietary, commercial software. It is not open source and is not distributed under any public license (MIT, Apache, GPL, or otherwise). All rights are reserved by the copyright holder. Handling of this document and the underlying source should follow your organization's confidential-data policy.

## At a Glance

| Field | Value |
|---|---|
| **Status** | Pre-production / active hardening (Foundation Freeze not yet declared — see [Known Limitations](#known-limitations)) |
| **Version** | `2026.1.0` (per `index.ts`), package version `0.1.0` (per `package.json`) |
| **Former name** | Sugar Cube |
| **License** | UNLICENSED (proprietary) |
| **Copyright** | © 2026 Eishit Nigam. All Rights Reserved. |
| **Repository visibility** | Private |

> This README is generated from a static analysis of a Repomix-packed snapshot of the repository (`repomix-output.xml`, 330 tracked paths in the analyzed subset, ~1.19 MB packed). The snapshot explicitly excludes an `openclaw_apps` directory and anything matched by `.gitignore`, so this document describes what is verifiably present in the analyzed subset — not the full working tree that may exist on disk.

---

## Table of Contents

| | | |
|---|---|---|
| 1. [Overview](#overview) | 10. [Security Architecture](#security-architecture) | 19. [Deployment](#deployment) |
| 2. [Architecture Overview](#architecture-overview) | 11. [Database Layer](#database-layer) | 20. [Observability](#observability) |
| 3. [Repository Layout](#repository-layout) | 12. [Payments & Monetization](#payments--monetization) | 21. [Technology Stack & Dependencies](#technology-stack--dependencies) |
| 4. [Subsystem Reference](#subsystem-reference) | 13. [Terminal Engine & Cyber Tooling](#terminal-engine--cyber-tooling) | 22. [Repository Statistics](#repository-statistics) |
| 5. [Memory Architecture](#memory-architecture) | 14. [Reverse-Engineering / Tool Adapters](#reverse-engineering--tool-adapters) | 23. [Known Limitations](#known-limitations) |
| 6. [Orchestration & Execution Layer](#orchestration--execution-layer) | 15. [Configuration & Environment](#configuration--environment) | 24. [Roadmap](#roadmap) |
| 7. [Provider Abstraction](#provider-abstraction) | 16. [Developer Workflow](#developer-workflow) | 25. [Confidentiality Notice](#confidentiality-notice) |
| 8. [Agent Runtime](#agent-runtime) | 17. [Testing Strategy](#testing-strategy) | 26. [License](#license) |
| 9. [Plugin System & Marketplace](#plugin-system--marketplace) | 18. [CI/CD](#cicd) | |

---

## Overview

### Executive Summary

Paldita (internally still named **Sugar Cube** throughout the majority of the source tree, module names, and package identifiers — `@sugarcube/core`) is a terminal-first AI coding agent. It is built as a **two-engine system**: a TypeScript/Fastify **Main Engine** intended to run centrally (documented as targeting Oracle Cloud, Mumbai), and a Go-based **Secondary Engine** intended to run locally on the end user's machine. The two communicate over a WebSocket channel that is HMAC-SHA256 signed at the frame level.

The core proposition, as expressed by the in-repo product configuration (`config.ts`) and README, is that AI inference and code execution happen locally (via Ollama) while the Main Engine is restricted to account, billing, and coordination concerns and is designed to never execute user code or run AI inference itself.

### Design Philosophy

The in-repo configuration encodes several explicit constraints that recur throughout the security and networking code:

- **Main Engine never runs AI models and never touches user source code.**
- **Secondary Engine is local-first**: local inference via Ollama, local sandboxed execution.
- **All inter-engine traffic is HMAC-signed** (`security/instruction.ts`, `security/hmac-verify.ts`) with a 30-second replay window enforced via nonce tracking.
- **WebSocket/local services bind to `127.0.0.1` only**, never `0.0.0.0`.
- **Fuel is a metered virtual-currency abstraction** for AI usage, settled with PostgreSQL `SELECT FOR UPDATE`-style atomic transactions and idempotency keys (`fuel/`, `orchestration/scheduler/fuel.ts`).

### Key Capabilities (as implemented in source)

The following is derived from actual exported modules, not marketing copy:

- Interactive terminal AI coding agent flow (`terminal-engine/`, Go `secondary-engine/`)
- Fuel-metered execution budget system (`fuel/`)
- Sandboxed "Ghost Workspace" for isolating AI-proposed changes (`ghost-workspace/`)
- Local AI provider integration via Ollama (`providers/opia/`)
- Multi-provider AI backend abstraction with Ollama, OpenAI, Anthropic/Claude, HuggingFace, and OpenClaw-style targets (`execution/providers.ts`)
- Self-healing subsystem with a Go-side health checker (`self-healing/`, `secondary-engine/selfhealing/health.go`)
- Tool marketplace with static-analysis-based security scoring (`marketplace/sugarhub/`)
- Git platform integration with AI-assisted commit messages (`git/sugargit/`)
- Razorpay-based payments with IP-based geo-routing and currency detection (`payments/`)
- Cyber/threat-intelligence terminal commands wrapping OTX, VirusTotal, Sigma, MITRE ATT&CK, ANY.RUN, Zeek, and Splunk (`terminal-engine/cyber.ts`)
- Reverse-engineering tool adapters for Ghidra, radare2, YARA, and OTX (`tools/adapters/`, `adapters/`)
- A multi-layer, multi-file memory subsystem (10 persisted memory-layer files observed under `.runtime-memory/`, plus a parallel implementation under `memory/` and `src/memory/`)
- An orchestration runtime covering agent topology, governance/permissions, fuel scheduling, and distributed tracing (`orchestration/`)
- Multi-agent execution runtime with strict state-machine enforcement and anti-mock-completion validation (`execution/`, `agents/`)

---

## Architecture Overview

### Two-Engine Design

The system is explicitly documented (in `README.md` and `config.ts`) as a two-process architecture:

```
┌───────────────────────────────────────────────────────┐
│ MAIN ENGINE  (TypeScript / Fastify)                    │
│ Node.js 20, binds 127.0.0.1, target: Oracle Cloud       │
│                                                          │
│  Secret Gate → Auth (JWT) → Fuel → Payments → SugarHub  │
│  → SugarGit → Geo-routing → Web dashboard → Alerts       │
│  Datastores: PostgreSQL 16, Redis 7                     │
└───────────────────────────────────────────────────────┘
                    ↕  WebSocket, HMAC-SHA256 signed frames
┌───────────────────────────────────────────────────────┐
│ SECONDARY ENGINE  (Go)                                  │
│ Runs on end-user machine                                │
│                                                          │
│  Terminal UI (Bubble Tea) → LSP / file edit / bash      │
│  → Ollama local inference → Ghost Workspace sandbox      │
│  → Self-healing health checks → Device binding            │
└───────────────────────────────────────────────────────┘
```

### Monorepo Structure

The analyzed snapshot actually contains **two separate `package.json` manifests**, indicating this is (or was) a monorepo combining at least two Node projects:

1. **`openclaw-sugar-orchestrator`** (`0.1.0`) — a slim orchestrator package (`package.json` at repo root) with LangChain/LangGraph dependencies (`@langchain/anthropic`, `@langchain/langgraph`, `@langchain/openai`), Express/Fastify, `pg`, `redis`, and geo-IP libraries. Its scripts (`build`, `server`, `dev`, `demo`) suggest this package wraps or fronts a LangGraph-based orchestration demo separate from the main `@sugarcube/core` package.
2. **`@sugarcube/core`** (`0.1.0`) — the primary library, described in its own manifest as a "Terminal-First AI Coding Agent (Core Library)." It exposes a large `exports` map (subpath exports for `security`, `fuel`, `providers/opia`, `ghost-workspace`, `self-healing`, `marketplace`, `git`, `payments`, `terminal`, `terminal/cyber`, `memory`, `memory/adapters`, `memory/scheduler`), indicating this package is designed to be consumed as a modular SDK, not just an application entry point.

Both manifests declare `"license": "UNLICENSED"`.

There is also a **duplicated module tree**: several subsystems exist twice, once at repository root (`memory/`, `orchestration/`, `security/`) and once under `src/` (`src/memory/`, `src/orchestration/`, `src/security/`), with the `src/` copies additionally containing compiled `.js`/`.d.ts.map` artifacts for the orchestration submodules. This duplication is flagged explicitly in the repository's own audit reports (see [Known Limitations](#known-limitations)) as an area requiring reconciliation.

### Execution Flow (as implemented)

Based on `main-engine.ts`, `runtime.ts`, and `security/secret-gate.ts`, a request into the Main Engine passes through this pipeline:

1. **Secret Gate** (`security/secret-gate.ts`) — the first Fastify hook. Runs, in order: IP whitelist/geofence check → JWT session verification → rate-limit check (documented as 100 requests/minute/user-or-IP) → HMAC signature verification. Health and metrics endpoints are explicitly exempted.
2. **Runtime bootstrap** (`runtime.ts`) — initializes the PostgreSQL pool, Redis client, the memory system (`createMemorySystem`), the `MemoryLifecycleScheduler`, and the `AgentOrchestrator`, and registers shutdown handlers and required-secret validation via `operations/production-foundation.ts`.
3. **Orchestration runtime** (`orchestration/runtime.ts`) — ties together topology, governance, fuel, events, memory, and tracing for a given agent "team": creates a governance policy, allocates fuel to a leader agent, and creates/dispatches tasks after checking both governance permission and fuel availability.
4. **Execution layer** (`execution/`) — `RealExecutor` / `RealAgentWorker` enforce a strict `pending → running → succeeded|failed` state machine and route through `MockDetectionEngine`-style validation before a task can be marked successful (see `execution/engine.ts`, `execution/worker.ts`).

---

## Repository Layout

### Complete Top-Level Directory Structure (analyzed subset)

```
.
├── .eslintignore, .eslintrc.cjs        ESLint configuration
├── .github/workflows/ci.yml            GitHub Actions CI pipeline
├── .runtime-memory/                    Per-session persisted memory snapshots (10 files/session × N sessions)
├── .sugar/agent-checkpoint.json        Agent checkpoint state
├── adapters/                           External-system adapters (Ghidra, OTX, Godot, LangChain, LangGraph, OpenClaw, Paperclip, Ruflo, Claude Code)
├── agents/                             Agent orchestration, coordination, worker templates
├── db/                                 SQL migrations + bootstrap script
├── docker/main-engine.Dockerfile       Alternate/legacy Main Engine Dockerfile
├── Dockerfile                          Primary multi-stage Dockerfile
├── execution/                          Execution engine, planner, task router, worker, providers, lifecycle
├── frontend/                           Dashboard + mobile PWA configuration stubs
├── fuel/                               Fuel metering system (calculator, schema, middleware)
├── ghost-workspace/                    Sandboxed execution/proposal workspace
├── git/sugargit/                       AI-assisted Git platform integration
├── k6/stress-main-engine.js            Load-testing script (k6)
├── k8s/main-engine-deployment.yaml     Kubernetes Deployment/Service/HPA manifest
├── langchain/index.ts                  LangChain integration point
├── main-engine.ts                      Main Engine Fastify server entry point
├── marketplace/sugarhub/               Tool marketplace with security scoring
├── memory/                             Primary memory subsystem (layers, router, fusion, reranker, scheduler)
├── operations/production-foundation.ts Startup validation, health probes, shutdown handling
├── ops/monitoring/                     Prometheus, Grafana, Loki, alerting configuration
├── orchestration/                      Topology, governance, coordination, fuel scheduling, tracing
├── packages/core/                      Secondary ACP/agent-service/orchestrator package + stress test
├── payments/                           Razorpay integration, geo-pricing
├── plugins/                            Plugin loader + two bundled plugins (platform-core, ruflo-core)
├── prompts/system.ts                   System prompt construction
├── providers/                          AI provider abstraction (Opia/Ollama, OpenCode)
├── reports/audits/                     Self-produced audit reports and captured CI/test logs
├── scripts/                            Security scan, release validation, runtime validation, demo scripts
├── secondary-engine/                   Go-based local engine (Bubble Tea TUI, Ollama client, self-healing)
├── security/                           Hand-written security core (walls, HMAC, JWT, device binding)
├── self-healing/                       Error classification and recovery
├── src/                                Parallel/legacy copy of memory, orchestration, security, tools
├── terminal-engine/                    CLI theming/layout + cyber threat-intel commands
├── tests/                              Vitest test suite (18 files)
├── tools/adapters/                     Ghidra/radare2/YARA/OTX/Godot tool adapters (typed variant of adapters/)
├── types/                              Ambient type declarations
├── build.sh, setup.sh                  Shell bootstrap scripts
├── DEPLOYMENT_CHECKLIST.sh             Deployment checklist script
├── INTEGRATION_LEFTOVERS_REPORT.md     Record of a source-merger/cleanup pass
├── MISSING_PRODUCTION_INPUTS.txt       Checklist of required external API keys/paths
├── README.md                           In-repo product README (Sugar Cube branding)
├── package.json                        @sugarcube/core manifest
└── tsconfig.json                       TypeScript configuration
```

### Root-Level Standalone Memory Files

A set of top-level `*.json` files — `abstraction-memory.json`, `claude-memory.json`, `claude-session-memory.json`, `episodic-memory.json`, `execution-memory.json`, `failurePattern-memory.json`, `hindsight-memory.json`, `local-postgres-fallback-memory.json`, `openclaw-memory.json`, `procedural-memory.json`, `session-memory.json`, `toolState-memory.json`, `world-state-memory.json` — mirror the structure found under `.runtime-memory/<session-id>/`. These appear to be either shared/aggregate memory state or artifacts committed during a development/test session rather than intentional repository content. Their presence in version control is worth a deliberate decision (commit intentionally with `.gitignore` carve-outs, or purge and gitignore).

---

## Subsystem Reference

| Subsystem | Path | Primary Language | Role |
|---|---|---|---|
| Main Engine | `main-engine.ts`, `runtime.ts` | TypeScript (Fastify) | Central HTTP/WS server, account & billing coordination |
| Secondary Engine | `secondary-engine/` | Go | Local terminal agent, runs on end-user hardware |
| Security Core | `security/` | TypeScript | HMAC signing, JWT sessions, device binding, security walls |
| Memory System | `memory/`, `src/memory/` | TypeScript | Multi-layer agent memory (10 layers) |
| Orchestration | `orchestration/` | TypeScript | Topology, governance, fuel scheduling, tracing |
| Execution Engine | `execution/` | TypeScript | Task planning, routing, worker execution, state machine |
| Agents | `agents/`, `packages/core/agent/` | TypeScript | Agent orchestrator, worker pool, coordination |
| Providers | `providers/`, `execution/providers.ts` | TypeScript | Ollama/OpenAI/Anthropic/HuggingFace abstraction |
| Fuel System | `fuel/` | TypeScript + SQL | Metered credit system, atomic PostgreSQL transactions |
| Ghost Workspace | `ghost-workspace/` | TypeScript | Sandboxed diff-review workspace |
| Self-Healing | `self-healing/`, `secondary-engine/selfhealing/` | TypeScript + Go | Error classification, health checks |
| Marketplace (SugarHub) | `marketplace/sugarhub/` | TypeScript | Tool submission, static-analysis scoring |
| Git (SugarGit) | `git/sugargit/` | TypeScript | AI-assisted commits, code review types |
| Payments | `payments/` | TypeScript | Razorpay + IP geo-pricing |
| Terminal Engine | `terminal-engine/` | TypeScript | CLI theming, cyber threat-intel commands |
| Plugins | `plugins/` | TypeScript | Plugin discovery/loading, two bundled plugins |
| Tool Adapters | `tools/adapters/`, `adapters/` | TypeScript | Ghidra, radare2, YARA, OTX, Godot integrations |
| Database | `db/` | SQL | PostgreSQL schema and migrations |
| Operations | `operations/`, `ops/` | TypeScript + YAML | Startup validation, Prometheus/Grafana/Loki config |

---

## Memory Architecture

The memory subsystem is the largest single subsystem in the repository by file count (27 files under `memory/`, plus a near-duplicate set under `src/memory/`).

### Layered Design

`memory/enhanced_manager.ts` documents itself as a **"Claude Code-inspired 7-layer architecture."** Separately, the persisted `.runtime-memory/<session>/` directories each contain exactly the following 9–10 files per session, indicating the layers actually persisted at runtime:

- `abstraction-memory.json`
- `episodic-memory.json`
- `execution-memory.json`
- `failurePattern-memory.json`
- `hindsight-memory.json`
- `local-postgres-fallback-memory.json`
- `procedural-memory.json`
- `session-memory.json` (present in some but not all session snapshots)
- `toolState-memory.json`
- `world-state-memory.json`

Corresponding layer implementations exist under `memory/layers/`: `abstraction.ts`, `episodic.ts` / `episodic-advanced.ts`, `failure_pattern.ts`, `hindsight.ts`, `langmem.ts`, `mem_palace.ts`, `mem0.ts`, `procedural.ts` / `procedural-advanced.ts` — more layer implementations than are actively persisted per session, suggesting some layers (`langmem`, `mem_palace`, `mem0`) are either optional integrations, experimental, or not yet wired into the default session lifecycle.

### Core Components

- **`MemoryRouter`** (`memory/core/router.ts`) — the single point through which all layer access must flow. Its own header comment states: *"STRICT: No direct layer-to-layer communication. All routing goes through this router."* It fans a `store()` call out to every applicable layer (each layer independently decides whether to persist the input), collects signals from each layer, and emits them onto a shared signal bus. `retrieve()` queries all layers and merges results, applying a per-layer weight to the score before sorting.
- **`MemoryRegistry`** (`memory/core/registry.ts`) — central layer registration, keeps layers sorted by weight, and de-duplicates registrations.
- **`FusionEngine`** (`memory/fusion.ts`) — deduplicates and merges memory entries returned from multiple layers using a content-derived dedup key, keeping the higher-scored entry on conflict.
- **`Reranker`** (`memory/reranker.ts`) — applies dynamic scoring on top of fusion: boosts for exact query match, word overlap, and recency; penalties derived from tracked failure patterns; and a final layer-weight multiplier.
- **`ContextBuilder`** (`memory/context_builder.ts`) — combines fused/reranked memory output with the current input into a token-budgeted context string (fusion → optional rerank → section assembly → token-limit enforcement via a rough 4-characters-per-token estimate).
- **`MemoryLifecycleScheduler`** (`memory/scheduler.ts`) — a timer-driven background process running four independent cycles: **decay** (reduces scores of old memories), **consolidate** (merges similar memories), **archive** (moves inactive memories to an archived state), and **prune** (deletes very old, low-scoring memories).
- **`EnhancedMemoryManager`** (`memory/enhanced_manager.ts`) — an `EventEmitter`-based manager layered on top of the above, adding capacity-based eviction, staleness warnings, and an "AI-powered search" path that — per its own inline comment — is currently a simplified text/semantic-expansion match rather than a true embedding-based vector search ("Simplified AI search — in real implementation, use embeddings and vector search").
- **Session memory** (`memory/session-memory.ts`, exported as `storeSessionMemory` / `querySessionMemory` / `compactSessionMemory` from `memory/index.ts`) — a typed, per-session memory channel distinct from the long-lived layered memory.
- **`syncNativeMemory`** (`memory/index.ts`) — discovers and syncs `.md` files from configurable filesystem paths into the semantic memory layer, with token-aware chunking; described in-line as consolidating prior "OpenClaw" file-discovery behavior into the unified system.

### Storage Backends

`memory/vector-adapter.ts` and the `local-postgres-fallback-memory.json` layer name indicate the memory system supports a vector-store-backed layer with a PostgreSQL fallback path when a dedicated vector store (the `sqlite-vec` optional dependency suggests SQLite-vector as one candidate) is unavailable.

---

## Orchestration & Execution Layer

### Orchestration Runtime

`orchestration/index.ts` is the composition root, exporting `OrchestrationRuntime`, `TopologyManager`, `GovernanceEngine`, `EventBus`, `FuelScheduler`, and `TraceCollector` behind a `createOrchestrationRuntime()` factory.

- **`TopologyManager`** (`orchestration/topology/manager.ts`, 555 lines — the largest single file in the orchestration subsystem) — self-described as "Ruflo-inspired," supports `hierarchical | mesh | hybrid | flat` team topologies, consensus protocols, cross-repository coordination, and delegation. Registers a team leader as an agent node on team creation.
- **`GovernanceEngine`** (`orchestration/governance/engine.ts`) — per-agent runtime permissions: blocked-tool lists, optional allow-list whitelisting, filesystem scope restriction, and network-access restriction, checked via `checkPermission`.
- **`FuelScheduler`** (`orchestration/scheduler/fuel.ts`) — a second, orchestration-layer fuel allocator (distinct from `fuel/calculator.ts`) that reserves fuel for a pending task and commits/releases it based on task outcome, explicitly described as integrating with "the existing fuel system in Sugar Cube."
- **`OrchestrationCoordinator`** (`orchestration/coordinator.ts`) — described as "Integrated from Legacy," an `EventEmitter`-based coordinator for leader election, heartbeat monitoring, and distributed consensus across agent nodes.
- **`OrchestrationRuntime`** (`orchestration/runtime.ts`, 319 lines) — the top-level composition: initializes a team (creates governance policy, allocates fuel to the leader), and creates tasks by checking governance permission and fuel availability before assignment.
- **Protocol layer** (`orchestration/protocol.ts`) — a small, typed message envelope (`task.created | task.step | task.result | task.error`) plus a helper to convert an `ExecutionTrace` into a message sequence — the wire format between orchestration and execution.

### Execution Engine

- **`RealExecutor`** (`execution/engine.ts`) — an abstract base class whose file header states its intent explicitly: *"Executes actual logic, not simulations... State transitions are enforced, not assumed."* Defines the `pending → running → succeeded | failed` `TaskState` and enforces valid transitions.
- **`RealAgentWorker`** (`execution/worker.ts`) — wraps `RealExecutor`, and per its header, validates through a `MockDetectionEngine` before a task can be marked successful — i.e., the runtime has a built-in guard against agents self-reporting fabricated/simulated success.
- **`TaskRouter`** (`execution/task-router.ts`) — priority-aware (`low | normal | high | critical`) task-to-agent assignment.
- **`AIProvider`** (`execution/providers.ts`, 461 lines) — an abstract multi-provider interface with a typed `AIProviderType` enum covering Ollama (local), OpenAI, Claude (Anthropic), open-source/HuggingFace models, and OpenClaw-style custom agent frameworks.
- **`AgentLifecycleManager`** (`execution/lifecycle.ts`) — tracks agent lifecycle state and produces lifecycle snapshots, referenced by the audit reports as the merge point for cost/budget tracking concepts absorbed from an external "Paperclip" pattern.
- Additional modules present but not deeply excerpted in this document: `execution/cost-tracker.ts`, `execution/mock-detection.ts`, `execution/validator.ts`, `execution/reporting.ts`, `execution/planner.ts` (builds a plan, checking memory for relevant prior patterns before adding a recall step), `execution/executor.ts`.

### Origin Notes (from `INTEGRATION_LEFTOVERS_REPORT.md`)

The repository's own integration report documents that this execution/orchestration layer is the product of merging patterns from several external/legacy sources, then deleting the raw source trees:

- **"Claude Code" patterns** → system-prompt precedence (`prompts/system.ts`), worker execution via `AIModelExecutor`/`WorkerPool`/mock detection/execution reports, and shell-command risk checks (`security/command-safety.ts`).
- **"OpenClaw" patterns** → environment-driven provider fallback (`execution/providers.ts`), typed execution messages (`orchestration/protocol.ts`); the existing adapter registry remains the boundary for OpenClaw memory sync/search.
- **"Ruflo" patterns** → dependency- and priority-aware task ordering/agent selection (`execution/task-router.ts`), agent state/heartbeat/metrics folded into `execution/lifecycle.ts`.
- **"Paperclip" patterns** → lifecycle accounting and cost/budget tracking (`execution/lifecycle.ts`, `execution/cost-tracker.ts`).

The report states the raw `claude-code`, `paperclip`, and `ruflo` source archives were deleted after absorption, leaving only thin adapters (`adapters/claude-code.ts`, `adapters/paperclip.ts`, `adapters/ruflo.ts`). It also flags unresolved items: an `openclaw/` tree deleted in the same pass, an unmerged `clawcode clone/` and `loophole editor clone/`, and root-level planning documents (`SYSTEM_MERGER_ANALYSIS.md`, `INTEGRATION_BLUEPRINT.md`, `INTEGRATION_PATTERNS.md`) not present in this analyzed subset but referenced as pending cleanup.

---

## Provider Abstraction

Two parallel provider layers exist:

1. **`execution/providers.ts`** — the general-purpose `AIProvider` abstract class and `AIProviderType` enum (Ollama, OpenAI, Claude, open-source/HuggingFace, OpenClaw).
2. **`providers/opia/`** — the product-specific "Opia AI" local-inference layer wrapping Ollama, exporting `ModelSize`, `GenerationRequest`, and `GenerationResponse` types (`providers/opia/index.ts`). The in-repo README documents five Opia model tiers with associated fuel costs: Fast (1 fuel), Smart (5), Deep (15), Voice (2/minute), Vision (10/image).

`providers/opencode/index.ts` additionally exposes a `createOpencodeClient()` factory, suggesting an integration point with an "OpenCode"-branded external or forked tool/service, separate from the OpenAI/Ollama/Anthropic providers above.

---

## Agent Runtime

- **`AgentOrchestrator`** (`agents/orchestrator.ts`, 698 lines — the largest TypeScript file in the analyzed subset) — coordinates `WorkerAgent` instances. Each worker reserves fuel before running a task and releases it on failure; inline comments note that a failed fuel-release is treated as non-fatal ("Release transaction failed... keep original execution error") and that lifecycle state is checked before overwriting an already-failed/archived record. Its `runTask` loop retrieves relevant semantic memory, invokes the model, and stores the result back into memory scoped by user — explicitly noted as consolidating what were previously separate `OpenClawMemoryAdapter` and `ClaudeMemoryAdapter` implementations into the core memory system.
- **`AgentPoolCoordinator`** (`agents/coordination.ts`) — a generic, typed worker-pool coordinator (`AgentPoolTask<T>`) with status reporting.
- **`createSugarCubeAgent`** (`agents/sugarcube-agent.ts`) — a thin factory tying a user ID and optional PostgreSQL pool into an agent instance.
- **`packages/core/`** contains a second, apparently earlier or parallel implementation: `acp.ts` (Agent Client Protocol integration — the `@agentclientprotocol/sdk` dependency in `package.json` corroborates this), `agent/orchestrator.ts`, and `agents-service.ts`, plus a dedicated stress-test script (`packages/core/tests/stress-orchestrator.ts`) that is invoked directly from the CI workflow.

---

## Plugin System & Marketplace

### Plugin Loader

`plugins/loader.ts` defines `PluginManifest`, `PluginRegistrationContext`, and `LoadedPlugin` types, with `discoverPlugins()` scanning a root directory (default under `plugins/`) for manifest files and `loadPlugins()` performing discovery plus load. Directories without a manifest are silently skipped.

Two bundled plugins are present:

- `plugins/platform-core/` — manifest + `index.ts`.
- `plugins/ruflo-core/` — manifest + `index.ts`, presumably the plugin-ized form of the "Ruflo" patterns referenced in the integration leftovers report.

### SugarHub Marketplace

`marketplace/sugarhub/security.ts` documents an explicit tool-submission workflow:

1. Upload tool + metadata.
2. SHA-256 hash + HMAC signature verification.
3. Static-analysis scan (the file comment specifically calls out JSX/SQL-injection-style checks).
4. Mandatory permission declaration.
5. A numeric security score (0–100) is assigned.
6. Score bands: **< 60 → rejected**, **60–80 → warning badge**, **≥ 80 → verified badge**.
7. All third-party tools execute exclusively inside the Ghost Workspace sandbox.
8. No external URL fetching is permitted from marketplace tools.
9. Publishing flows through SugarGit.

`marketplace/sugarhub/index.ts` exports the associated `ToolMetadata` and `ToolScore` types.

---

## Security Architecture

[![Security](https://img.shields.io/badge/Security-Hand--Written%20Core-critical?style=flat-square&logo=shieldsdotio&logoColor=white)](#security-architecture)

Security is one of the most heavily documented subsystems in the repository — several files carry explicit `SECURITY: Pure TypeScript, zero AI assistance` headers, and the in-repo README labels five files as `[HAND-WRITTEN]` versus `[AI-ASSISTED]`, distinguishing the trust-critical core from integration glue.

### Threat Model / "Five Walls"

The in-repo README documents five independent, defense-in-depth layers. Cross-referencing against actual source:

1. **Binary compilation** — described as a distribution-time protection (PKG for Node.js, native Go binaries) rather than something enforced by any file in this analyzed subset; treat as a packaging/build-process control, not a source-level one.
2. **AES-256-GCM encryption at rest** for stored credentials, with the encryption key derived from the 6-factor device fingerprint. (No dedicated `crypto`/AES module was located as a standalone file in the analyzed subset; this is implemented as part of credential storage flows not individually excerpted here.)
3. **6-factor hardware device binding** (`security/device.ts`) — combines CPU model + core count, total RAM, primary MAC address, OS/platform/release, display resolution, and timezone offset into a single SHA-256 hash. Stored server-side in a `device_trust_cards` table with a `trust_score` starting at 10 that adjusts on successful auth or mismatch.
4. **HMAC-SHA256 signed instructions** (`security/instruction.ts`) — the file's own header calls it *"the trust anchor."* Every signed payload carries a 32-byte random nonce and a Unix-millisecond timestamp; the verifier rejects anything outside a 30-second window, and nonce+timestamp pairs are tracked (via Redis, per `security/hmac-verify.ts`) to prevent replay.
5. **OS sandboxing, filesystem walls, and network whitelisting** (`security/walls.ts`) — defines a `PROTECTED_FILES` list (`.env`, `.env.local`, `.git/config`, `~/.ssh`, `/etc/passwd`, `/etc/shadow`) and a `WHITELIST_HOSTS` set derived from a configurable security policy; exposes `lockoutIp` / `isIpLocked` backed by Redis with an in-memory fallback.

### Authentication & Sessions

`security/session.ts` (308 lines) implements JWT-based sessions with an explicit specification in its header comment:

- Access token: JWT, 15-minute expiry, RS256 (RSA private key signing).
- Refresh token: 32-byte random value, single-use.
- Refresh token store: Redis hash, tracking `used`, `issuedAt`, `expiresAt`.
- Revocation: Redis-backed blacklist of revoked token IDs.

### Request Gating

`security/secret-gate.ts` composes the above into a single Fastify pre-handler hook (`createSecretGate`), run as "Gate 1" in the request lifecycle: IP whitelist/geofence → JWT verification → 100 req/min rate limiting → HMAC signature check, with health/metrics endpoints exempted.

### Execution & Command Safety

- **`security/command-safety.ts`** — `analyzeCommandSafety()` classifies a shell command into an `allow | ask | block` behavior with structured findings.
- **`security/guards.ts`** (247 lines, marked as legacy code integrated from `root/src/security`) — `ExecutionGuard` (enforces `ExecutionLimits`), `FileAccessGuard` (enforces `FileAccessRules`), and `InputSanitizer`, composed via `createSecurityLayer()`.
- A parallel, apparently newer copy exists under `src/security/`: `execution.ts`, `file_access.ts`, `sanitizer.ts`, `index.ts` — overlapping in responsibility with `security/guards.ts` and warranting the same reconciliation flagged for the memory/orchestration duplication.

---

## Database Layer

[![PostgreSQL](https://img.shields.io/badge/-PostgreSQL%2016-4169E1?style=flat-square&logo=postgresql&logoColor=white)](#database-layer)
[![Redis](https://img.shields.io/badge/-Redis%207-DC382D?style=flat-square&logo=redis&logoColor=white)](#database-layer)
[![SQLite](https://img.shields.io/badge/-SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)](#database-layer)

### Schema

`db/migrations/001_init.sql` establishes the initial PostgreSQL schema. Tables identified:

| Table | Purpose |
|---|---|
| `payment_orders` | Razorpay order records: user, tier, amount, currency, status |
| `fuel_balances` | Per-user fuel balance |
| `fuel_transactions` | Reservation/commit/release records, unique `idempotency_key` |
| `fuel_audit_logs` | Append-only audit trail for fuel movements |
| `idempotency_keys` | Generic idempotency-key ledger |
| `device_trust_cards` | 6-factor device fingerprints + trust score |
| `security_events` | Generic security-event audit log (type, identifier, JSONB details) |

`fuel/schema.ts` additionally exports a `SUGAR_CUBE_SCHEMA` constant and a `setupSchema(pool)` function — a second, TypeScript-embedded schema-setup path that should be reconciled with `db/migrations/001_init.sql` to avoid drift (the master audit report separately flags "duplicate SQL migration numbering" as an open risk — see [Known Limitations](#known-limitations)).

### Runtime Data Stores

- **PostgreSQL 16** — primary relational store (fuel, payments, sessions, device trust, security events).
- **Redis 7** — session/refresh-token store, rate limiting, IP lockout, HMAC nonce tracking.
- **SQLite** (`better-sqlite3` dependency, plus `modernc.org/sqlite` referenced for the Go secondary engine) — local storage on the Secondary Engine.
- **Optional vector store** — `sqlite-vec` is an `optionalDependencies` entry in `@sugarcube/core`'s manifest, paired with `memory/vector-adapter.ts`.
- **`local-postgres-fallback-memory.json`** — a named memory layer specifically for degraded-mode operation when the primary store is unreachable.

---

## Payments & Monetization

[![Razorpay](https://img.shields.io/badge/-Razorpay-0C2451?style=flat-square&logo=razorpay&logoColor=white)](#payments--monetization)

`payments/razorpay.ts` (244 lines) implements Razorpay-based payments with IP-based geo-routing:

- `PRICING_TIERS` — a record of `PricingTier` definitions.
- `CountryCode` union: `IN | US | GB | DE | FR | AU | CA | JP | SG`.
- `CurrencyCode` union: `INR | USD | GBP | EUR`.
- `detectGeoLocation(ipAddress)` — uses `geoip-lite` plus ASN lookup (via `maxmind`) for VPN detection, per the file's header comment: India traffic is routed to INR/UPI, other supported countries to card-based USD/GBP/EUR, and VPN-detected traffic is blocked from the India pricing tier.

The in-repo README documents four commercial tiers (Student, Pro, Team, Enterprise) with associated fuel allotments and per-tier device limits, and a fuel top-up unit price — these are product/pricing decisions represented in configuration and documentation rather than a payments API contract, and should be verified against the live Razorpay integration before being treated as authoritative.

---

## Terminal Engine & Cyber Tooling

`terminal-engine/index.ts` exports theming/layout types (`TerminalTheme`, `TerminalLayout`) plus a guarded command-execution entry point, `run_in_terminal(command, options)`, which explicitly runs command input through sanitization and execution-limit guards before running.

`terminal-engine/cyber.ts` (433 lines) implements a threat-intelligence command surface:

- `CyberToolId` union: `otx | virustotal | sigma | mitre-attack | anyrun | zeek | splunk`.
- `detectIndicatorType()` classifies a value as `ip | domain | url | hash | cve | attack-technique | unknown`.
- `queryCyberTool()` / `investigateIndicator()` dispatch to the appropriate integration.
- `parseZeekLog()` parses Zeek network-telemetry log lines.

The in-repo README documents the associated CLI surface (`sc cyber list`, `sc cyber virustotal <hash>`, `sc cyber zeek <ip> --limit N`, `sc cyber splunk <query> --index <name>`, `sc cyber investigate <technique-id>`) and the required environment variables per integration (`OTX_API_KEY`, `VIRUSTOTAL_API_KEY`, `ANYRUN_API_KEY` / `ANYRUN_API_URL`, `ZEEK_LOG_DIR`, `SPLUNK_BASE_URL` / `SPLUNK_TOKEN` / `SPLUNK_INDEX`).

---

## Reverse-Engineering / Tool Adapters

Two parallel adapter directories exist — `adapters/` (mixed `.ts`/`.js`/`.d.ts`) and `tools/adapters/` (TypeScript-only, appears to be the newer/typed variant), both covering the same integration set:

- **Ghidra** — headless binary-analysis integration (`ghidra.ts`/`.js`/`.d.ts`). `MISSING_PRODUCTION_INPUTS.txt` specifies the required environment: `GHIDRA_RUN_PATH` (path to `analyzeHeadless`) and `GHIDRA_PROJ_DIR` (Ghidra project root), plus a Python/Jython runtime for Ghidra's scripting environment.
- **OTX (AlienVault Open Threat Exchange)** — indicator lookups (`otx.ts`/`.js`/`.d.ts`), requiring `OTX_API_KEY`; the documented endpoint pattern is `https://alienvault.com/{indicatorType}/{indicatorValue}/general` for IPv4, domain, and file-hash indicators.
- **radare2** (`radare2.ts`) — binary analysis, present only in the `tools/adapters/` variant.
- **YARA** (`yara.ts`) — signature-based malware/pattern matching, present only in the `tools/adapters/` variant.
- **Godot** — game-engine integration (`godot.ts`/`.js`/`.d.ts`), an outlier relative to the security/RE tooling above; its purpose is not further evidenced in the analyzed subset.
- **`adapters/factory.ts`** and **`tools/adapters/framework.ts`** — adapter construction/registration scaffolding shared across the above integrations.

`MISSING_PRODUCTION_INPUTS.txt` frames this entire surface as an **"OTX → Ghidra → Godot pipeline"** and enumerates host-level prerequisites (Node.js 20+, `psql` + DB network access, reachable Redis, best-effort Ollama health check, Ghidra headless binary + Jython-capable Python, optional Docker Compose) required before the pipeline is observable end-to-end. As of the analyzed snapshot, this checklist is *not* fully satisfied — treat the RE/cyber pipeline as **not production-ready** until each item in that file is provisioned and verified.

---

## Configuration & Environment

`config.ts` exports `SUGAR_CUBE_CONFIG`, a structured object covering product identity (name, version, founder, philosophy, parent company, subsidiaries: Opia AI, SugarHub, SugarGit) and per-engine configuration (Main Engine runtime/framework/datastores/feature list/binding policy).

`runtime.ts` defines the `SugarCubeConfig` interface consumed at startup, requiring: `nodeEnv`, `mainEnginePort`, `secondaryEnginePort`, `databaseUrl`, `redisUrl`, `jwtSecret`, `hmacSecret`, `razorpayKey`, `razorpaySecret`, `ollamaUrl`, and optional `connectionRetries` / `connectionTimeoutMs`. `operations/production-foundation.ts` provides `validateRequiredSecrets()`, which the master audit report confirms rejects weak/placeholder production secrets for JWT signing.

Additional environment variables required by specific integrations (see [Reverse-Engineering / Tool Adapters](#reverse-engineering--tool-adapters) and [Terminal Engine & Cyber Tooling](#terminal-engine--cyber-tooling)): `OTX_API_KEY`, `GHIDRA_RUN_PATH`, `GHIDRA_PROJ_DIR`, `VIRUSTOTAL_API_KEY`, `ANYRUN_API_KEY`, `ANYRUN_API_URL`, `ZEEK_LOG_DIR`, `SPLUNK_BASE_URL`, `SPLUNK_TOKEN`, `SPLUNK_INDEX`.

---

## Developer Workflow

### `@sugarcube/core` scripts (primary package)

| Script | Command | Purpose |
|---|---|---|
| `build` | `tsc -p tsconfig.json` | Compile TypeScript |
| `type-check` | `tsc --noEmit` | Type-check without emitting |
| `dev` | `tsc --watch` | Watch-mode compilation |
| `start` | `node dist/cli.js` | Run compiled CLI |
| `dev:cli` | `node --loader ts-node/esm cli.ts` | Run CLI from source |
| `test` | `vitest run tests --pool=threads` | Full test suite |
| `test:integration` | `vitest run tests/integration-merged.test.ts tests/production-foundation.test.ts --pool=threads` | Integration subset |
| `lint` | `eslint .` | Lint |
| `clean` | `rimraf dist` | Remove build output |
| `dev:stack:up` | `docker compose -f docker-compose.dev.yml up -d` | Local dependency stack (note: `docker-compose.dev.yml` was not present in the analyzed subset — verify it exists before relying on this script) |
| `db:bootstrap` | `tsx db/bootstrap.ts` | Initialize database |
| `security:scan` | `node scripts/security-scan.mjs` | Run security scan script |
| `release:validate` | `npm run build && node scripts/release-validate.mjs` | Pre-release validation |
| `ops:validate` | `npm run build && node scripts/runtime-validate.mjs` | Runtime/operational validation |
| `plugins:list` / `plugins:status` | `node --loader ts-node/esm cli-plugins.ts list\|status` | Plugin CLI |
| `ci` | `npm ci && npm run type-check && npm run test` | Full CI-equivalent local run |

### `openclaw-sugar-orchestrator` scripts (secondary package)

| Script | Command | Purpose |
|---|---|---|
| `build` | `tsc -p tsconfig.json` | Compile |
| `start` | `node dist/index.js` | Run compiled entry point |
| `server` | `node dist/server.js` | Run server entry point |
| `dev` | `npm run build && npm run server` | Build then serve |
| `test` | `vitest run` | Run tests |
| `demo` | `npx tsx scripts/demo.ts` | Run LangGraph orchestration demo |

### Shell Scripts

- `build.sh`, `setup.sh` — project bootstrap.
- `DEPLOYMENT_CHECKLIST.sh` — scripted deployment checklist.

---

## Testing Strategy

[![Vitest](https://img.shields.io/badge/-Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white)](#testing-strategy)

The analyzed subset contains **18 test files** under `tests/`, all Vitest-based:

```
tests/cyber.test.ts
tests/integration-merged.test.ts
tests/memory-layers.test.ts
tests/native-runtime-memory.test.ts
tests/plugin-loader.test.ts
tests/production-foundation.test.ts
tests/security-device.test.ts
tests/security-fuel.test.ts
tests/security-guards.test.ts
tests/security-instruction-local.test.ts
tests/security-instruction.test.ts
tests/security-session-local.test.ts
tests/security-session.test.ts
tests/security-walls.test.ts
tests/session-memory.test.ts
tests/session-security.test.ts
tests/smoke.test.ts
tests/vector-adapter.test.ts
```

Coverage by area, inferred from file naming: security (8 files — device binding, fuel, guards, instruction signing in both local and integration variants, session in both variants, walls), memory (3 files — layers, native runtime memory, session memory), plus dedicated files for cyber tooling, integration, plugin loading, production-foundation validation, and a general smoke test.

A separate stress test exists outside the `tests/` directory: `packages/core/tests/stress-orchestrator.ts`, invoked directly (not through Vitest) from the CI workflow.

The repository's own `reports/audits/master-foundation-audit.md` documents captured passing runs of `tests/session-security.test.ts` (1/1) and the integration suite (`tests/production-foundation.test.ts`: 4/4, `tests/integration-merged.test.ts`: 5/5), but also documents **non-deterministic failures** in other runs (a `pathe` module-resolution error blocking the integration suite from starting). Treat current test-suite health as **provisionally green but not yet proven deterministic** — see [Known Limitations](#known-limitations).

---

## CI/CD

[![GitHub Actions](https://img.shields.io/badge/-GitHub%20Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white)](#cicd)

`.github/workflows/ci.yml` defines a single `build` job on `ubuntu-latest`, triggered on push/PR to `main`/`master`:

1. Checkout (`actions/checkout@v4`)
2. Setup Node 18 (`actions/setup-node@v4`) — note this pins Node **18**, while `package.json` `devDependencies`/engine expectations elsewhere in the repo reference Node **20**; this mismatch should be resolved.
3. `npm ci`
4. `npm run lint --if-present`
5. `npm test --if-present`
6. `node packages/core/tests/stress-orchestrator.ts || true` (failure is explicitly non-blocking)
7. `docker build -f docker/main-engine.Dockerfile -t sugarcube/main-engine:ci .`

There is no separate deploy, security-scan, or release job in the analyzed CI configuration — `scripts/security-scan.mjs` and `scripts/release-validate.mjs` exist as npm scripts but are not currently invoked from the GitHub Actions workflow.

---

## Deployment

[![Docker](https://img.shields.io/badge/-Docker-2496ED?style=flat-square&logo=docker&logoColor=white)](#deployment)
[![Kubernetes](https://img.shields.io/badge/-Kubernetes-326CE5?style=flat-square&logo=kubernetes&logoColor=white)](#deployment)

### Containerization

Two Dockerfiles exist with materially different build strategies:

- **`Dockerfile`** (repository root) — multi-stage: `node:20-alpine` builder stage running `npm ci --include=dev` and `npm run build`, then a slim `node:20-alpine` runtime stage installing `curl` and `postgresql-client`, copying `node_modules`, `dist`, `package.json`, `ops`, and `db`. Declares a `HEALTHCHECK` against `http://localhost:9100/health/ready` and exposes port **9100**. Entry point: `node dist/runtime.js`.
- **`docker/main-engine.Dockerfile`** — a simpler single-stage `node:18-alpine` build running `npm ci --production`, exposing port **8080**, entry point `node dist/main-engine.js`. This is the Dockerfile actually referenced by the CI workflow.

These two images disagree on Node version (20 vs. 18), port (9100 vs. 8080), and entry point (`dist/runtime.js` vs. `dist/main-engine.js`). This is a concrete deployment-configuration inconsistency to resolve — pick one canonical image and deprecate the other, or document the intended difference (e.g., "full stack" vs. "main-engine-only" image) if the divergence is deliberate.

### Kubernetes

`k8s/main-engine-deployment.yaml` defines a `Deployment` (`sugarcube-main-engine`, 3 replicas, targeting `sugarcube/main-engine:ci` on container port 8080 — consistent with `docker/main-engine.Dockerfile`, not the root `Dockerfile`), a matching `Service`, and a `HorizontalPodAutoscaler` (2–10 replicas, 60% CPU target utilization). Liveness/readiness probes both hit `/health` on port 8080.

### Load Testing

`k6/stress-main-engine.js` — a k6 load-testing script targeting the Main Engine (not further excerpted in this document).

---

## Observability

[![Prometheus](https://img.shields.io/badge/-Prometheus-E6522C?style=flat-square&logo=prometheus&logoColor=white)](#observability)
[![Grafana](https://img.shields.io/badge/-Grafana-F46800?style=flat-square&logo=grafana&logoColor=white)](#observability)
[![Loki](https://img.shields.io/badge/-Loki-F5A800?style=flat-square&logo=grafana&logoColor=white)](#observability)

`ops/monitoring/` contains a self-hosted observability stack configuration:

- **Prometheus** — `ops/monitoring/prometheus.yml`
- **Grafana** — `ops/monitoring/grafana/dashboards/sugarcube-overview.json` plus provisioning config for dashboards and datasources
- **Loki** — `ops/monitoring/loki-config.yml` (log aggregation)
- **Alerting** — `ops/monitoring/alerts.yml`

The in-repo README additionally documents (but the analyzed subset does not contain corroborating source for) Sentry error tracking, Winston/Pino logging, and Telegram-based alerting — these should be verified against the live Main Engine configuration rather than assumed present from documentation alone.

---

## Technology Stack & Dependencies

### `@sugarcube/core` — Runtime Dependencies (selected, by category)

- **HTTP/Server**: `express` 5.2.1, `fastify` ^5.8.5
- **AI/Model integration**: `@google/genai`, `openai`, `@modelcontextprotocol/sdk`, `@agentclientprotocol/sdk`, `@earendil-works/pi-*` (agent-core, ai, coding-agent, tui)
- **Data/Storage**: `pg` ^8.11.3, `redis` ^4.6.12, `better-sqlite3` ^9.1.0, `kysely` 0.29.1 (query builder)
- **Terminal/CLI**: `@clack/core`, `@clack/prompts`, `commander`, `chalk`, `@lydell/node-pty`
- **Parsing/Content**: `pdfjs-dist`, `markdown-it`, `@mozilla/readability`, `linkedom`, `jszip`, `tar`, `file-type`
- **Code intelligence**: `tree-sitter-bash`, `web-tree-sitter`
- **Messaging**: `grammy` + `@grammyjs/*` (Telegram bot framework), `web-push`
- **Networking/Discovery**: `@homebridge/ciao` (mDNS/Bonjour), `ws`, `undici`, `axios`, `ipaddr.js`
- **Geo**: `geoip-lite`, `maxmind`
- **Validation/Schema**: `zod` 4.4.3, `ajv`, `typebox`
- **Other**: `qrcode`, `quickjs-wasi`, `node-edge-tts` (text-to-speech), `croner` (cron scheduling), `web-tree-sitter`

### `@sugarcube/core` — Optional Dependencies

- `sharp` 0.34.5 — image processing
- `sqlite-vec` 0.1.9 — vector search over SQLite

### `@sugarcube/core` — Dev Dependencies (selected)

- **Build**: `typescript` 6.0.3, `tsdown`, `tsx`, `ts-node`
- **Testing**: `vitest` 4.1.6, `@vitest/coverage-v8`, `jsdom`
- **Lint/Format**: `eslint` ^8.56.0 (plus `@typescript-eslint/*` ^7.9.0), `oxlint`, `oxfmt`
- **Duplication detection**: `jscpd` 4.2.2
- **UI (dev-time)**: `lit`, `@lit/context`, `@lit-labs/signals`, `@a2ui/lit`, `@copilotkit/aimock`

### `openclaw-sugar-orchestrator` — Notable Dependencies

- `@langchain/anthropic`, `@langchain/community`, `@langchain/core`, `@langchain/langgraph`, `@langchain/openai`, `langchain` — a full LangChain/LangGraph stack not present in `@sugarcube/core`'s own dependency list, confirming this package is architecturally distinct.
- **Dev tooling for repo hygiene**: `dependency-cruiser`, `madge`, `knip`, `npm-check` — static dependency-graph and dead-code analysis tools, useful for the exact kind of architecture audit this README performs.

### Version Skew Flags

- Two different TypeScript versions are declared across the two packages: `typescript ^5.5.2` (`openclaw-sugar-orchestrator`) vs. `typescript 6.0.3` (`@sugarcube/core`).
- Two different ESLint majors: `eslint ^10.4.0` (`openclaw-sugar-orchestrator`) vs. `eslint ^8.56.0` (`@sugarcube/core`).
- Two different `@typescript-eslint` majors: `^8.59.4` vs. `^7.9.0`, respectively.
- CI pins Node **18**; `@sugarcube/core` dev tooling (`@types/node` `25.8.0`) and the primary `Dockerfile` both target Node **20**.

These are exactly the kind of cross-package drift that `dependency-cruiser`, `madge`, and `knip` (already present as dev dependencies) are positioned to catch in a dedicated CI job — none currently exists for this purpose.

---

## Repository Statistics

Computed directly from the analyzed Repomix snapshot (330 tracked paths; excludes anything matched by `.gitignore` or the `openclaw_apps` ignore pattern — **this is a subset, not a full repository census**):

### By File Extension

| Extension | Count |
|---|---|
| `.ts` | 188 |
| `.json` | 89 |
| `.js` / `.map` (compiled output) | 19 |
| `.md` | 7 |
| `.yml` / `.yaml` | 7 |
| `.txt` | 4 |
| `.sh` | 3 |
| `.mjs` | 3 |
| `.go` | 3 |
| `.sql` | 2 |

### By Top-Level Directory (paths in analyzed subset)

| Directory | Paths |
|---|---|
| `.runtime-memory/` | 65 (session-scoped memory snapshots) |
| `src/` | 56 |
| *(repository root)* | 32 |
| `memory/` | 27 |
| `tests/` | 18 |
| `adapters/` | 15 |
| `execution/` | 12 |
| `orchestration/` | 12 |
| `reports/` | 12 |
| `security/` | 9 |
| `tools/` | 8 |
| `ops/` | 6 |
| `agents/`, `plugins/`, `providers/` | 5 each |

### Largest Single Files (by line count, TypeScript)

| File | Lines |
|---|---|
| `agents/orchestrator.ts` | 698 |
| `orchestration/topology/manager.ts` | 555 |
| `execution/providers.ts` | 461 |
| `terminal-engine/cyber.ts` | 433 |
| `orchestration/runtime.ts` | 319 |
| `security/session.ts` | 308 |
| `orchestration/scheduler/fuel.ts` | 278 |
| `orchestration/governance/engine.ts` | 264 |
| `security/guards.ts` | 247 |
| `execution/worker.ts` | 245 |
| `payments/razorpay.ts` | 244 |

These figures should not be treated as the total codebase size — the Repomix input was explicitly scoped to "the most important context," so compiled artifacts, node_modules, most binary/asset files, and anything `.gitignore`-excluded are absent from this count.

---

## Known Limitations

> **Live punch list, not historical trivia.** This section is derived directly from the repository's own audit artifacts (`reports/audits/master-foundation-audit.md`, `INTEGRATION_LEFTOVERS_REPORT.md`, `MISSING_PRODUCTION_INPUTS.txt`) rather than external inference.

| # | Limitation | Detail |
|---|---|---|
| 1 | **Foundation Freeze not declared** | The repository's own Master Foundation Audit states test and build results are non-deterministic across runs: the same integration suite has both passed cleanly (`production-foundation.test.ts` 4/4, `integration-merged.test.ts` 5/5) and failed to even start due to a `pathe` module-resolution error in other captured runs. |
| 2 | **Toolchain/environment instability** | Some build runs report `tsc` errors ("Cannot find type definition file for 'node'", "Unknown compiler option 'preserveShebang'"), symptomatic of a mismatched global vs. local `tsc` binary or an incomplete `node_modules` install. |
| 3 | **Native module build risk on Windows** | `better-sqlite3` requires a native toolchain (Visual Studio Build Tools + Python) that is not guaranteed present on contributor machines; `npm ci --no-optional` is the documented workaround for skipping optional native modules. |
| 4 | **Duplicated module trees** | `memory/`, `orchestration/`, and `security/` each have a parallel, overlapping implementation under `src/`. These need an explicit reconciliation decision (canonical source + deletion of the other, or a documented reason for the split) before this can be called a clean production layout. |
| 5 | **Duplicate SQL migration numbering** | `db/migrations/001_init.sql` and the TypeScript-embedded `fuel/schema.ts` schema-setup path are two separate sources of schema truth, per the master audit. |
| 6 | **Dual orchestration layers without an integration contract** | `orchestration/` (topology/governance/fuel/tracing) and `packages/core/agent/orchestrator.ts` are separate orchestrator implementations whose relationship is not made explicit in the analyzed source. |
| 7 | **Vendor-brand leakage** | The master audit explicitly flags that supplier/upstream names ("Claude," "OpenClaw," "Ruflo") remain in documentation and possibly in code paths, and recommends a full sweep/replacement before external delivery. This generated README preserves those internal references where they name real subsystems (e.g., `adapters/openclaw.ts`) because removing them would misrepresent the source; a brand-neutralization pass on the *code itself* is a separate, recommended engineering task. |
| 8 | **Dependency and lint-tooling version skew** | Between the two packages in this monorepo (TypeScript 5.5 vs. 6.0, ESLint 8 vs. 10, `@typescript-eslint` 7 vs. 8) — see [Version Skew Flags](#version-skew-flags). |
| 9 | **CI pins Node 18** | While the primary Dockerfile and core package tooling target Node 20 — a latent source of "works in CI, fails in prod" or vice versa. |
| 10 | **Two Dockerfiles disagree** | On Node version, exposed port, and entrypoint (`Dockerfile` → 9100/`dist/runtime.js` vs. `docker/main-engine.Dockerfile` → 8080/`dist/main-engine.js`); the Kubernetes manifest is wired to the latter. |
| 11 | **Reverse-engineering pipeline incomplete** | `MISSING_PRODUCTION_INPUTS.txt` enumerates required external tooling and credentials (Ghidra headless path + Jython Python, `OTX_API_KEY`, and by extension the other cyber-tool credentials) that are not confirmed present; the OTX → Ghidra → Godot pipeline should be treated as unverified/non-functional until each item is provisioned. |
| 12 | **Root-level memory JSON files** | (`claude-memory.json`, `openclaw-memory.json`, etc.) appear to be development-session artifacts committed at the repository root rather than intentional application data — recommend confirming whether these should be `.gitignore`d. |
| 13 | **"AI-powered search" is not yet true vector search** | In `EnhancedMemoryManager`, the code's own comment states it is currently enhanced text matching with basic semantic expansion, "in real implementation, use embeddings and vector search." |
| 14 | **No dedicated security-scan/dependency-audit CI job** | `scripts/security-scan.mjs` exists but is not invoked by `.github/workflows/ci.yml`; `npm-audit.json` / `npm-outdated.json` exist under `reports/audits/` as point-in-time captures, not a recurring pipeline check. |

---

## Roadmap

> Reproduced here as **stated intent**, not verified delivery — none of the V2/V3 items below have corresponding implementation evidence in the analyzed source subset beyond what is already documented in this README.

| Phase | Target | Scope |
|---|---|---|
| **V1** | June – August 2026 | The 36-feature "frozen scope" set referenced throughout the in-repo README; current status per this audit is pre-Foundation-Freeze (see [Known Limitations](#known-limitations)). |
| **V2** | Late 2026 | Expanded multi-agent orchestration (a 49-agent ceiling is referenced), a visual workflow builder ("Lobster"), team collaboration features, custom model training, and a self-hosted enterprise variant. |
| **V3** | 2027 | Browser extension, IDE integrations (VS Code, JetBrains), and expanded language/runtime support. |

---

## Confidentiality Notice

[![Confidential](https://img.shields.io/badge/Confidential-Do%20Not%20Distribute-critical?style=flat-square)](#confidentiality-notice)

This repository and its contents are confidential and proprietary. Distribution, reproduction, or disclosure outside of authorized personnel is not permitted without prior written consent from the copyright holder. This README itself may contain information derived from source comments and internal audit reports that is sensitive from a security-architecture standpoint (e.g., the specifics of the HMAC/JWT/device-binding scheme, protected-file lists, and rate-limit thresholds); treat it with the same handling requirements as the source code itself.

## License

[![License: UNLICENSED](https://img.shields.io/badge/License-UNLICENSED-red?style=flat-square)](#license)

**UNLICENSED.** This is not open-source software. No license — MIT, Apache, GPL, or otherwise — is granted by this repository or this document. All rights are reserved.

## Copyright

Copyright © 2026 Eishit Nigam. All Rights Reserved.

<div align="center">
<sub>Built with TypeScript, Fastify, and Go · Internal Use Only</sub>
</div>
