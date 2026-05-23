#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const MAP_PATH = path.join(REPO_ROOT, 'chat thread', 'merge_map.normalized.json');
const SOURCE_ROOT = path.join(REPO_ROOT, 'openclaw', 'openclaw', 'src', 'gateway');
const BACKUP_ROOT = path.join(REPO_ROOT, 'merge-backup');

function usage() {
  console.log('Usage: node scripts/apply_merge_map.js [--apply]');
  console.log('  --apply   actually copy files (default: dry-run)');
  process.exit(1);
}

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');

if (!fs.existsSync(MAP_PATH)) {
  console.error('Merge map not found at', MAP_PATH);
  process.exit(2);
}

const map = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8'));
const report = { copied: [], skipped: [], missing: [], errors: [] };
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupRoot = path.join(BACKUP_ROOT, timestamp);

for (const entry of map) {
  try {
    if (entry.action !== 'merge') {
      report.skipped.push(entry);
      continue;
    }
    const src = path.join(SOURCE_ROOT, entry.file);
    const dest = path.join(REPO_ROOT, entry.target);

    if (!fs.existsSync(src)) {
      report.missing.push({ entry, src });
      continue;
    }

    const destDir = path.dirname(dest);
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

    if (fs.existsSync(dest)) {
      const bdest = path.join(backupRoot, entry.target);
      const bdir = path.dirname(bdest);
      if (!fs.existsSync(bdir)) fs.mkdirSync(bdir, { recursive: true });
      if (APPLY) fs.copyFileSync(dest, bdest);
      report.copied.push({ entry, overwritten: true, src, dest, backup: bdest });
    } else {
      report.copied.push({ entry, overwritten: false, src, dest });
    }

    if (APPLY) {
      fs.copyFileSync(src, dest);
    }
  } catch (err) {
    report.errors.push({ entry, error: String(err) });
  }
}

const outPath = path.join(REPO_ROOT, 'merge-apply-report.json');
fs.writeFileSync(outPath, JSON.stringify({ timestamp, apply: APPLY, report }, null, 2));

console.log('Done. Dry-run:', !APPLY, 'Report:', outPath);
if (report.missing.length) console.log('Missing source files:', report.missing.length);
if (report.errors.length) console.log('Errors:', report.errors.length);
