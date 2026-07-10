/**
 * Sugar Cube Core Module
 * Terminal-First AI Coding Agent
 * 
 * Export all major subsystems
 */

// Security Core
export * from './security/index.js';

// Fuel System
export * from './fuel/index.js';

// Opia AI Providers
export * from './providers/opia/index.js';

// Ghost Workspace
export * from './ghost-workspace/index.js';

// Self-Healing Engine
export * from './self-healing/index.js';

// SugarHub Marketplace
export * from './marketplace/sugarhub/index.js';

// SugarGit
export * from './git/sugargit/index.js';

// Payments
export * from './payments/index.js';

// Terminal Engine
export * from './terminal-engine/index.js';
export * from './terminal-engine/cyber.js';

// Real execution runtime
export * from './execution/index.js';
export * from './orchestration/protocol.js';
export * from './prompts/system.js';

// Configuration
export { default as SUGAR_CUBE_CONFIG } from './config.js';

// Production platform foundation
export * from './operations/production-foundation.js';

// Version
export const VERSION = '2026.1.0';
export const BUILD_DATE = '2026-04-19';
export const FOUNDER = 'Eishit';
