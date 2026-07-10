from pathlib import Path
import os
import re

base = Path(r'D:\New folder')
roots = ['sugar-cube', 'src', 'app', 'tests', 'migrations']
exclude_dirs = {'node_modules', 'merge-backup', 'sugar-cube-backup-2026-05-28', 'src-backup', 'docs-removed-20260529T210954', '.venv', '.git'}
pattern = re.compile(r'TODO|FIXME|UNIMPLEMENTED|fake|stub|mock|placeholder|devsecret|change-me|dev-fallback|DEV_', re.IGNORECASE)
allowed_suffixes = {'.ts', '.tsx', '.js', '.jsx', '.py', '.md', '.json', '.yaml', '.yml'}
results = {}

for root_name in roots:
    root = base / root_name
    if not root.exists():
        continue
    for dirpath, dirnames, filenames in os.walk(root, topdown=True):
        dirnames[:] = [d for d in dirnames if d not in exclude_dirs]
        if any(part in exclude_dirs for part in Path(dirpath).parts):
            continue
        for filename in filenames:
            suffix = Path(filename).suffix.lower()
            if suffix not in allowed_suffixes:
                continue
            file_path = Path(dirpath) / filename
            if any(part in exclude_dirs for part in file_path.parts):
                continue
            try:
                text = file_path.read_text(encoding='utf-8', errors='ignore')
            except Exception:
                continue
            if pattern.search(text):
                results[file_path] = len(pattern.findall(text))

for file_path, count in sorted(results.items(), key=lambda x: x[1], reverse=True)[:120]:
    print(count, file_path)
print('TOTAL files with markers:', len(results))
