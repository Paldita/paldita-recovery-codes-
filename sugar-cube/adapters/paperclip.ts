import { promises as fs } from 'fs';
import path from 'path';

export interface PaperclipIssue {
  id: string;
  title: string;
  description: string;
  filePath: string;
  createdAt: string;
}

export class PaperclipIssueManager {
  private issueRoot: string;

  constructor(baseDir: string = process.cwd()) {
    this.issueRoot = path.resolve(baseDir, 'paperclip', 'paperclip', 'issues');
  }

  async listIssues(): Promise<PaperclipIssue[]> {
    await fs.mkdir(this.issueRoot, { recursive: true });
    const files = await fs.readdir(this.issueRoot);
    const issues: PaperclipIssue[] = [];

    for (const name of files) {
      const filePath = path.join(this.issueRoot, name);
      if (!name.endsWith('.md')) continue;
      const content = await fs.readFile(filePath, 'utf-8');
      const [titleLine, ...bodyLines] = content.split('\n');
      issues.push({
        id: path.basename(name, '.md'),
        title: titleLine.replace(/^#\s*/, '').trim() || `Issue ${name}`,
        description: bodyLines.join('\n').trim(),
        filePath: filePath,
        createdAt: (await fs.stat(filePath)).mtime.toISOString(),
      });
    }

    return issues.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createIssue(title: string, description: string): Promise<PaperclipIssue> {
    await fs.mkdir(this.issueRoot, { recursive: true });
    const issueId = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `issue-${Date.now()}`;
    const filePath = path.join(this.issueRoot, `${issueId}.md`);
    const body = `# ${title}\n\n${description.trim()}\n`;
    await fs.writeFile(filePath, body, 'utf-8');
    return {
      id: issueId,
      title,
      description,
      filePath,
      createdAt: new Date().toISOString(),
    };
  }

  async applyPatch(issueId: string, patch: string): Promise<void> {
    const filePath = path.join(this.issueRoot, `${issueId}.md`);
    const current = await fs.readFile(filePath, 'utf-8');
    await fs.writeFile(filePath, `${current}\n\n${patch.trim()}\n`, 'utf-8');
  }

  async searchIssues(query: string): Promise<PaperclipIssue[]> {
    const issues = await this.listIssues();
    const lowerQuery = query.toLowerCase();
    return issues.filter((issue) => issue.title.toLowerCase().includes(lowerQuery) || issue.description.toLowerCase().includes(lowerQuery));
  }
}
