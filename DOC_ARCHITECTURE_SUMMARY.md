# Documentation and Architecture Summary

## Source Documents Reviewed
- `CLAUDE_CODE_RESEARCH_AND_SUGAR_CUBE_ARCHITECTURE_REPORT.txt`
- `sugar_cube_thread.txt`
- `sugar-cube/README.md`

## Key Architecture Principles
- **Native runtime first**: Sugar Cube should remain a native runtime platform, not a thin clone of Claude Code.
- **Claude Code as research only**: Claude Code and OpenClaw should be treated as capability sources and pattern references, not the canonical implementation.
- **Explicit boundaries**: Preserve separation between runtime core, session/context layer, memory layers, policy/governance, adapters, and external integrations.
- **No adapter-driven core**: Avoid importing or re-encoding Claude Code command internals, tool implementations, or adapter shims as the core runtime.

## Current Sugar Cube Architecture
- **Core runtime**: `main-engine.ts`, `runtime.ts`, and `sugar-cube/cli.ts` provide the main engine and entrypoints.
- **Memory**: `memory/index.ts`, `memory/adapters.ts`, and `memory/session-memory.ts` implement a layered memory system plus native session persistence.
- **Security**: `security/` contains a security stack with device binding, HMAC verification, session auth, and wall-based request guarding.
- **Orchestration**: `orchestration/` includes topology, governance, event bus, scheduler, and tracing for task coordination.
- **Adapters and providers**: `adapters/` and `providers/` expose external systems such as OpenClaw, Paperclip, Ruflo, and Ollama.
- **Gateway/plugin surface**: Large plugin/gateway surface exists in the repository; external tool integration should be absorbed through these runtime boundaries.

## Important Runtime Behaviors
- **Session memory is native**: The report explicitly notes `memory/session-memory.ts` is wired directly into the native runtime and should remain canonical.
- **Layered memory retrieval**: The current memory model is aligned with research-backed layers: semantic, episodic, procedural, hindsight/failure, session, tool state.
- **Policy-first safety**: Permissioning is best implemented as a thin policy layer on top of existing security and gateway infrastructure.
- **Context compaction**: Long session risk is managed by compaction, not blind resets; preserve relevant task state, decisions, and tool traces.
- **External integrations are bounded**: OpenClaw, Paperclip, Ruflo, and other services should remain explicit integration points behind stable runtime contracts.

## Findings Relevant to Merge Strategy
- Sugar Cube already has a **correct native boundary** in place: session memory and runtime entrypoints are native implementations.
- The project has already **removed the ClaudeCodeAdapter from the adapter registry** in alignment with the architecture principle.
- The most valuable absorption from Claude/OpenClaw is **operating model and safety patterns**, not direct source copying.
- `root/src` should be evaluated by implementation behavior, not by filename similarity.
- The merge should preserve Sugar Cube’s **runtime identity** and only import value-add capabilities that fit existing boundaries.

## Recommended Review Sequence
1. Compare `root/src/security/*` with `sugar-cube/security/*` at the implementation level.
2. Compare `root/src/memory/*` with `sugar-cube/memory/*`, focusing on exact behavior, retrieval, scoring, and persistence.
3. Compare `root/src/orchestration/*` with `sugar-cube/orchestration/*`, focusing on runtime semantics, event flows, and governance.
4. Evaluate `root/src/adapters` and tool integration logic only after core runtime/memory/security classification.

## Summary Conclusion
Sugar Cube should not treat `root/src` as a source of equivalent implementation by default. Each legacy file must be compared against Sugar Cube’s actual exports, classes, methods, and runtime behavior.

The next step is to perform the implementation-level comparison of every file under `root/src` using the architecture guidance above.
