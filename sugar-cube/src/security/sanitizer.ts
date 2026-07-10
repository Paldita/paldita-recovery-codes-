// filepath: src/security/sanitizer.ts
/**
 * InputSanitizer - Sanitize CLI and file path inputs
 */

export class InputSanitizer {
  // Allowed characters for paths
  private readonly safePathChars = /^[a-zA-Z0-9._\-/\\]+$/;
  
  // Allowed characters for commands
  private readonly safeCmdChars = /^[a-zA-Z0-9._\-/\\:]+$/;
  
  // Dangerous patterns
  private readonly dangerousPatterns = [
    /;\s*rm\s+-rf/i,
    /;\s*del\s+\/s/i,
    /\|\s*sh/i,
    /\$\(.*\)/,
    /`.*`/,
    /&&.*rm/i,
    /\|\|.*rm/i,
    /\bcurl\b.*\|\s*sh/i,
    /wget.*\|\s*sh/i
  ];

  /**
   * Sanitize a file path
   */
  sanitizePath(path: string): string | null {
    if (!path || path.length === 0) {
      return null;
    }
    
    // Check for null bytes
    if (path.includes('\0')) {
      return null;
    }
    
    // Check length
    if (path.length > 4096) {
      return null;
    }
    
    // Check characters
    if (!this.safePathChars.test(path)) {
      return null;
    }
    
    // Check for traversal attempts
    if (path.includes('..')) {
      return null;
    }
    
    return path;
  }

  /**
   * Sanitize a command
   */
  sanitizeCommand(cmd: string): string | null {
    if (!cmd || cmd.length === 0) {
      return null;
    }
    
    // Check for dangerous patterns
    for (const pattern of this.dangerousPatterns) {
      if (pattern.test(cmd)) {
        return null;
      }
    }
    
    // Check characters
    if (!this.safeCmdChars.test(cmd)) {
      return null;
    }
    
    return cmd;
  }

  /**
   * Sanitize a generic string input
   */
  sanitizeString(input: string, maxLength: number = 1000): string | null {
    if (!input || input.length === 0) {
      return null;
    }
    
    // Trim and check length
    const trimmed = input.trim();
    if (trimmed.length > maxLength) {
      return null;
    }
    
    // Check for null bytes
    if (trimmed.includes('\0')) {
      return null;
    }
    
    return trimmed;
  }

  /**
   * Validate project path is within allowed directories
   */
  validateProjectPath(path: string, allowedRoots: string[]): boolean {
    const sanitized = this.sanitizePath(path);
    if (!sanitized) return false;
    
    // Normalize path
    const normalized = sanitized.toLowerCase().replace(/\\/g, '/');
    
    for (const root of allowedRoots) {
      const rootNormalized = root.toLowerCase().replace(/\\/g, '/');
      if (normalized.startsWith(rootNormalized)) {
        return true;
      }
    }
    
    return false;
  }
}