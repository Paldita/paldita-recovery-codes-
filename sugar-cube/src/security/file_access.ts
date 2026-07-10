// filepath: src/security/file_access.ts
/**
 * FileAccessGuard - Restrict file system access
 */

export interface FileAccessRules {
  allowedExtensions: string[];
  maxFileSize: number;
  allowedDirectories: string[];
}

export class FileAccessGuard {
  private rules: FileAccessRules;
  private readonly defaultRules: FileAccessRules = {
    allowedExtensions: ['.tscn', '.gd', '.godot', '.ts', '.js', '.json', '.md', '.txt'],
    maxFileSize: 10 * 1024 * 1024, // 10MB
    allowedDirectories: []
  };

  constructor(rules?: Partial<FileAccessRules>) {
    this.rules = { ...this.defaultRules, ...rules };
  }

  /**
   * Check if file extension is allowed
   */
  isExtensionAllowed(path: string): boolean {
    const ext = this.getExtension(path);
    return this.rules.allowedExtensions.includes(ext.toLowerCase());
  }

  /**
   * Check if file size is within limits
   */
  isSizeAllowed(size: number): boolean {
    return size <= this.rules.maxFileSize;
  }

  /**
   * Check if path is in allowed directory
   */
  isDirectoryAllowed(path: string): boolean {
    if (this.rules.allowedDirectories.length === 0) {
      return true; // No restrictions
    }

    const normalized = path.toLowerCase().replace(/\\/g, '/');
    for (const dir of this.rules.allowedDirectories) {
      const dirNormalized = dir.toLowerCase().replace(/\\/g, '/');
      if (normalized.startsWith(dirNormalized)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Full validation of file access
   */
  validateAccess(path: string, size?: number): { allowed: boolean; reason?: string } {
    // Check extension
    if (!this.isExtensionAllowed(path)) {
      return { allowed: false, reason: 'Extension not allowed' };
    }

    // Check size if provided
    if (size !== undefined && !this.isSizeAllowed(size)) {
      return { allowed: false, reason: 'File too large' };
    }

    // Check directory
    if (!this.isDirectoryAllowed(path)) {
      return { allowed: false, reason: 'Directory not allowed' };
    }

    return { allowed: true };
  }

  /**
   * Get file extension
   */
  private getExtension(path: string): string {
    const lastDot = path.lastIndexOf('.');
    if (lastDot === -1) return '';
    return path.slice(lastDot);
  }

  /**
   * Update rules
   */
  setRules(rules: Partial<FileAccessRules>): void {
    this.rules = { ...this.rules, ...rules };
  }

  /**
   * Get current rules
   */
  getRules(): FileAccessRules {
    return { ...this.rules };
  }
}