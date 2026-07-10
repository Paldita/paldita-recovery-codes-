from pathlib import Path
import os

root = Path('sugar-cube')
src = root / 'src'

# Files in sugar-cube that should be wrapped to canonical src equivalents.
# Excludes files that already intentionally act as compatibility shims.
dupes = [
    'memory/context_builder.ts',
    'memory/core/registry.ts',
    'memory/core/router.ts',
    'memory/enhanced_manager.ts',
    'memory/feedback.ts',
    'memory/fusion.ts',
    'memory/guards.ts',
    'memory/layers/abstraction.ts',
    'memory/layers/episodic.ts',
    'memory/layers/failure_pattern.ts',
    'memory/layers/hindsight.ts',
    'memory/layers/langmem.ts',
    'memory/layers/mem_palace.ts',
    'memory/layers/mem0.ts',
    'memory/layers/procedural.ts',
    'memory/reranker.ts',
    'memory/signals/bus.ts',
    'memory/signals/processor.ts',
    'memory/types.ts',
    'orchestration/cli.ts',
    'orchestration/coordination/event_bus.ts',
    'orchestration/governance/engine.ts',
    'orchestration/runtime.ts',
    'orchestration/scheduler/fuel.ts',
    'orchestration/topology/manager.ts',
    'orchestration/tracing/collector.ts',
    'orchestration/types.ts',
]

for rel in dupes:
    root_path = root / rel
    src_path = src / rel
    if not root_path.exists():
        print(f'MISSING ROOT: {root_path}')
        continue
    if not src_path.exists():
        print(f'MISSING SRC: {src_path}')
        continue
    import_path = Path(os.path.relpath(src_path.with_suffix('.js'), start=root_path.parent)).as_posix()
    content = f"""// Canonical wrapper for legacy root file.
// This file preserves compatibility for imports from sugar-cube/{rel}

export * from '{import_path}';
"""
    root_path.write_text(content, encoding='utf-8')
    print(f'WROTE {root_path}')
