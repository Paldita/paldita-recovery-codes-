#!/usr/bin/env python3
"""
Merge `sugar-cube/src` into top-level `src/` (prefer sugar-cube files),
backup originals to `.merge-backup-<timestamp>/`, and move non-report
`.md`/`.txt` files to `docs-removed-<timestamp>/`.

Usage: python merge_to_root.py
"""

import os
import shutil
from pathlib import Path
from datetime import datetime

ROOT = Path.cwd()
SUGAR_SRC = ROOT / 'sugar-cube' / 'src'
ROOT_SRC = ROOT / 'src'

now = datetime.now().strftime('%Y%m%dT%H%M%S')
BACKUP_DIR = ROOT / f'.merge-backup-{now}'
DOCS_REMOVED = ROOT / f'docs-removed-{now}'

KEEP_DOC_KEYWORDS = [
    'report', 'consolidation', 'checklist', 'summary', 'final', 'delivery', 'executive'
]
KEEP_FILENAMES = ['README.md', 'LICENSE', 'LICENSE.md', 'package.json']

stats = {
    'files_copied': 0,
    'files_backed_up': 0,
    'docs_moved': 0,
}

os.makedirs(BACKUP_DIR, exist_ok=True)

def backup_path_for_target(target: Path) -> Path:
    rel = target.relative_to(ROOT)
    dest = BACKUP_DIR / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    return dest

# Step 1: copy/overwrite files from sugar-cube/src -> src (backup existing)
if not SUGAR_SRC.exists():
    print(f"No sugar-cube/src found at {SUGAR_SRC}. Nothing to merge.")
else:
    for src_root, dirs, files in os.walk(SUGAR_SRC):
        for f in files:
            src_file = Path(src_root) / f
            rel = src_file.relative_to(SUGAR_SRC)
            dest_file = ROOT_SRC / rel
            dest_file.parent.mkdir(parents=True, exist_ok=True)

            if dest_file.exists():
                bak = backup_path_for_target(dest_file)
                shutil.copy2(dest_file, bak)
                stats['files_backed_up'] += 1

            shutil.copy2(src_file, dest_file)
            stats['files_copied'] += 1

    # Move original sugar-cube/src into backup (so no duplicates remain)
    target_backup = BACKUP_DIR / 'sugar-cube-src'
    try:
        shutil.move(str(SUGAR_SRC), str(target_backup))
    except Exception:
        # fallback to copy then remove
        shutil.copytree(SUGAR_SRC, target_backup)
        shutil.rmtree(SUGAR_SRC)

# Step 2: Move non-report .md and .txt files to docs-removed
for root, dirs, files in os.walk(ROOT):
    # skip backup dirs
    if BACKUP_DIR.name in root or DOCS_REMOVED.name in root:
        continue
    for f in files:
        path = Path(root) / f
        lower = f.lower()
        if path.suffix.lower() in ['.md', '.txt']:
            keep = False
            if f in KEEP_FILENAMES:
                keep = True
            else:
                for kw in KEEP_DOC_KEYWORDS:
                    if kw in lower:
                        keep = True
                        break
            if not keep:
                dest = DOCS_REMOVED / path.relative_to(ROOT)
                dest.parent.mkdir(parents=True, exist_ok=True)
                try:
                    shutil.move(str(path), str(dest))
                    stats['docs_moved'] += 1
                except Exception as e:
                    print(f"Failed to move {path}: {e}")

# Step 3: Ensure src/index.ts exports exist (if sugar index was copied it will be present)
idx = ROOT_SRC / 'index.ts'
if not idx.exists():
    # create a simple re-export index for top-level folders that have index.ts
    entries = []
    for child in sorted(ROOT_SRC.iterdir()):
        if child.is_dir():
            cand = child / 'index.ts'
            if cand.exists():
                entries.append(child.name)
    if entries:
        with open(idx, 'w', encoding='utf-8') as f:
            f.write('// Auto-generated index.ts (merged from sugar-cube)\n')
            for name in entries:
                f.write(f"export * from './{name}/index.js';\\n")
        print(f"Created {idx} with {len(entries)} re-exports.")

# Step 4: Summary
print('\nMerge summary:')
print(f"  Files copied from sugar-cube/src into src: {stats['files_copied']}")
print(f"  Existing files backed up to {BACKUP_DIR}: {stats['files_backed_up']}")
print(f"  MD/TXT files moved to {DOCS_REMOVED}: {stats['docs_moved']}")
print(f"Backup directory: {BACKUP_DIR}")
print(f"Docs removed backup: {DOCS_REMOVED}")
print('Done.')
