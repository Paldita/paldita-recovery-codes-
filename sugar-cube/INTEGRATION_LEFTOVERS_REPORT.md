# Sugar Cube Integration Leftovers Report

Date: 2026-05-18

## Merged Into Sugar Cube

- Claude Code patterns:
  - Effective system prompt precedence is now implemented in `prompts/system.ts`.
  - Worker execution now goes through `AIModelExecutor`, `WorkerPool`, mock detection, and execution reports before success is recorded.
  - PowerShell/shell command risk checks were added in `security/command-safety.ts`.

- OpenClaw patterns:
  - Provider fallback is now environment-driven in `execution/providers.ts`.
  - Typed execution messages were added in `orchestration/protocol.ts`.
  - The existing adapter registry remains the Sugar Cube boundary for OpenClaw memory sync/search.

- Ruflo patterns:
  - Dependency-aware, priority-aware task ordering and agent selection live in `execution/task-router.ts`.
  - Agent state, heartbeat, and metrics concepts were folded into `execution/lifecycle.ts`.

- Paperclip patterns:
  - Agent lifecycle accounting and cost/budget tracking now live in `execution/lifecycle.ts` and `execution/cost-tracker.ts`.
  - The package test script is deterministic: `vitest run tests --pool=threads`.

## Deleted After Absorption

These source archives were removed from inside `sugar-cube` because their useful patterns are now represented in Sugar Cube code and their raw trees broke TypeScript production checks:

- `sugar-cube/claude-code`
- `sugar-cube/paperclip`
- `sugar-cube/ruflo`

No raw `claude-code`, `paperclip`, or `ruflo` source archive remains under `sugar-cube`; only the thin Sugar Cube adapters remain:

- `sugar-cube/adapters/claude-code.ts`
- `sugar-cube/adapters/paperclip.ts`
- `sugar-cube/adapters/ruflo.ts`

## Leftover Repos And Recommended Use

- `openclaw/`
  - Deleted in this cleanup pass. All needed OpenClaw memory sync/search adapter patterns are already implemented in `sugar-cube`.
  - Any remaining OpenClaw materials should be mined from the current `sugar-cube` adapter and memory integration code rather than the external repo.

- `clawcode clone/`
  - Not merged in this pass.
  - Recommended next step: compare it against the now-merged Claude-style Sugar Cube prompt/execution path. Delete only after confirming no unique command, memory, or safety pattern remains.

- `loophole editor clone/`
  - Not merged in this pass.
  - Recommended use: mine only if Sugar Cube needs an editor UI, command palette, or workspace interaction model. Otherwise archive/delete later.

- Root planning docs: `SYSTEM_MERGER_ANALYSIS.md`, `INTEGRATION_BLUEPRINT.md`, `INTEGRATION_PATTERNS.md`
  - Keep as historical planning notes until the next cleanup pass.
  - Recommended next step: fold any remaining decisions into Sugar Cube docs, then delete the root copies.

- `sugar-cube/sugarcube-ts-errors.txt` and `sugar-cube/sugarcube-ts-raw.txt`
  - Old diagnostic artifacts. Current `type-check`, `test`, and `build` are green.
  - Safe to delete after you no longer need the historical error log.

## Verification

- `npm run type-check`: passed.
- `npm test`: passed, 3 files and 10 tests.
- `npm run build`: passed.
- `npm run lint`: passed.
