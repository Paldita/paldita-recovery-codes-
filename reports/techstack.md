# the tech behind foundation

This report summarizes the actual Sugar Cube implementation from the `sugar-cube/` folder only. It excludes the `clawcode clone/` and `loophole editor clone/` folders and focuses on the runtime and architecture visible in the codebase.

## Core platform

- Language: TypeScript targeting Node.js 20
- Runtime: Node.js + ESM modules
- Web server: Fastify
- WebSocket: `ws`
- CLI: `commander`
- Environment config: `dotenv`

## Package and build

- Root runtime package: `sugar-cube/package.json`
- Bundled output directory: `dist`
- Build tooling: TypeScript compiler (`tsc`), `ts-node` for local CLI development
- Test tooling: `vitest`
- Linting: `eslint` with `@typescript-eslint`

## Database and state

- Primary database: PostgreSQL
- Node PostgreSQL client: `pg`
- Memory subsystem: semantic memory stored in PostgreSQL with vector embeddings
- Memory embedding service: local Ollama via the `providers/opia` provider
- Redis: session storage, rate limiting, refresh token storage, lockout support

## AI model provider

- Primary AI integration: local Ollama inference
- Opia provider: `sugar-cube/providers/opia/client.ts`
- Supported model classes: `fast`, `smart`, `deep`, `voice`, `vision`
- Embeddings: local Ollama embeddings endpoint used for vector memory
- Fallback behavior: chain through available Opia models on failure

## Fuel and metering

- Fuel system exists in `sugar-cube/fuel/` and `sugar-cube/agents/orchestrator.ts`
- Fuel lifecycle: reserve → job run → commit or release refund
- Transaction model: PostgreSQL atomic operations with `SELECT FOR UPDATE` semantics
- Audit: append-only fuel/audit logs configured in database schema
- Agent orchestration reserves fuel per task and releases on error

## Security

- Session management: JWT access token + refresh token rotation
- JWT support: HS256 or RS256 signing
- Refresh tokens: one-time-use, stored in Redis or in-memory fallback
- Security walls: path validation, network whitelist, rate limiting, environment protection
- Instruction signing: HMAC-SHA256 is referenced in config and implemented as a security pattern

## Architecture

- Main runtime: Node.js backend for auth, fuel, payments, memory, and AI orchestration
- Modular design: separate concerns under `security/`, `fuel/`, `providers/`, `agents/`, `ghost-workspace/`, and `self-healing/`
- Runtime bootstrap: `sugar-cube/runtime.ts` configures database, Redis, memory system, and Ollama health checks
- Agent orchestration: `sugar-cube/agents/orchestrator.ts` handles multi-step agent tasks and fuel accounting

## Dependencies

- `axios`
- `commander`
- `dotenv`
- `fastify`
- `pg`
- `redis`
- `uuid`
- `ws`
- `typescript`, `ts-node`, `eslint`, `vitest`

## Notable implementation details

- `sugar-cube/memory/index.ts` uses local Ollama embeddings and PostgreSQL `vector` type for similarity search
- `sugar-cube/providers/opia/client.ts` contains the actual Ollama HTTP integration and fuel cost enforcement
- `sugar-cube/security/session.ts` contains a complete JWT + refresh token session manager
- `sugar-cube/security/walls.ts` implements path/network whitelist and environment file protection
- `sugar-cube/cli.ts` exposes terminal-first agent controls, fuel status, and local health checks

## Excluded content

- External clone folders `clawcode clone/` and `loophole editor clone/` are ignored for this report
- The report is based on the actual Sugar Cube code present under `sugar-cube/`

## Deletion note

An attempt was made to delete `clawcode clone/`, but the removal failed because a file or directory inside `clawcode clone/claw-code/rust` is locked by another process on Windows (`WinError 32`). The report is therefore generated from the remaining verified code.
