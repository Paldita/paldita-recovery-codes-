/**
 * Sugar Cube Security Core Module
 * Hand-written security files: instruction, session, device, calculator, walls
 */

export { createInstructionSigner, createInstructionVerifier } from './instruction.js';
export type { SignedInstruction, InstructionSigner, InstructionVerifier } from './instruction.js';

export { createSessionManager } from './session.js';
export type { SessionToken, SessionManager } from './session.js';

export {
  getDeviceFingerprint,
  bindDeviceToUser,
  verifyDeviceBinding,
} from './device.js';
export type { DeviceFingerprint, TrustCard } from './device.js';

export { initializeSecurityWalls, lockoutIp, isIpLocked } from './walls.js';
export type { SecurityEvent, SecurityWalls } from './walls.js';

export {
  createSecurityLayer,
  InputSanitizer,
  ExecutionGuard,
  FileAccessGuard,
} from './guards.js';
export type { ExecutionLimits, FileAccessRules } from './guards.js';

export { verifyFrameSignature, computeTestHmac } from './hmac-verify.js';
export type { SignedFrame, HmacVerificationResult } from './hmac-verify.js';

export { analyzeCommandSafety } from './command-safety.js';
export type { CommandSafetyBehavior, CommandSafetyFinding, CommandSafetyResult } from './command-safety.js';
