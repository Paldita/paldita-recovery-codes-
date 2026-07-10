import os, hashlib
from collections import defaultdict
root = os.path.abspath('.')
ignore_dirs = {'node_modules', '.git', '.venv', '.pytest_cache', '.github', 'dist', 'build', 'docker', 'openclaw_apps', 'codeql-cli'}
entries=[]
for dirpath, dirnames, filenames in os.walk(root):
    rel = os.path.relpath(dirpath, root)
    if rel == '.':
        parts=[]
    else:
        parts=rel.split(os.sep)
    if parts and parts[0] in ignore_dirs:
        dirnames[:] = []
        continue
    for fname in filenames:
        if not fname.endswith(('.ts','.tsx','.js','.json','.md','.txt')):
            continue
        full=os.path.join(dirpath,fname)
        try:
            with open(full,'rb') as f:
                data=f.read()
        except Exception:
            continue
        h=hashlib.sha256(data).hexdigest()
        entries.append((os.path.relpath(full,root),fname,h,len(data)))
by_name=defaultdict(list)
by_hash=defaultdict(list)
for rel,name,h,size in entries:
    by_name[name].append((rel,h,size))
    by_hash[h].append((rel,name,size))
root_dups=[(name,sorted(files)) for name,files in by_name.items() if len(files)>1]
content_dups=[(h,sorted(files)) for h,files in by_hash.items() if len(files)>1]
root_dups.sort(key=lambda x:(-len(x[1]),x[0]))
content_dups.sort(key=lambda x:(-len(x[1]),x[1][0][0]))
with open('duplicate-file-analysis.txt','w',encoding='utf-8') as f:
    f.write('Duplicate filenames across workspace:\n')
    for name,files in root_dups:
        f.write(f'FILE: {name} ({len(files)} copies)\n')
        for rel,h,size in files:
            f.write(f'  - {rel} hash={h[:12]} size={size}\n')
        f.write('\n')
    f.write('\nDuplicate content hashes across workspace:\n')
    for h,files in content_dups:
        f.write(f'HASH: {h} ({len(files)} copies)\n')
        for rel,name,size in files:
            f.write(f'  - {rel} ({name}) size={size}\n')
        f.write('\n')
print('written duplicate-file-analysis.txt with', len(root_dups), 'filename duplicates and', len(content_dups), 'content duplicates')
