import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { Client } from 'pg';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function loadEnvironmentFile(): void {
  const candidates = [
    path.join(repoRoot, '.env'),
    path.resolve(process.cwd(), '.env'),
  ];

  for (const filePath of [...new Set(candidates)]) {
    if (!existsSync(filePath)) {
      continue;
    }

    const content = readFileSync(filePath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) {
        continue;
      }

      const normalized = line.startsWith('export ') ? line.slice(7) : line;
      const separator = normalized.indexOf('=');
      if (separator <= 0) {
        continue;
      }

      const key = normalized.slice(0, separator).trim();
      const value = normalized.slice(separator + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  }
}

loadEnvironmentFile();

const migrationPath = path.join(repoRoot, 'migrations', '010_production_foundation.sql');
const sqlitePath = process.env.SQLITE_DB_PATH ?? path.join(repoRoot, '.sugar', 'sugarcube-local.db');
const sqliteSchemaPath = path.join(repoRoot, 'sugar-cube', 'db', 'sqlite-production.sql');

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(/;\s*\n?/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

async function initializePostgres(): Promise<void> {
  const connectionString = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    console.warn('PostgreSQL bootstrap skipped: DATABASE_URL/SUPABASE_DB_URL not set.');
    return;
  }

  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  try {
    const migrationSql = readFileSync(migrationPath, 'utf8');
    const statements = splitSqlStatements(migrationSql);
    for (const statement of statements) {
      await client.query(statement);
    }
    console.log(`PostgreSQL bootstrap applied from ${path.relative(repoRoot, migrationPath)}.`);
  } finally {
    await client.end();
  }
}

function initializeSqlite(): void {
  mkdirSync(path.dirname(sqlitePath), { recursive: true });
  const db = new Database(sqlitePath);
  db.pragma('journal_mode = WAL');
  const schemaSql = readFileSync(sqliteSchemaPath, 'utf8');
  for (const statement of splitSqlStatements(schemaSql)) {
    db.exec(statement);
  }

  const row = db.prepare('SELECT COUNT(*) as count FROM local_sync_state').get() as { count: number };
  console.log(`SQLite bootstrap completed at ${sqlitePath} (local_sync_state rows: ${row.count}).`);
  db.close();
}

async function initializeRedis(): Promise<void> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!restUrl || !token) {
    console.warn('Redis bootstrap skipped: UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN not set.');
    return;
  }

  const response = await fetch(`${restUrl}/ping`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`Redis ping failed: ${response.status} ${body}`);
  }
  console.log(`Redis bootstrap verified: ${body}`);
}

async function main(): Promise<void> {
  await initializePostgres();
  initializeSqlite();
  await initializeRedis();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
