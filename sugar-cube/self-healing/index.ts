/**
 * Self-Healing Engine Module
 * Error classification and auto-recovery
 */

export {
  classifyError,
  autoFixError,
  checkHealth,
  reportError,
  waitForUserDecision,
  type ErrorClass,
  type ClassifiedError,
  type HealthStatus,
} from './error-handler.js';
