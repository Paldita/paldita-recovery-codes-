import { afterEach, expect, test } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createSessionMemoryService } from '../memory/session-memory.ts';

const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

test('stores and queries session memories by session and type', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'sugarcube-session-memory-'));
  tempDirs.push(dir);

  const service = createSessionMemoryService(dir);

  await service.store('session-1', 'action', 'run npm test');
  await service.store('session-1', 'decision', 'prefer native runtime integration');
  await service.store('session-2', 'action', 'keep raw Claude source isolated');

  const sessionOneActions = await service.query('session-1', 'action');
  const sessionOneAll = await service.query('session-1');
  const sessionTwoActions = await service.query('session-2', 'action');

  expect(sessionOneActions).toHaveLength(1);
  expect(sessionOneActions[0]).toMatchObject({
    sessionId: 'session-1',
    type: 'action',
    content: 'run npm test',
  });
  expect(sessionOneAll).toHaveLength(2);
  expect(sessionTwoActions).toHaveLength(1);
  expect(sessionTwoActions[0]?.content).toBe('keep raw Claude source isolated');
});

test('persists session memories across service instances', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'sugarcube-session-memory-persist-'));
  tempDirs.push(dir);

  const first = createSessionMemoryService(dir);
  await first.store('session-3', 'artifact', 'native session memory module');

  const second = createSessionMemoryService(dir);
  const memories = await second.query('session-3');

  expect(memories).toHaveLength(1);
  expect(memories[0]).toMatchObject({
    sessionId: 'session-3',
    type: 'artifact',
    content: 'native session memory module',
  });
});

test('compacts session memories while preserving decisions and summaries', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'sugarcube-session-memory-compact-'));
  tempDirs.push(dir);

  const service = createSessionMemoryService(dir);
  await service.store('session-compact', 'action', 'run npm test', { importance: 0.2, tags: ['task'] });
  await service.store('session-compact', 'artifact', 'generated report', { importance: 0.5, tags: ['artifact'] });
  await service.store('session-compact', 'decision', 'prefer native session memory', { importance: 0.95, tags: ['decision'] });
  await service.store('session-compact', 'error', 'first run failed due missing dependency', { importance: 0.9, tags: ['error'] });

  const summary = await service.compact('session-compact', { keepRecent: 1, minImportance: 0.5 });

  const memories = await service.query('session-compact');

  expect(summary.sessionId).toBe('session-compact');
  expect(summary.entriesRemoved).toBeGreaterThan(0);
  expect(summary.summary).toContain('Compacted');
  expect(memories.some((entry) => entry.type === 'summary')).toBe(true);
  expect(memories.some((entry) => entry.content === 'prefer native session memory')).toBe(true);
  expect(memories.some((entry) => entry.content === 'first run failed due missing dependency')).toBe(true);
});
