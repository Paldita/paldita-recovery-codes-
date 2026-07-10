import os, hashlib
from collections import defaultdict
import pathlib

root = pathlib.Path(os.path.abspath('.'))
ignore_dirs = {'node_modules', '.git', '.venv', '.pytest_cache', '.github', 'dist', 'build', 'docker', 'openclaw_apps', 'codeql-cli'}
exts = {'.ts', '.tsx', '.js', '.json', '.md', '.txt'}

files = []
for fp in root.rglob('*'):
    try:
        if not fp.is_file():
            continue
        if fp.suffix.lower() not in exts:
            continue
        parts = set(fp.parts)
        if parts & ignore_dirs:
            continue
        rel = str(fp.relative_to(root))
        files.append((rel, fp))
    except Exception:
        continue

by_name = defaultdict(list)
by_hash = defaultdict(list)

for rel, fp in files:
    by_name[os.path.basename(rel)].append((rel, fp.stat().st_size))

# compute hashes but skip very large files >10MB to avoid long runtime; mark them
for rel, fp in files:
    size = fp.stat().st_size
    if size > 10 * 1024 * 1024:
        h = f'SKIP-LARGE-{size}'
    else:
        try:
            sha = hashlib.sha256()
            with fp.open('rb') as f:
                for chunk in iter(lambda: f.read(8192), b''):
                    sha.update(chunk)
            h = sha.hexdigest()
        except Exception:
            h = 'ERROR'
    by_hash[h].append((rel, os.path.basename(rel), size))

with open('duplicate-file-analysis.txt', 'w', encoding='utf-8') as out:
    out.write('Duplicate filenames:\n')
    for name, items in sorted(by_name.items(), key=lambda x: (-len(x[1]), x[0])):
        if len(items) > 1:
            out.write(f'FILE: {name} ({len(items)} copies)\n')
            for rel, size in items:
                out.write(f'  - {rel} size={size}\n')
            out.write('\n')
    out.write('\nDuplicate content (hashes):\n')
    for h, items in sorted(by_hash.items(), key=lambda x: (-len(x[1]), x[0])):
        if len(items) > 1:
            out.write(f'HASH: {h} ({len(items)} copies)\n')
            for rel, name, size in items:
                out.write(f'  - {rel} ({name}) size={size}\n')
            out.write('\n')

print('wrote duplicate-file-analysis.txt')
