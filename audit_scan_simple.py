import os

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

print('TOP_DIR_COUNTS')
for k, v in sorted(next_counts.items(), key=lambda x: -x[1])[:50]:
    print(f'{k}: {v}')

print('EXT_COUNTS')
for k, v in sorted(file_counts.items(), key=lambda x: -x[1])[:50]:
    print(f'{k}: {v}')
