import os
import re

root = os.getcwd()
exclude_dirs = {
    'node_modules',
    '.venv',
    '.git',
    '.pytest_cache',
    '.merge-backup-20260529T210954',
    'merge-backup',
    'src-backup',
    'src-backup-2026-05-28',
    'sugar-cube-backup-2026-05-28',
    'docs-removed-20260529T210954',
}
file_counts = {}
next_counts = {}
patterns = [
    re.compile(p, re.I)
    for p in [
        r'todo',
        r'fixme',
        r'placeholder',
        r'mock',
        r'stub',
        r'dev-fallback',
        r'@ts-ignore',
        r'console\.log',
        r'debugger',
        r'unsafe',
        r'password',
        r'secret',
    ]
]
pattern_hits = {p.pattern: 0 for p in patterns}
pattern_samples = {p.pattern: [] for p in patterns}

processed_files = 0
for dirpath, dirnames, filenames in os.walk(root):
    rel = os.path.relpath(dirpath, root)
    parts = rel.split(os.sep)
    if any(part in exclude_dirs for part in parts if part != '.'):
        dirnames[:] = []
        continue
    if 'backup' in rel.lower() and rel != '.':
        dirnames[:] = []
        continue

    top = parts[0] if parts[0] != '.' else '.'
    top = top or '.'
    for f in filenames:
        ext = os.path.splitext(f)[1].lower() or '<none>'
        file_counts[ext] = file_counts.get(ext, 0) + 1
        next_counts[top] = next_counts.get(top, 0) + 1
        path = os.path.join(dirpath, f)
        if ext in {
            '.ts',
            '.js',
            '.py',
            '.go',
            '.md',
            '.txt',
            '.swift',
            '.kt',
            '.yaml',
            '.yml',
            '.sh',
            '.ps1',
            '.json',
        }:
            processed_files += 1
            try:
                with open(path, 'r', encoding='utf-8', errors='ignore') as fh:
                    text = fh.read()
            except Exception:
                continue
            for p in patterns:
                if p.search(text):
                    pattern_hits[p.pattern] += 1
                    if len(pattern_samples[p.pattern]) < 5:
                        pattern_samples[p.pattern].append(path)
            if processed_files % 1000 == 0:
                print(f'processed_files={processed_files}', flush=True)

print('TOTAL_PROCESSED_FILES', processed_files)
print('TOP_DIR_COUNTS')
for k, v in sorted(next_counts.items(), key=lambda x: -x[1])[:50]:
    print(f'{k}: {v}')

print('EXT_COUNTS')
for k, v in sorted(file_counts.items(), key=lambda x: -x[1])[:50]:
    print(f'{k}: {v}')

print('PATTERN_HITS')
for k, v in pattern_hits.items():
    print(f'{k}: {v}')

print('SAMPLES')
for k, v in pattern_samples.items():
    print(f'{k}: {v}')
