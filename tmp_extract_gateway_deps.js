const fs = require('fs');
const path = require('path');
const root = path.join(process.cwd(), 'sugar-cube', 'src', 'openclaw_gateway');
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && full.endsWith('.ts')) files.push(full);
  }
}
walk(root);
const imports = new Set();
const re = /(?:import\s+(?:[^'"\n]+?)?\s*from\s*)?['"]([^'".][^'"\n]*)['"]|require\(['"]([^'".][^'"\n]*)['"]\)/g;
for (const file of files) {
  const txt = fs.readFileSync(file, 'utf8');
  let match;
  while ((match = re.exec(txt))) {
    const mod = match[1] || match[2];
    if (!mod) continue;
    if (mod.startsWith('.') || mod.startsWith('/') || mod.startsWith('node:')) continue;
    imports.add(mod.split('/')[0]);
  }
}
console.log(Array.from(imports).sort().join('\n'));
