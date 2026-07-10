import os, hashlib
root_base = os.path.join('sugar-cube')
src_base = os.path.join('sugar-cube','src')
paths = []
for root_dir in ['memory','orchestration']:
    for dirpath, _, filenames in os.walk(os.path.join(root_base, root_dir)):
        for fn in filenames:
            if fn.endswith('.ts'):
                rel = os.path.relpath(os.path.join(dirpath, fn), root_base)
                src_path = os.path.join(src_base, rel)
                if os.path.exists(src_path):
                    with open(os.path.join(root_base, rel), 'rb') as f:
                        root_bytes = f.read()
                    with open(src_path, 'rb') as f:
                        src_bytes = f.read()
                    same = hashlib.sha256(root_bytes).hexdigest() == hashlib.sha256(src_bytes).hexdigest()
                    paths.append((rel, same))
for rel, same in sorted(paths):
    print(rel, same)
print('count', len(paths))
