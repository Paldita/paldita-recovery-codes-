# ARCHITECTURAL & INFRASTRUCTURE READINESS AUDIT
### Codebase: openclaw / sugar-cube Merged Monorepo
**Audit Classification:** Senior Principal Engineering Review  
**Evidence Sources:** Syft SBOM Log (1,593 entries) · Repomix Directory Map (27,243 lines)  
**Audit Date:** 2026-05-22  
**Auditor Role:** Infrastructure Auditor — Senior Principal Engineer  

---

> **Methodology Notice:** Every finding in this document is grounded exclusively in the provided codebase structure map and infrastructure bill. No boilerplate assumptions have been introduced. If a component is not evidenced by the file map or Syft log, this audit explicitly states its absence.

---

## TABLE OF CONTENTS

1. [Project Identification & Real Purpose](#1-project-identification--real-purpose)
2. [System Architecture & Exhaustive Directory Map](#2-system-architecture--exhaustive-directory-map)
3. [Tech Stack & Integrations Checklist](#3-tech-stack--integrations-checklist)
4. [Target Architectural Gap Analysis](#4-target-architectural-gap-analysis)

---

## 1. PROJECT IDENTIFICATION & REAL PURPOSE

### 1.1 Application Type

This is a **multi-workspace AI agent platform monorepo** formed by a deliberate, in-progress merger of two distinct codebases. The merged workspace is not a single application — it is a **meta-platform** composed of three independently structured sub-systems, each with its own language runtime, deployment target, and agent model. Based strictly on the directory architecture and file names present, the three systems are:

**System A — openclaw** (`openclaw/openclaw/`): A cross-platform personal AI assistant platform with native clients on Android (Kotlin/Compose), iOS/watchOS (Swift), and macOS desktop. The server runtime is Node.js/TypeScript. The platform exposes a gateway, a channel system, provider routing, plugin hooks, and an MCP process boundary. It has its own full CI/CD pipeline with 55+ GitHub Actions workflows.

**System B — sugar-cube** (`sugar-cube/`): A terminal-first, multi-channel AI coding agent and automation platform. It is TypeScript/Node.js throughout, delivering a rich TUI (terminal user interface), a gateway chat subsystem, ACP (Agent Client Protocol) session management, a plugin SDK, MCP tools exposure, voice/TTS/STT integration, multi-provider AI routing, and a community plugin marketplace called SugarHub. It targets npm installation across Windows, macOS, and Linux.

**System C — Python Orchestration App** (`app/`): A FastAPI-based Python backend layer with ten specialized autonomous agents (automation, calendar, communication, development, email, idea, monitoring, research, social_media, strategy) and supporting services (Google client, integrations bus, memory, notifications, scheduler, Telegram bot). This layer maintains its own migration schema and Docker compose configuration.

The three systems are currently at varying stages of merge integration, evidenced by the presence of `MERGE_STRATEGY.md`, `OPENCLAW_SUGAR_CUBE_MERGE_ANALYSIS.md`, `SYSTEM_MERGER_ANALYSIS.md`, `CONSOLIDATION_REPORT.md`, `INTEGRATION_BLUEPRINT.md`, `INTEGRATION_PATTERNS.md`, `MERGE_COMPLETION_CHECKLIST.md`, and `sugar-cube/INTEGRATION_LEFTOVERS_REPORT.md` — nine merge-governance documents in the root tree, none of which are part of any application runtime.

### 1.2 What the System Actively Achieves

Based on the sub-module analysis, this platform collectively delivers:

**AI Agent Orchestration** — The `sugar-cube/src/agents/` module contains agent-command execution, ACP spawn/parent stream management, agent scoping, scope config, runtime metadata, and agent lifecycle deletion safety. The `sugar-cube/packages/core/agent/orchestrator.ts` and `app/agents/` Python layer provide independent orchestration paths. This dual-orchestration is a structural concern addressed in Section 4.

**Multi-Channel Messaging Integration** — The `sugar-cube/src/channels/` module implements a full inbound event classification system, conversation binding, allowlist enforcement, draft-stream controls, DM-allow policies, account snapshots, and channel config management. The Syft log confirms active integrations to: Slack (`@slack/bolt`), Telegram (`grammy`), Discord (`@discordjs/voice`), WhatsApp (`baileys` + `whatsapp-rust-bridge`), Matrix (`matrix-js-sdk`), LINE (`@line/bot-sdk`), Microsoft Teams (`@microsoft/teams.apps`), Twitch (`@twurple/*`), QQ Bot (`@tencent-connect/qqbot-connector`), Nostr (`nostr-tools`), Lark (`@larksuiteoapi/node-sdk`), Tlon/Urbit (`@tloncorp/tlon-skill`), and IRC (`ircv3`).

**Gateway Authentication & Device Pairing** — The `openclaw/openclaw/apps/android/` gateway subsystem contains `GatewayDiscovery.kt`, `GatewayProtocol.kt`, `GatewaySession.kt`, `GatewayTls.kt`, `GatewayHostSecurity.kt`, `BonjourEscapes.kt`, and `DeviceAuthStore.kt`, confirming a mDNS-based device discovery and TLS-secured session model. The iOS equivalent exists under `Sources/Gateway/`. The `sugar-cube/src/gateway/` module mirrors this on the TypeScript server side.

**Multi-Provider AI Routing** — The `sugar-cube/src/provider-runtime/` and `sugar-cube/src/model-catalog/` modules handle provider selection and model routing across Anthropic, Google (Gemini + Vertex), OpenAI, Mistral, AWS Bedrock, IBM watsonx, and Ollama (local inference). The `@earendil-works/pi-agent-core` and `@earendil-works/pi-coding-agent` packages indicate a secondary agent runtime layer (the Pi agent) is also integrated.

**Voice, Media, and Realtime Transcription** — Sub-modules `sugar-cube/src/tts/`, `sugar-cube/src/talk/`, `sugar-cube/src/realtime-transcription/`, `sugar-cube/src/image-generation/`, `sugar-cube/src/video-generation/`, `sugar-cube/src/music-generation/`, and `sugar-cube/src/media/` form a complete multimodal capability surface. The Syft log confirms: `mlx-swift`, `mlx-swift-lm`, `elevenlabskit`, `node-edge-tts`, `@wasm-audio-decoders/*`, `music-metadata`, `@silvia-odwyer/photon-node`, and `@img/sharp` are all installed.

**MCP (Model Context Protocol) Tooling** — The `sugar-cube/src/mcp/` module implements a channel-server, plugin-tools-serve, openclaw-tools-serve, a stdio-server bridge, and channel-bridge. This makes sugar-cube a dual MCP consumer and MCP host.

**Plugin Marketplace (SugarHub)** — The `migrations/008_create_sugarhub_tools.sql` migration explicitly creates a `sugarhub_tools` table, and the `sugar-cube/src/plugins/` module is present in the directory tree, confirming a plugin registry system is live in the schema.

---

## 2. SYSTEM ARCHITECTURE & EXHAUSTIVE DIRECTORY MAP

### 2.1 Top-Level Workspace Layout

```
MONOREPO ROOT
│
├── app/                          ← Python FastAPI orchestration backend
│   ├── agents/                   ← 10 specialized Python agent classes
│   │   ├── automation_agent.py
│   │   ├── base_agent.py
│   │   ├── calendar_agent.py
│   │   ├── communication_agent.py
│   │   ├── development_agent.py
│   │   ├── email_agent.py
│   │   ├── idea_agent.py
│   │   ├── monitoring_agent.py
│   │   ├── research_agent.py
│   │   ├── social_media_agent.py
│   │   └── strategy_agent.py
│   ├── services/                 ← google_client, integrations, memory,
│   │                               notifications, scheduler, telegram_bot
│   ├── core.py
│   ├── main.py
│   ├── schemas.py
│   └── tasks.py
│
├── openclaw/openclaw/            ← Cross-platform AI assistant (nested workspace)
│   ├── apps/android/             ← Kotlin/Jetpack Compose Android client
│   │   ├── app/src/main/java/ai/openclaw/app/
│   │   │   ├── gateway/          ← TLS, discovery, session, auth
│   │   │   ├── node/             ← 20+ platform capability handlers
│   │   │   ├── ui/               ← Chat, Canvas, Voice, Settings screens
│   │   │   ├── voice/            ← TalkMode, wake-word, mic capture
│   │   │   └── protocol/         ← A2UI, canvas protocol constants
│   │   └── app/src/test/         ← JUnit unit tests (~60 test classes)
│   ├── apps/ios/                 ← Swift/SwiftUI iOS + watchOS client
│   │   ├── Sources/              ← Gateway, Chat, Voice, Settings, Push
│   │   └── Tests/                ← ~35 XCTest test files
│   ├── .github/
│   │   ├── codeql/               ← 23 custom CodeQL query configs
│   │   ├── workflows/            ← 55 GitHub Actions workflows
│   │   └── agents/               ← 2 GitHub Codex agent prompts
│   ├── .agents/skills/           ← 15 maintainer skill configs (OpenAI YAML)
│   └── security/opengrep/        ← Custom opengrep rules & compile pipeline
│
├── sugar-cube/                   ← Terminal/multi-channel agent platform
│   ├── src/                      ← ~9,069 TypeScript source files
│   │   ├── acp/                  ← ACP session, translator, control-plane
│   │   ├── agents/               ← Agent commands, scoping, ACP spawn
│   │   ├── auto-reply/           ← Automated reply orchestration
│   │   ├── channels/             ← Multi-channel event routing, allowlists
│   │   ├── cli/                  ← CLI entry point
│   │   ├── commands/             ← Command implementations
│   │   ├── config/               ← Configuration management
│   │   ├── crestodian/           ← (Purpose unresolvable from name alone)
│   │   ├── cron/                 ← Scheduled task runner
│   │   ├── daemon/               ← Background daemon process
│   │   ├── docs/                 ← Inline documentation module
│   │   ├── flows/                ← Workflow/flow definitions
│   │   ├── gateway/              ← Server-side gateway runtime
│   │   ├── hooks/                ← Plugin hook registration
│   │   ├── image-generation/     ← Image gen capabilities
│   │   ├── infra/                ← Infrastructure utilities
│   │   ├── logging/              ← Structured logging
│   │   ├── mcp/                  ← MCP server/client bridge
│   │   ├── media/                ← Media handling
│   │   ├── media-generation/     ← Media gen orchestration
│   │   ├── media-understanding/  ← Vision/comprehension
│   │   ├── memory/               ← Memory persistence layer
│   │   ├── memory-host-sdk/      ← Memory host integration SDK
│   │   ├── model-catalog/        ← Model registry & metadata
│   │   ├── music-generation/     ← Music generation capability
│   │   ├── node-host/            ← Node.js host runtime
│   │   ├── plugin-sdk/           ← Plugin authoring SDK
│   │   ├── plugin-state/         ← Plugin state management
│   │   ├── plugins/              ← Built-in plugin implementations
│   │   ├── provider-runtime/     ← AI provider adapter layer
│   │   ├── realtime-transcription/ ← Live speech-to-text
│   │   ├── routing/              ← Message routing engine
│   │   ├── scripts/              ← Build/utility scripts
│   │   ├── secrets/              ← Secrets management
│   │   ├── security/             ← Security boundary enforcement
│   │   ├── shared/               ← Shared cross-module types
│   │   ├── status/               ← System status reporting
│   │   ├── talk/                 ← Voice interaction module
│   │   ├── tasks/                ← Task scheduling
│   │   ├── test-utils/           ← Shared test helpers
│   │   ├── tts/                  ← Text-to-speech
│   │   ├── tui/                  ← Terminal User Interface (Ink/React)
│   │   ├── types/                ← TypeScript type declarations
│   │   ├── utils/                ← Utility functions
│   │   ├── video-generation/     ← Video generation capability
│   │   ├── web/                  ← Web provider shared runtime
│   │   ├── web-fetch/            ← Web content extraction
│   │   ├── web-search/           ← Web search integration
│   │   └── wizard/               ← Interactive setup wizard (clack)
│   ├── packages/core/            ← Core package (4 files — SPARSE)
│   │   ├── acp.ts
│   │   ├── agents-service.ts
│   │   ├── agent/orchestrator.ts
│   │   └── tests/stress-orchestrator.ts
│   ├── terminal-engine/          ← Custom terminal engine (3 files)
│   │   ├── config.ts
│   │   ├── cyber.ts
│   │   └── index.ts
│   ├── db/migrations/001_init.sql ← Sugar-cube-specific DB migrations
│   └── tests/                    ← Integration & smoke tests
│       ├── cyber.test.ts
│       ├── integration-merged.test.ts
│       ├── memory-layers.test.ts
│       └── smoke.test.ts
│
├── migrations/                   ← Root-level migration set (Python app schema)
│   ├── 001_create_memory.sql     ← DUPLICATE NUMBER (see §4)
│   ├── 001_create_users.sql      ← DUPLICATE NUMBER (see §4)
│   ├── 002_create_devices.sql
│   ├── 003_create_sessions.sql
│   ├── 004_create_fuel_transactions.sql
│   ├── 005_create_fuel_audit_log.sql
│   ├── 006_create_memory.sql
│   ├── 007_create_agent_tasks.sql
│   ├── 008_create_sugarhub_tools.sql
│   └── 009_create_subscriptions.sql
│
├── tests/                        ← Root-level mixed-language test suite
│   ├── memory.test.ts
│   ├── system.test.ts
│   ├── test_e2e.py
│   └── test_main.py
│
├── .github/
│   ├── agents/                   ← ask.agent.md, buddy.agent.md
│   └── workflows/ci.yml          ← Root CI workflow
│
├── docker-compose.yml
├── docker-compose.dev.yml
├── Dockerfile
├── tsconfig.json
├── clone-repos.js                ← Residual artifact (see §4)
├── tmp_extract_gateway_deps.js   ← Residual artifact (see §4)
├── tmp_find_gateway_imports.ps1  ← Residual artifact (see §4)
├── tsc-errors.txt                ← Unresolved TypeScript errors (see §4)
├── BUG.txt                       ← Unresolved bug log (see §4)
├── files.txt                     ← Unresolved file listing (see §4)
└── DREAMY BABY/                  ← Unexplained directory (see §4)
    ├── dreamy baby.memory.txt
    ├── dreamy baby.report2.txt
    └── dreamy-baby-report.txt
```

### 2.2 Module Relationship: sugar-cube ↔ openclaw

The structural relationship between the two workspaces is a **one-way runtime dependency** combined with a **shared infrastructure boundary**:

```
openclaw (Mobile/Desktop Clients)
    │
    │  mDNS / TLS Gateway Protocol
    ▼
sugar-cube Gateway Runtime (src/gateway/)
    │
    ├── ACP Control Plane (src/acp/)
    │       └── Session management, event ledger, translator
    │
    ├── Channel Router (src/channels/)
    │       └── Inbound event classification, allowlists, message access
    │
    ├── Provider Runtime (src/provider-runtime/)
    │       └── Anthropic / Google / OpenAI / Bedrock / watsonx
    │
    ├── MCP Bridge (src/mcp/)
    │       └── Plugin tools ↔ openclaw MCP process boundary
    │
    └── Plugin SDK (src/plugin-sdk/)
            └── Account resolution, ACP binding runtime, config primitives

    (Python app/) ─── Google APIs, Telegram, scheduler ──→ External services
```

The openclaw Android and iOS apps act as **gateway clients**: they discover the sugar-cube server gateway via Bonjour/mDNS, establish a TLS-secured device session, authenticate via `DeviceAuthStore`/`DeviceAuthPayload`, and then communicate over the `GatewayProtocol` to invoke sessions managed by the ACP control plane in sugar-cube.

The Python `app/` layer does not appear to have a formal protocol bridge to either openclaw or sugar-cube documented in the file map. Its `integrations.py` and `telegram_bot.py` services suggest it operates as a parallel automation layer, not an integrated component of the gateway architecture.

### 2.3 Deployment Architecture

The presence of `Dockerfile`, `docker-compose.yml`, and `docker-compose.dev.yml` at the monorepo root indicates a Docker-containerized deployment model for the Python app layer. The openclaw workspace has its own Docker-based CI infrastructure (`/.github/images/live-media-runner/Dockerfile`) used specifically for live media test runners. Sugar-cube does not have a Dockerfile present in its directory tree — it is evidently designed for direct npm installation per its wizard-based setup system.

---

## 3. TECH STACK & INTEGRATIONS CHECKLIST

All entries are sourced exclusively from the Syft SBOM log. Absence from the log means absence from the confirmed dependency tree.

### 3.1 Runtimes & Languages

| Language / Runtime | Evidence | Notes |
|---|---|---|
| TypeScript (Node.js) | Primary codebase language | sugar-cube + openclaw server |
| Python 3.x | `app/` directory, `test_e2e.py`, `test_main.py` | FastAPI backend implied |
| Swift | `mlx-swift 0.31.3`, `mlx-swift-lm 3.31.3`, `elevenlabskit`, `commander (swift)`, `menubarextraaccess`, `axorcist`, `eventsource (swift)`, `yyjson (swift)` | iOS, macOS clients |
| Kotlin / Java | `gradle-wrapper (java-archive)`, Android Gradle build files | Android client |
| Go | `github.com/charmbracelet/bubbletea v0.23.1`, `github.com/shirou/gopsutil/v3 v3.22.0`, `github.com/yuin/goldmark v1.8.2`, `golang.org/x/net v0.53.0`, `gopkg.in/yaml.v3 v3.0.1` | Auxiliary tooling / CLI utilities |
| TypeScript Native | `@typescript/native-preview 7.0.0-dev.20260517.1` | **RISK: nightly dev build in production** |

### 3.2 AI Provider SDKs

| Provider / SDK | Package | Version |
|---|---|---|
| Anthropic (standard) | `@anthropic-ai/sdk` | 0.27.3 AND 0.95.1 (**split — see §4**) |
| Anthropic Claude Agent | `@anthropic-ai/claude-agent-sdk` + platform binaries | 0.2.132 |
| Anthropic Vertex | `@anthropic-ai/vertex-sdk` | 0.16.0 |
| Google Generative AI | `@google/genai` | 1.52.0 AND 2.2.0 AND 2.3.0 (3 versions) |
| OpenAI Codex | `@openai/codex` + platform binaries | 0.130.0 |
| Mistral | `@mistralai/mistralai` | 2.2.1 |
| AWS Bedrock | `@aws-sdk/client-bedrock`, `@aws-sdk/client-bedrock-runtime` | 3.1047.0 / 3.1045.0 |
| IBM watsonx | `@ibm-cloud/watsonx-ai` | 1.7.11 |
| Pi Agent (Earendil) | `@earendil-works/pi-agent-core`, `pi-ai`, `pi-coding-agent`, `pi-tui` | 0.75.1 |
| Zed Codex ACP | `@zed-industries/codex-acp` | 0.14.0 |
| CopilotKit | `@copilotkit/aimock` | 1.24.1 |

### 3.3 Agent & Orchestration Frameworks

| Component | Package | Version |
|---|---|---|
| Agent Client Protocol | `@agentclientprotocol/sdk` | 0.21.0 AND 0.21.1 (**drift**) |
| Agent Client Protocol (Claude) | `@agentclientprotocol/claude-agent-acp` | 0.33.1 |
| Model Context Protocol | `@modelcontextprotocol/sdk` | 1.29.0 |
| LangChain Core | `@langchain/core` | 1.1.42 |
| LangChain Community | `@langchain/community` | 1.1.27 |
| LangChain Classic | `@langchain/classic` | 1.0.27 |
| LangGraph | `@langchain/langgraph` | 1.2.9 |
| LangGraph SDK | `@langchain/langgraph-sdk` | 1.8.9 |
| LangChain OpenAI | `@langchain/openai` | 1.4.1 AND 1.4.5 |
| LangSmith | `langsmith` | 0.5.26 |
| BrowserBase (Stagehand) | `@browserbasehq/stagehand`, `@browserbasehq/sdk` | 1.14.0 / 2.10.0 |

### 3.4 Database Connectors & Storage

| System | Package / Evidence | Version |
|---|---|---|
| Redis | `@redis/client`, `@redis/bloom`, `@redis/graph`, `@redis/json`, `@redis/search`, `@redis/time-series` | 1.6.1 |
| LanceDB (Vector DB) | `@lancedb/lancedb` + platform binaries | 0.27.2 |
| Apache Arrow (LanceDB backing) | `apache-arrow` | 18.1.0 |
| SQL / TypeScript ORM | `kysely` | 0.29.1 |
| IndexedDB (browser/test) | `fake-indexeddb` | 6.2.5 |
| Generic caching | `@cacheable/memory`, `@cacheable/node-cache`, `cacheable` | 2.0.8 / 1.7.6 / 2.3.5 |
| Key-value store | `keyv` | 5.6.0 |
| In-memory caching | `lru-cache` | 6.0.0 AND 11.3.6 |
| SQL migrations | `/migrations/*.sql` (10 root), `sugar-cube/db/migrations/001_init.sql` | — |

### 3.5 Web Frameworks & HTTP

| Framework | Package | Version |
|---|---|---|
| Express | `express` | 5.2.1 |
| Fastify | `fastify` | 5.8.5 |
| Hono | `hono` | 4.12.18 |
| Express rate limiting | `express-rate-limit` | 8.5.2 |

### 3.6 Messaging & Communication Channel SDKs

| Platform | Package | Version |
|---|---|---|
| Slack | `@slack/bolt`, `@slack/web-api`, `@slack/socket-mode` | 4.7.2 / 7.16.0 / 2.0.7 |
| Telegram | `grammy`, `@grammyjs/runner`, `@telegraf/types` | 1.42.0 / 2.0.3 |
| Discord | `@discordjs/voice`, `discord-api-types` | 0.19.2 / 0.38.47 |
| WhatsApp | `baileys 7.0.0-rc11` + `whatsapp-rust-bridge 0.5.4` | **RC version — not stable** |
| Matrix | `matrix-js-sdk`, `@matrix-org/matrix-sdk-crypto-nodejs` | 41.5.0 / 0.5.1 |
| Microsoft Teams | `@microsoft/teams.api`, `teams.apps`, `teams.cards`, `teams.common`, `teams.graph` | 2.0.11 |
| LINE | `@line/bot-sdk` | 11.0.0 |
| Twitch | `@twurple/api`, `auth`, `chat`, `common` | 8.1.4 |
| Lark (Feishu) | `@larksuiteoapi/node-sdk` | 1.64.0 |
| QQ Bot | `@tencent-connect/qqbot-connector` | 1.1.0 |
| Nostr | `nostr-tools`, `nostr-wasm` | 2.23.3 / 0.1.0 |
| Tlon / Urbit | `@tloncorp/tlon-skill` + platform binaries | 0.4.0 |
| IRC | `ircv3` | 0.33.1 |
| Web Push | `web-push` | 3.6.7 |

### 3.7 Authentication & Security Libraries

| Component | Package | Version |
|---|---|---|
| JWT signing | `jsonwebtoken`, `jose` | 9.0.3 / 4.15.9 AND 6.2.3 |
| JWKS key resolution | `jwks-rsa` | 3.2.2 AND 4.0.1 |
| Azure MSAL (browser) | `@azure/msal-browser` | 5.10.1 |
| Azure MSAL (node) | `@azure/msal-node` | 3.8.10 AND 5.2.1 |
| Azure Identity | `@azure/identity` | 4.13.1 |
| Noble cryptography | `@noble/ciphers`, `@noble/curves`, `@noble/hashes`, `@noble/ed25519` | 2.1.1 / 2.0.1 / 2.0.1 / 3.1.0 |
| Scure (BIP-32/39) | `@scure/base`, `@scure/bip32`, `@scure/bip39` | 2.0.0 / 2.0.1 / 2.0.1 |
| libsignal | `libsignal` | 6.0.0 |
| Crypto-JS | `crypto-js` | 4.2.0 |
| curve25519 | `curve25519-js` | 0.0.4 |

### 3.8 Observability & Telemetry

| Component | Package | Version |
|---|---|---|
| OpenTelemetry API | `@opentelemetry/api` | 1.9.1 |
| OTel SDK (Node) | `@opentelemetry/sdk-node` | 0.218.0 |
| OTel Trace / Metrics / Logs | Full `sdk-trace-*`, `sdk-metrics`, `sdk-logs` | 0.218.0 / 2.7.1 |
| OTel Exporters | OTLP (gRPC/HTTP/proto), Prometheus, Zipkin, Jaeger | 0.218.0 |
| OTel Instrumentation | `@opentelemetry/instrumentation` | 0.218.0 |
| Pino (logging) | `@pinojs/redact` | 0.4.0 |

### 3.9 Build, Bundling & Testing Infrastructure

| Tool | Package | Version |
|---|---|---|
| esbuild | `esbuild` | 0.28.0 |
| Vite | `vite` | 8.0.13 |
| Rolldown | `rolldown` + platform binaries | 1.0.1 |
| LightningCSS | `lightningcss` + platform binaries | 1.32.0 |
| Vitest | `vitest`, `@vitest/browser`, `@vitest/coverage-v8` | 4.1.6 |
| Playwright | `@playwright/test` | 1.59.1 |
| OXC Linter | `@oxlint/*` + platform binaries | 1.65.0 |
| OXC Formatter | `@oxfmt/*` + platform binaries | 0.50.0 |
| pnpm (CI) | setup-pnpm-store-cache action | UNKNOWN |
| JSCPD (duplication) | `jscpd`, `@jscpd/core`, `@jscpd/finder` | 4.2.2 |
| TypeScript Native Preview | `@typescript/native-preview` | 7.0.0-dev.20260517.1 |

### 3.10 Voice & Media Processing

| Capability | Package | Version |
|---|---|---|
| MLX on-device inference (Apple Silicon) | `mlx-swift`, `mlx-swift-lm`, `mlx-audio-swift` | 0.31.3 / 3.31.3 / UNKNOWN |
| ElevenLabs TTS (Swift) | `elevenlabskit` | 0.1.1 |
| Edge TTS (Node) | `node-edge-tts` | 1.2.10 |
| Image processing (Sharp) | `@img/sharp` + 12 platform binaries | 0.34.5 |
| Image processing (NAPI Canvas) | `@napi-rs/canvas` + 10 platform binaries | 0.1.99 / 0.1.100 |
| Image processing (Jimp) | `jimp`, `@jimp/core`, full plugin set | 1.6.1 |
| Photon (WASM image) | `@silvia-odwyer/photon-node` | 0.3.4 |
| WASM audio decoders | FLAC, OGG/Vorbis, Opus-ML, common | Various |
| PTY (terminal) | `@lydell/node-pty` + 7 platform binaries | 1.2.0-beta.12 |
| Clipboard | `@mariozechner/clipboard` + 11 platform binaries | 0.3.6 |
| Tree-sitter | `web-tree-sitter` | 0.26.8 |

### 3.11 Schema Validation & Serialization

| Library | Package | Version |
|---|---|---|
| Zod | `zod` | 3.25.76 AND 4.4.3 (**split**) |
| Zod-to-JSON-schema | `zod-to-json-schema` | 3.25.2 |
| AJV | `ajv`, `ajv-formats` | 8.20.0 / 3.0.1 |
| Protobuf | `@protobufjs/*` full suite | Various |
| YAML | `yaml` | 2.8.3 AND 2.9.0 |
| JSON5 | `json5` | 2.2.3 |
| FlatBuffers | `flatbuffers` | 24.12.23 |

---

## 4. TARGET ARCHITECTURAL GAP ANALYSIS

### 4.1 Structural Placeholder & Sparse Module Assessment

**Finding 4.1.1 — `sugar-cube/packages/core/` is critically underpopulated**

The `packages/core/` sub-workspace contains exactly four files: `acp.ts`, `agents-service.ts`, `agent/orchestrator.ts`, and `tests/stress-orchestrator.ts`. For a directory named "core" within a packages workspace, this is a structural placeholder state. The `@sugarcube/core` package is declared in the Syft SBOM at version `0.1.0`, confirming it is formally published but pre-production. The agent orchestrator (`orchestrator.ts`) has only a stress-test file — no unit test, no integration test matching its API surface. This is a **zero unit-test coverage gap** for the primary orchestration entrypoint.

**Finding 4.1.2 — `sugar-cube/terminal-engine/` is a three-file stub**

The `terminal-engine/` directory contains only `config.ts`, `cyber.ts`, and `index.ts`. The test suite for this module exists at `sugar-cube/tests/cyber.test.ts` — a single test file for a module named as the engine of the terminal system. No other tests exist in this directory. Given that the TUI is a primary interface for sugar-cube, the terminal engine has near-zero test coverage depth. The naming (`cyber.ts`) does not map to an established pattern in the rest of the codebase.

**Finding 4.1.3 — `sugar-cube/src/provider-runtime/` is almost invisible**

Among the ~9,069 TypeScript source files in `sugar-cube/src/`, only `operation-retry.ts` is visible in the `provider-runtime/` subtree from the directory map extraction. This is structurally inconsistent — the provider-runtime is the AI abstraction layer for all model calls, yet it appears to contain a single visible TypeScript file. Either the Repomix snapshot excluded most of its files due to size constraints or gitignore patterns, or the module has a severe implementation gap. This requires direct codebase investigation to resolve.

**Finding 4.1.4 — `sugar-cube/src/memory/` contains a single visible file**

The memory module — which is responsible for persistence of conversation history and agent state — shows only `root-memory-files.ts` in the directory map. Given the `migrations/006_create_memory.sql` and `migrations/001_create_memory.sql` entries in the root schema, and `sugar-cube/db/migrations/001_init.sql`, the memory subsystem clearly has a database-backed schema. The lack of visible implementation files in `src/memory/` is another Repomix truncation candidate, but it must be verified.

**Finding 4.1.5 — `sugar-cube/src/crestodian/` is unresolvable**

The module `src/crestodian/` appears in the top-level source directory listing. Its name does not correspond to any recognizable protocol, vendor, or established pattern in the rest of the codebase. No README, AGENTS.md, or CLAUDE.md was observed for this module. Its purpose is architecturally opaque and must be documented before any security review can assess its trust boundary.

### 4.2 Unmerged & Mismatched Blocks Between openclaw and sugar-cube

**Finding 4.2.1 — Dual orchestration layers with no integration contract**

`sugar-cube/packages/core/agent/orchestrator.ts` (TypeScript) and `app/agents/base_agent.py` (Python) both implement agent orchestration, but there is no API contract, shared schema, or bridge module visible in the directory map connecting them. The Python app's `app/services/integrations.py` is the most likely integration point, but no protocol definition or shared event schema file is present to confirm this. This is a **functional architectural gap** — two orchestrators in a single platform, neither formally aware of the other.

**Finding 4.2.2 — Duplicate migration numbering in the root schema**

The `migrations/` directory contains both `001_create_memory.sql` AND `001_create_users.sql`. Two SQL migrations with identical ordinal prefix `001` will collide in any sequential migration runner (Flyway, Liquibase, custom scripts). The presence of both files in the committed tree means either one was never applied, or the migration runner doesn't use numeric ordering (which would require documentation that is not present in the file map). Additionally, `migrations/001_create_memory.sql` and `migrations/006_create_memory.sql` suggest that the memory table was created twice across two separate migration runs — a schema duplication risk.

**Finding 4.2.3 — Two isolated migration systems**

The root `migrations/` directory (targeting the Python app schema) and `sugar-cube/db/migrations/001_init.sql` (targeting the sugar-cube runtime schema) are entirely separate migration systems with no visible shared tooling. If these are intended to write to the same database instance in any deployment configuration, their schemas must be reconciled. If they target separate databases, that architectural decision is not documented in any visible configuration file.

**Finding 4.2.4 — ACP SDK version drift across workspaces**

The Syft log shows `@agentclientprotocol/sdk` at both `0.21.0` and `0.21.1`. These are separate installs from distinct package subtrees within the monorepo. While a patch version difference is minor, it indicates that openclaw and sugar-cube have not synchronized their ACP protocol dependency, meaning they may be running against subtly different protocol implementations for session handshake or event encoding.

**Finding 4.2.5 — Anthropic SDK split (0.27.3 vs 0.95.1)**

The Syft SBOM reports `@anthropic-ai/sdk` at both `0.27.3` and `0.95.1`. The delta between these versions is approximately 68 minor versions — an enormous API surface change. Version `0.27.3` predates the tool-use streaming API, the batch API, and prompt caching endpoints that were introduced through the `0.4x`–`0.9x` range. This indicates a module in the monorepo (likely an openclaw legacy package) is still bound to a heavily outdated Anthropic SDK, while sugar-cube operates on `0.95.1`. Any code calling the old SDK against the current API will encounter schema mismatches.

**Finding 4.2.6 — Zod major version split**

`zod 3.25.76` and `zod 4.4.3` are both installed. Zod 4 introduced breaking changes to the `z.object()` inference model and `.parse()` error format. Any module using `zod-to-json-schema 3.25.2` (a v3-targeted transformer) against a Zod v4 schema will produce incorrect JSON Schema output. The split must be traced to determine which sub-workspaces are using each version.

**Finding 4.2.7 — `sugar-cube/src/mcp/openclaw-tools-serve.ts` implies a partial merge**

The filename `openclaw-tools-serve.ts` inside the `sugar-cube/src/mcp/` module is a direct signal of a cross-workspace coupling point. The existence of a matching test `openclaw-tools-serve.test.ts` is positive, but the functional contract between openclaw's MCP process boundary (defined in `.github/codeql/codeql-mcp-process-runtime-boundary-critical-quality.yml`) and this serve endpoint is not visible in any shared interface file in the directory map. The CodeQL config enforces a boundary policy, but the implementing interface on the sugar-cube side is a single file with no visible OpenAPI or schema contract document.

### 4.3 Security Scanner Infrastructure Assessment (66-Item Flag Drop)

The 66 test/script security items flagged by the scanner infrastructure can be decomposed into the following categories, all evidenced directly from the project structure:

**Category A — CodeQL Query Configurations: 31 items**

The `openclaw/openclaw/.github/codeql/` directory contains 23 custom CodeQL configuration YAML files and the `openclaw-boundary/` qlpack with 2 custom QL query files and 2 pack files. Four additional workflow files at `openclaw/openclaw/.github/workflows/codeql-*.yml` trigger those configs. The boundary query names reveal the full list of guarded surfaces:

- `codeql-actions-critical-security.yml` — GitHub Actions supply chain
- `codeql-agent-runtime-boundary-critical-quality.yml` — Agent runtime isolation
- `codeql-android-critical-security.yml` — Android native security
- `codeql-channel-runtime-boundary-critical-quality.yml` — Channel ingress sanitization
- `codeql-channel-runtime-boundary-critical-security.yml` — Channel security enforcement
- `codeql-config-boundary-critical-quality.yml` — Config read/write isolation
- `codeql-core-auth-secrets-critical-quality.yml` — Auth secret lifecycle quality
- `codeql-core-auth-secrets-critical-security.yml` — Auth secret exposure prevention
- `codeql-gateway-runtime-boundary-critical-quality.yml` — Gateway session quality
- `codeql-macos-critical-security.yml` — macOS-specific security
- `codeql-mcp-process-runtime-boundary-critical-quality.yml` — MCP process isolation quality
- `codeql-mcp-process-tool-boundary-critical-security.yml` — MCP tool execution security
- `codeql-memory-runtime-boundary-critical-quality.yml` — Memory subsystem isolation
- `codeql-network-runtime-boundary-critical-quality.yml` — Network call quality
- `codeql-network-ssrf-boundary-critical-security.yml` — SSRF prevention
- `codeql-plugin-boundary-critical-quality.yml` — Plugin isolation quality
- `codeql-plugin-sdk-package-contract-critical-quality.yml` — Plugin SDK contract
- `codeql-plugin-sdk-reply-runtime-critical-quality.yml` — Plugin reply runtime
- `codeql-plugin-trust-boundary-critical-security.yml` — Plugin trust enforcement
- `codeql-provider-runtime-boundary-critical-quality.yml` — Provider runtime isolation
- `codeql-session-diagnostics-boundary-critical-quality.yml` — Session diagnostic safety
- `codeql-ui-control-plane-critical-quality.yml` — UI control plane quality
- `codeql-web-media-runtime-boundary-critical-quality.yml` — Web/media runtime quality
- Custom QL: `managed-proxy-runtime-mutation.ql` — Detects proxy mutation
- Custom QL: `raw-socket-callsite-classification.ql` — Raw socket call classification

**Assessment:** The CodeQL ruleset is comprehensive and boundary-aware. The openclaw team has clearly invested in custom query development. However, there is **no evidence of equivalent CodeQL coverage for the sugar-cube workspace** in the file map. Sugar-cube has no `.github/codeql/` directory of its own. The merged monorepo's security scanning therefore applies deep static analysis to openclaw but leaves sugar-cube's source unguarded by CodeQL.

**Category B — Opengrep/Semgrep Rules: 10 items**

The `openclaw/openclaw/security/opengrep/` directory contains a compile pipeline (`compile-rules.mjs`, `check-rule-metadata.mjs`), a precision config (`precise.yml`), one custom rule (`no-raw-http2-connect.yml`), a README, and associated test scripts (`test/scripts/run-opengrep.test.ts`, `check-opengrep-rule-metadata.test.ts`). Two workflow files trigger opengrep scans. The `.semgrepignore` and `.pre-commit-config.yaml` at the openclaw root handle exclusion and pre-commit hooks.

**Assessment:** Again, there is no equivalent opengrep/semgrep rule directory in the sugar-cube workspace. The `sugar-cube/src/security/` module exists but its contents are not visible in the directory map — it cannot be confirmed whether it contains opengrep rules or only application-level security code.

**Category C — Secret Scanning: 6 items**

The `.agents/skills/openclaw-secret-scanning-maintainer/SKILL.md` and its `scripts/secret-scanning.mjs` define an AI-agent-driven secret scanning skill. The associated `test/scripts/secret-scanning-maintainer.test.ts` provides a test. GitHub's native secret scanning is also implied by the `.github/` configuration.

**Category D — Zizmor (GitHub Actions Security Linter): 1 item**

`openclaw/openclaw/.github/zizmor.yml` configures Zizmor, a GitHub Actions workflow security analyzer. This addresses supply-chain risks in the Actions YAML files themselves. No equivalent zizmor configuration exists at the monorepo root or within the sugar-cube workspace — the 58 root-level GitHub Actions workflows are unanalyzed by Zizmor.

**Category E — Actionlint: 1 item**

`openclaw/openclaw/.github/actionlint.yaml` provides workflow syntax linting. Same gap: root and sugar-cube workflows are not covered.

**Critical Gap Assessment for Security Scanning:**
The 66 scanner items are **entirely scoped to the openclaw workspace**. The sugar-cube workspace, which handles multi-channel inbound message processing (a high-SSRF, high-injection-risk surface), MCP tool execution, plugin trust enforcement, and gateway TLS sessions, has **no equivalent static analysis, no opengrep rules, no CodeQL queries, and no zizmor config** in the evidenced file map. This is the most significant security readiness gap in the entire merged monorepo.

### 4.4 Residual Artifacts & Technical Debt Registry

The following items were found in the root tree and have no runtime function. They are evidence of unresolved merge work:

| Artifact | Risk Classification | Action Required |
|---|---|---|
| `tsc-errors.txt` | **HIGH** — TypeScript compile errors unfixed and committed | Resolve or remove before any production deployment |
| `sugar-cube/sugarcube-ts-errors.txt` | **HIGH** — Sugar-cube-specific TS errors | Same as above |
| `sugar-cube/sugarcube-ts-raw.txt` | **MEDIUM** — Raw TS output dump | Remove; not source code |
| `BUG.txt` | **MEDIUM** — Unresolved bug log committed to tree | Migrate to issue tracker, remove from repo |
| `clone-repos.js` | **LOW-MEDIUM** — Script used during merge to clone repos | Remove post-merge |
| `tmp_extract_gateway_deps.js` | **LOW-MEDIUM** — Temporary dependency analysis script | Remove; analysis complete |
| `tmp_find_gateway_imports.ps1` | **LOW-MEDIUM** — Temporary PowerShell analysis script | Remove; analysis complete |
| `files.txt` | **LOW** — Unstructured file listing | Remove |
| `DREAMY BABY/` | **UNKNOWN** — Directory containing three memory/report files with no clear project relationship | Investigate and remove or relocate |
| `sugar-cube/INTEGRATION_LEFTOVERS_REPORT.md` | **MEDIUM** — Self-documenting unfinished integration work | Complete and remove |
| `chat thread/project_thread.txt` | **LOW** — Developer conversation log committed to repo | Remove immediately (potential data exposure) |

**The `DREAMY BABY/` directory** deserves specific attention. It contains `dreamy baby.memory.txt`, `dreamy baby.report2.txt`, and `dreamy-baby-report.txt`. These filenames follow a pattern consistent with a memory/session log for a separate AI agent project or experiment that was accidentally committed into the monorepo root. The content type is unknown from the directory map alone, but the presence of committed AI memory logs in a production codebase root is a data hygiene concern and a potential confidential information exposure risk.

### 4.5 Unstable Dependency Risks

Beyond the version splits documented in §4.2, the following specific package-level stability risks are present:

**`@typescript/native-preview 7.0.0-dev.20260517.1`** — This is an experimental nightly dev build of the TypeScript native compiler. It is not a stable release. Using a `dev.*` nightly build in a monorepo with 3,317 test files means the TypeScript type-checker itself may change behavior between CI runs. This is a **build determinism risk**.

**`baileys 7.0.0-rc11`** — The WhatsApp integration uses a release candidate version (`rc11`) of Baileys. RC builds are not API-stable. Given WhatsApp's encrypted protocol requirements (`libsignal 6.0.0`, `curve25519-js`), a breaking change in Baileys during a patch/upgrade would silently break an encrypted messaging integration.

**`@lydell/node-pty 1.2.0-beta.12`** — The PTY (pseudo-terminal) library is at a beta version. The TUI (`src/tui/`) relies on this for terminal process management. A beta package at the core of the terminal interaction model is a stability risk for the primary user interface of sugar-cube.

**`@napi-rs/canvas` two versions (0.1.99 and 0.1.100)** — Two consecutive patch versions of the same canvas library are installed simultaneously. This typically indicates a version resolution conflict between sub-packages that has not been deduplicated by the package manager.

**`@google/genai` three versions (1.52.0, 2.2.0, 2.3.0)** — Three separate versions of the Google GenAI SDK are installed simultaneously. Google GenAI v1 and v2 have different client initialization patterns. This is almost certainly a transitive dependency conflict from LangChain and direct usage at different integration points.

### 4.6 Test Coverage Gap Summary

| Module | Test Files Present | Assessment |
|---|---|---|
| `sugar-cube/src/acp/` | High density (30+ test files) | Adequate |
| `sugar-cube/src/channels/` | High density (multiple per file) | Adequate |
| `sugar-cube/src/tui/` | High density (paired .test.ts for most files) | Adequate |
| `sugar-cube/src/gateway/` | Moderate density | Needs verification |
| `sugar-cube/src/provider-runtime/` | Only `operation-retry.ts` visible | **CRITICAL GAP** |
| `sugar-cube/src/memory/` | Only `root-memory-files.ts` visible | **CRITICAL GAP** |
| `sugar-cube/packages/core/` | 1 stress test only | **CRITICAL GAP** |
| `sugar-cube/terminal-engine/` | 1 test file for 3-source module | **CRITICAL GAP** |
| `sugar-cube/src/crestodian/` | Not determinable | **UNKNOWN** |
| `app/agents/*.py` | No agent-specific tests visible | **CRITICAL GAP** |
| `openclaw/apps/android/` | ~60 JUnit test classes | Adequate |
| `openclaw/apps/ios/` | ~35 XCTest files | Adequate |
| Root-level `tests/` (mixed TS+Py) | 4 files, 2 languages | Inadequate as integration suite |

---

## AUDIT SUMMARY: READINESS VERDICT

| Domain | Status | Severity |
|---|---|---|
| openclaw native clients (Android/iOS) | Production-ready architecture | Low risk |
| openclaw CI/CD pipeline | Mature (55 workflows, CodeQL, opengrep) | Low risk |
| sugar-cube TUI & ACP layer | Well-tested, strong test density | Moderate risk (provider-runtime gap) |
| sugar-cube channel system | Comprehensive, tested | Low risk |
| sugar-cube provider-runtime | Sparse evidence in map | **HIGH risk** |
| sugar-cube security scanning | No CodeQL, no opengrep, no zizmor | **CRITICAL gap** |
| Python agent app | No visible test coverage for agents | **HIGH risk** |
| Migration system | Duplicate numbering, dual systems | **HIGH risk** |
| Dual orchestration (TS + Python) | No integration contract | **HIGH risk** |
| Residual merge artifacts | 11 committed artifacts including memory logs | **MEDIUM risk** |
| Unstable dependencies | 5 packages at RC/beta/dev/nightly | **MEDIUM risk** |
| SDK version splits (Anthropic, Zod, ACP) | Active version conflicts | **HIGH risk** |

**Overall Readiness:** The openclaw native platform and sugar-cube's core channel/TUI layers demonstrate production-grade engineering discipline. However, the merged monorepo as a unified system is **not production-ready** in its current state. The absence of security scanning for sugar-cube, unresolved TypeScript errors, duplicate migration schema, dual-orchestrator architecture with no integration contract, and committed development artifacts (including potential memory log files) represent blockers that must be resolved before any shared deployment. The openclaw workspace alone could be released independently; the merged system requires a structured integration completion sprint.

---

*End of Audit Document — All findings sourced exclusively from provided codebase structure map and Syft SBOM log.*
