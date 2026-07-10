import { describe, expect, it } from 'vitest';
import { SQLiteVectorAdapter } from '../memory/vector-adapter.js';

describe('sqlite vector adapter', () => {
  it('stores and retrieves semantically similar content', async () => {
    const adapter = new SQLiteVectorAdapter({ filePath: ':memory:' });
    await adapter.initialize();
    await adapter.upsert({ id: 'doc-1', content: 'ship deployment logs', metadata: { kind: 'ops' } });
    await adapter.upsert({ id: 'doc-2', content: 'release deployment trace', metadata: { kind: 'ops' } });

    const results = await adapter.search('deployment', 3);
    expect(results.some((result) => result.id === 'doc-1')).toBe(true);
    expect(results[0].score).toBeGreaterThan(0);
  });
});
