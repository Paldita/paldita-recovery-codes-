import { afterEach, describe, expect, it } from 'vitest';
import { createSessionManager } from '../security/session.js';

describe('session security hardening', () => {
  const previousNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
  });

  it('rejects weak secrets in production mode', () => {
    process.env.NODE_ENV = 'production';
    expect(() => createSessionManager('secret', '')).toThrow(/strong/i);
  });
});
