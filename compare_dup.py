import difflib
import os

files = [
    'memory/index.ts',
    'memory/types.ts',
    'orchestration/cli.ts',
    'orchestration/coordination/event_bus.ts',
    'orchestration/governance/engine.ts',
    'orchestration/topology/manager.ts',
]
root_base = 'sugar-cube'
src_base = os.path.join('sugar-cube', 'src')

for rel in files:
    root_path = os.path.join(root_base, rel)
    src_path = os.path.join(src_base, rel)
    print('---', rel, '---')
    if os.path.exists(src_path):
        with open(root_path, 'r', encoding='utf-8', errors='replace') as f:
            root_lines = f.readlines()
        with open(src_path, 'r', encoding='utf-8', errors='replace') as f:
            src_lines = f.readlines()
        diff = list(difflib.unified_diff(root_lines, src_lines, fromfile='root/' + rel, tofile='src/' + rel, n=3))
        if not diff:
            print('IDENTICAL')
        else:
            print(''.join(diff[:80]))
            if len(diff) > 80:
                print('...')
    else:
        print('MISSING src', src_path)
