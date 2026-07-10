import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { MemoryRecord } from '../memory/adapters.js';
import { MemoryManager } from '../memory/index.js';

export interface MemoryFileEntry {
  path: string;
  absPath: string;
  mtimeMs: number;
  size: number;
  hash: string;
  kind?: 'markdown' | 'multimodal';
}

export interface MemoryChunk {
  startLine: number;
  endLine: number;
  text: string;
  hash: string;
}

const CHARS_PER_TOKEN_ESTIMATE = 4;

export class OpenClawIntegration {
  private sourceDir: string;
  private readonly CHUNK_SIZE_TOKENS = 512;
  private readonly CHUNK_OVERLAP_TOKENS = 64;

  constructor(private memoryManager: MemoryManager, baseDir: string = process.cwd()) {
    this.sourceDir = path.resolve(baseDir, 'openclaw');
  }

  /**
   * Discover all memory files (.md files in memory/ or MEMORY.md root)
   */
  async discoverMemoryFiles(extraPaths?: string[]): Promise<MemoryFileEntry[]> {
    const files: MemoryFileEntry[] = [];
    const memoryFile = path.join(this.sourceDir, 'MEMORY.md');
    const altMemoryFile = path.join(this.sourceDir, 'memory.md');
    const memoryDir = path.join(this.sourceDir, 'memory');

    // Add root MEMORY.md files
    for (const candidate of [memoryFile, altMemoryFile]) {
      try {
        const stat = await fs.stat(candidate);
        if (stat.isFile()) {
          const content = await fs.readFile(candidate, 'utf-8');
          files.push({
            path: path.relative(this.sourceDir, candidate),
            absPath: candidate,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            hash: this.hashText(content),
            kind: 'markdown',
          });
        }
      } catch {
        // Optional memory file is absent or unreadable.
      }
    }

    // Add memory/ directory files
    try {
      const stat = await fs.stat(memoryDir);
      if (stat.isDirectory()) {
        const found = await this.walkDir(memoryDir);
        files.push(...found);
      }
    } catch {
      // Optional memory directory is absent or unreadable.
    }

    // Add extra paths
    if (extraPaths) {
      for (const extraPath of extraPaths) {
        try {
          const resolved = path.isAbsolute(extraPath) ? extraPath : path.resolve(this.sourceDir, extraPath);
          const stat = await fs.stat(resolved);
          if (stat.isDirectory()) {
            const found = await this.walkDir(resolved);
            files.push(...found);
          } else if (stat.isFile() && resolved.endsWith('.md')) {
            const content = await fs.readFile(resolved, 'utf-8');
            files.push({
              path: path.relative(this.sourceDir, resolved),
              absPath: resolved,
              mtimeMs: stat.mtimeMs,
              size: stat.size,
              hash: this.hashText(content),
              kind: 'markdown',
            });
          }
        } catch {
          // Ignore invalid optional extra paths.
        }
      }
    }

    return files;
  }

  /**
   * Chunk markdown text with token-aware splitting and overlap
   */
  chunkMarkdown(content: string): MemoryChunk[] {
    const lines = content.split('\n');
    if (lines.length === 0) return [];

    const maxChars = Math.max(32, this.CHUNK_SIZE_TOKENS * CHARS_PER_TOKEN_ESTIMATE);
    const overlapChars = Math.max(0, this.CHUNK_OVERLAP_TOKENS * CHARS_PER_TOKEN_ESTIMATE);
    const chunks: MemoryChunk[] = [];

    let current: Array<{ line: string; lineNo: number }> = [];
    let currentChars = 0;

    const flush = () => {
      if (current.length === 0) return;
      const firstEntry = current[0];
      const lastEntry = current[current.length - 1];
      if (!firstEntry || !lastEntry) return;
      const text = current.map((entry) => entry.line).join('\n');
      chunks.push({
        startLine: firstEntry.lineNo,
        endLine: lastEntry.lineNo,
        text,
        hash: this.hashText(text),
      });
    };

    const carryOverlap = () => {
      if (overlapChars <= 0 || current.length === 0) {
        current = [];
        currentChars = 0;
        return;
      }
      let acc = 0;
      const kept: Array<{ line: string; lineNo: number }> = [];
      for (let i = current.length - 1; i >= 0; i -= 1) {
        const entry = current[i];
        if (!entry) continue;
        acc += entry.line.length + 1;
        kept.unshift(entry);
        if (acc >= overlapChars) break;
      }
      current = kept;
      currentChars = kept.reduce((sum, entry) => sum + entry.line.length + 1, 0);
    };

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? '';
      const lineNo = i + 1;
      const lineSize = line.length + 1;
      if (currentChars + lineSize > maxChars && current.length > 0) {
        flush();
        carryOverlap();
      }
      current.push({ line, lineNo });
      currentChars += lineSize;
    }
    flush();
    return chunks;
  }

  /**
   * Sync memory files to the memory manager
   */
  async syncMemory(userId: string, projectId: string | null, extraPaths?: string[]): Promise<number> {
    const fileEntries = await this.discoverMemoryFiles(extraPaths);
    let count = 0;

    for (const entry of fileEntries) {
      try {
        const content = await fs.readFile(entry.absPath, 'utf-8');
        const chunks = this.chunkMarkdown(content);

        for (const chunk of chunks) {
          const record: MemoryRecord = {
            id: `${userId}:${entry.path}:${chunk.startLine}-${chunk.endLine}`,
            userId,
            projectId,
            layer: 'semantic',
            content: chunk.text,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            metadata: {
              path: entry.path,
              source: 'openclaw',
              startLine: chunk.startLine,
              endLine: chunk.endLine,
              fileHash: entry.hash,
              chunkHash: chunk.hash,
            },
          };
          await this.memoryManager.put('openclaw', record);
          count += 1;
        }
      } catch (err) {
        console.warn(`Failed to sync ${entry.path}:`, err);
      }
    }

    return count;
  }

  /**
   * Search memory records by query
   */
  async search(userId: string, projectId: string | null, queryText: string, topK = 5) {
    return this.memoryManager.query('openclaw', userId, projectId, queryText, topK);
  }

  /**
   * Walk directory and collect markdown files
   */
  private async walkDir(dir: string): Promise<MemoryFileEntry[]> {
    const files: MemoryFileEntry[] = [];
    const entries = await fs.readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      try {
        if (entry.isDirectory()) {
          files.push(...(await this.walkDir(fullPath)));
        } else if (entry.isFile() && entry.name.endsWith('.md')) {
          const stat = await fs.stat(fullPath);
          const content = await fs.readFile(fullPath, 'utf-8');
          files.push({
            path: path.relative(this.sourceDir, fullPath),
            absPath: fullPath,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            hash: this.hashText(content),
            kind: 'markdown',
          });
        }
      } catch {
        // Ignore unreadable files while scanning optional memory sources.
      }
    }

    return files;
  }

  /**
   * Hash text using SHA256
   */
  private hashText(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  /**
   * Legacy recursiveFiles method for backwards compatibility
   */
  private async recursiveFiles(dir: string, extension: string): Promise<string[]> {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      const child = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await this.recursiveFiles(child, extension)));
      } else if (entry.isFile() && child.endsWith(extension)) {
        files.push(child);
      }
    }
    return files;
  }
}
