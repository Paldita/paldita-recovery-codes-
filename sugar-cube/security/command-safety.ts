export type CommandSafetyBehavior = 'allow' | 'ask' | 'block';

export interface CommandSafetyFinding {
  pattern: string;
  message: string;
  behavior: CommandSafetyBehavior;
}

export interface CommandSafetyResult {
  behavior: CommandSafetyBehavior;
  findings: CommandSafetyFinding[];
}

const BLOCK_PATTERNS: Array<{ pattern: RegExp; key: string; message: string }> = [
  { pattern: /\brm\s+-rf\s+(?:\/|\*|~)\b/i, key: 'recursive-delete-root', message: 'Deletes a broad filesystem root' },
  { pattern: /\bRemove-Item\b[\s\S]*\b-Recurse\b[\s\S]*(?:\bC:\\\b|\$HOME|~|\*)/i, key: 'powershell-recursive-delete-root', message: 'Recursively deletes a broad filesystem path' },
  { pattern: /\bformat-volume\b|\bClear-Disk\b|\bRemove-Partition\b/i, key: 'disk-destruction', message: 'Modifies or destroys disk partitions' },
];

const ASK_PATTERNS: Array<{ pattern: RegExp; key: string; message: string }> = [
  { pattern: /\bInvoke-Expression\b|\biex\b/i, key: 'invoke-expression', message: 'Executes dynamically constructed PowerShell code' },
  { pattern: /\b-EncodedCommand\b|\s-e(?:ncodedcommand)?\b/i, key: 'encoded-command', message: 'Uses encoded command text that hides intent' },
  { pattern: /\b(?:Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b[\s\S]*\|\s*(?:Invoke-Expression|iex)\b/i, key: 'download-cradle', message: 'Downloads and executes remote code' },
  { pattern: /\b(?:certutil|bitsadmin)\b[\s\S]*(?:urlcache|\/transfer)/i, key: 'download-utility', message: 'Uses a Windows download utility' },
  { pattern: /\bStart-Process\b[\s\S]*\b-Verb\b[\s\S]*\bRunAs\b/i, key: 'privilege-escalation', message: 'Requests elevated privileges' },
  { pattern: /\bschtasks\b[\s\S]*(?:\/create|\/change|-create|-change)/i, key: 'scheduled-task', message: 'Creates or modifies scheduled task persistence' },
  { pattern: /\bNew-Object\b[\s\S]*\b-ComObject\b/i, key: 'com-object', message: 'Instantiates a COM object with possible execution capabilities' },
  { pattern: /\bAdd-Type\b/i, key: 'add-type', message: 'Compiles or loads .NET code at runtime' },
  { pattern: /\bSet-Alias\b|\bNew-Alias\b|\bSet-Variable\b|\bNew-Variable\b/i, key: 'runtime-state', message: 'Changes shell state that can affect later commands' },
];

export function analyzeCommandSafety(command: string): CommandSafetyResult {
  const findings: CommandSafetyFinding[] = [];

  for (const rule of BLOCK_PATTERNS) {
    if (rule.pattern.test(command)) {
      findings.push({ pattern: rule.key, message: rule.message, behavior: 'block' });
    }
  }

  for (const rule of ASK_PATTERNS) {
    if (rule.pattern.test(command)) {
      findings.push({ pattern: rule.key, message: rule.message, behavior: 'ask' });
    }
  }

  const behavior: CommandSafetyBehavior = findings.some((finding) => finding.behavior === 'block')
    ? 'block'
    : findings.some((finding) => finding.behavior === 'ask')
      ? 'ask'
      : 'allow';

  return { behavior, findings };
}
