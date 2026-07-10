import json, os

inp = 'src-name-common-report.txt'
out = 'src-common-mapping.json'
res = []

if not os.path.exists(inp):
    raise SystemExit('missing input src-name-common-report.txt')

with open(inp, 'r', encoding='utf-8') as f:
    lines = [l.rstrip('\n') for l in f]

i = 0
while i < len(lines):
    line = lines[i]
    if line.startswith('FILE: '):
        name = line[len('FILE: '):]
        i += 1
        root = []
        nested = []
        if i < len(lines) and lines[i].strip().startswith('root/src'):
            i += 1
            while i < len(lines) and lines[i].startswith('    '):
                root.append(lines[i].strip())
                i += 1
        if i < len(lines) and lines[i].strip().startswith('sugar-cube/src'):
            i += 1
            while i < len(lines) and lines[i].startswith('    '):
                nested.append(lines[i].strip())
                i += 1
        res.append({'file': name, 'root': root, 'nested': nested})
    else:
        i += 1

with open(out, 'w', encoding='utf-8') as f:
    json.dump(res, f, indent=2)

print('wrote', out)
