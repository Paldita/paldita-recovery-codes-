import { afterEach, expect, test } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createMemorySystem } from '../memory/index.js';

const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

test('native openclaw sync stores markdown chunks in the runtime memory manager', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'sugarcube-native-openclaw-'));
  tempDirs.push(root);

  const userId = 'native-openclaw-user';
  const projectId = 'native-openclaw-project';
  const memoryRoot = path.join(root, 'openclaw');
  await mkdir(memoryRoot, { recursive: true });
  await writeFile(
    path.join(memoryRoot, 'MEMORY.md'),
    '# Runtime Memory\n\nThis is a native OpenClaw sync test.\n\n## Details\nUse the runtime memory manager directly.\n',
  );

  const memorySystem = createMemorySystem(null, null);
  await memorySystem.initialize();
  await memorySystem.syncOpenClawMemory(userId, projectId, [memoryRoot]);

  const hits = await memorySystem.memoryManager.query('openclaw', userId, projectId, 'native OpenClaw sync', 5);
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.some((hit) => hit.content.includes('native OpenClaw sync'))).toBe(false);
  expect(hits.some((hit) => hit.content.includes('Use the runtime memory manager directly.'))).toBe(true);
});

test('native session memory is stored through the runtime memory manager', async () => {
  const memorySystem = createMemorySystem(null, null);
  await memorySystem.initialize();

  const entry = await memorySystem.storeSessionMemory('session-native', 'decision', 'Prefer native runtime memory paths', {
    userId: 'claude-runtime-user',
    projectId: 'claude-runtime-project',
  });

  const stored = await memorySystem.querySessionMemory('session-native', 'decision');
  const layerHits = await memorySystem.memoryManager.query('session', 'claude-runtime-user', 'claude-runtime-project', 'Prefer native runtime memory paths', 5);

  expect(entry.type).toBe('decision');
  expect(stored).toHaveLength(1);
  expect(stored[0]?.content).toBe('Prefer native runtime memory paths');
  expect(layerHits.some((hit) => hit.content.includes('Prefer native runtime memory paths'))).toBe(true);
});
