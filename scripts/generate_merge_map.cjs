const fs = require('fs');
const path = require('path');

function walk(root) {
  const files = [];
  function go(p) {
    for (const ent of fs.readdirSync(p, { withFileTypes: true })) {
      const cur = path.join(p, ent.name);
      if (ent.isDirectory()) go(cur);
      else if (ent.isFile()) files.push(path.relative(root, cur).replace(/\\/g, '/'));
    }
  }
  go(path.resolve(root));
  return files.sort();
}

const sugarRoot = 'sugar-cube/src/gateway';
const openRoot = 'openclaw/openclaw/src/gateway';
const sugarFiles = walk(sugarRoot);
const openFiles = walk(openRoot);
const sugarSet = new Set(sugarFiles);
const openSet = new Set(openFiles);
const onlyOpen = openFiles.filter((f) => !sugarSet.has(f));
const onlySugar = sugarFiles.filter((f) => !openSet.has(f));

function decideAction(rel) {
  const lower = rel.toLowerCase();
  if (lower.includes('.test.') || lower.includes('/test') || lower.includes('__tests__') || lower.includes('.spec.')) {
    return { action: 'skip', reason: 'test or spec file' };
  }
  if (lower.endsWith('.md') || lower.endsWith('.mdx')) {
    return { action: 'skip', reason: 'docs/markdown' };
  }
  if (lower.includes('live.test') || lower.includes('e2e')) {
    return { action: 'skip', reason: 'live/e2e test or harness' };
  }
  return { action: 'merge', reason: 'implementation file to merge' };
}

const reportLines = [];
reportLines.push('Merge Report - Sugar-Cube <- OpenClaw');
reportLines.push(`Date: ${new Date().toISOString()}`);
reportLines.push('');
reportLines.push(`sugar-cube gateway files: ${sugarFiles.length}`);
reportLines.push(`openclaw gateway files: ${openFiles.length}`);
reportLines.push(`open-only files (to consider): ${onlyOpen.length}`);
reportLines.push(`sugar-only files: ${onlySugar.length}`);
reportLines.push('');
reportLines.push('Per-file proposed actions:');

const items = [];
for (const f of onlyOpen) {
  const stat = fs.statSync(path.join(openRoot, f));
  const size = stat.size;
  const dec = decideAction(f);
  const target = path.join(sugarRoot, f).replace(/\\/g, '/');
  items.push({ file: f, size, action: dec.action, reason: dec.reason, target });
  reportLines.push(`${f} | ${dec.action} | ${dec.reason} | size=${size} bytes -> target: ${target}`);
}

reportLines.push('');
reportLines.push('Summary:');
reportLines.push(`Proposed merges: ${items.filter((i) => i.action === 'merge').length}`);
reportLines.push(`Proposed skips: ${items.filter((i) => i.action === 'skip').length}`);
reportLines.push('');
reportLines.push('Notes:');
reportLines.push('- Test, docs, and live/e2e files are marked skip by default.');
reportLines.push('- Implementation files (server, protocol, server-methods, methods) are marked merge.');
reportLines.push('- I will not modify or copy files until you confirm this plan.');

fs.mkdirSync('chat thread', { recursive: true });
fs.writeFileSync('chat thread/merge_report.txt', reportLines.join('\n'));
fs.writeFileSync('chat thread/merge_map.json', JSON.stringify(items, null, 2));
console.log('WROTE chat thread/merge_report.txt and chat thread/merge_map.json');
