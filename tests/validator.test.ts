import { describe, expect, it } from 'vitest';
import { validateResult } from '../src/core/validator.js';

describe('validateResult', () => {
  it('accepts direct translation output such as Bonjour', () => {
    const result = validateResult('Bonjour', 'translate');

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects empty translation output', () => {
    const result = validateResult('   ', 'translate');

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Execution returned an empty result.');
  });
});
