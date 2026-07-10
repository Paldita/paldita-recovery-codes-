import os
root = os.path.abspath('.')
paths = {
    'root_src': os.path.join(root, 'src'),
    'nested_src': os.path.join(root, 'sugar-cube', 'src')
}
all_files = {}
for key, base in paths.items():
    if not os.path.isdir(base):
        continue
    for dirpath, _, filenames in os.walk(base):
        for fname in filenames:
            if not fname.endswith(('.ts', '.tsx', '.js', '.json', '.md', '.txt')):
                continue
            rel = os.path.relpath(os.path.join(dirpath, fname), base)
            all_files.setdefault((key, fname), []).append(rel)
common = []
for fname in {name for _, name in all_files}:
    if ('root_src', fname) in all_files and ('nested_src', fname) in all_files:
        common.append((fname, sorted(all_files[('root_src', fname)]), sorted(all_files[('nested_src', fname)])))
with open('src-name-common-report.txt', 'w', encoding='utf-8') as f:
    f.write(f'common count: {len(common)}\n')
    for fname, root_rel, nested_rel in common:
        f.write(f'FILE: {fname}\n')
        f.write('  root/src:\n')
        for r in root_rel[:50]:
            f.write(f'    {r}\n')
        f.write('  sugar-cube/src:\n')
        for r in nested_rel[:50]:
            f.write(f'    {r}\n')
        f.write('\n')
print('wrote src-name-common-report.txt')
