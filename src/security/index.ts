// filepath: src/security/index.ts
/**
 * Security Layer
 * 
 * InputSanitizer - CLI and file path sanitization
 * ExecutionGuard - Timeouts and execution limits
 * FileAccessGuard - Directory and file restrictions
 */

export { InputSanitizer } from './sanitizer.js';
export { ExecutionGuard, type ExecutionLimits, GuardedProcess } from './execution.js';
export { FileAccessGuard, type FileAccessRules } from './file_access.js';

/**
 * Create default security layer
 */
import { InputSanitizer } from './sanitizer.js';
import { ExecutionGuard } from './execution.js';
import { FileAccessGuard } from './file_access.js';

export function createSecurityLayer() {
  return {
    sanitizer: new InputSanitizer(),
    executionGuard: new ExecutionGuard(),
    fileGuard: new FileAccessGuard()
  };
}