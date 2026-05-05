/**
 * Terminal UI Configuration
 * White background, black text, single gray accent
 * Exactly like Claude Code interaction model
 * Uses Bubble Tea from OpenCode, restyled
 */

export interface TerminalTheme {
  background: string; // white
  text: string; // black
  accent: string; // subtle gray
  border: string;
}

export const SUGAR_CUBE_THEME: TerminalTheme = {
  background: '#FFFFFF',
  text: '#000000',
  accent: '#D3D3D3',
  border: '#E0E0E0',
};

export interface TerminalLayout {
  header: {
    modelName: string; // top right
    fuelBalance: string; // top right next to model
    contextUsage: string; // "156/4096 tokens"
  };
  middle: {
    agentResponse: string;
    toolCalls: Array<{
      name: string;
      status: 'pending' | 'executing' | 'done';
      output?: string;
    }>;
  };
  footer: {
    userPrompt: string;
  };
}

/**
 * Terminal UI commands (sc or sugarcube CLI)
 */
export const CLI_COMMANDS = {
  start: 'sc',
  alias: 'sugarcube',
  interactive: 'sc --interactive', // default mode
  file: 'sc <file>', // analyze file
  command: 'sc <command>', // execute system command
  models: 'sc --models', // list available models
  status: 'sc --status', // show health/fuel/session
  config: 'sc --config', // edit settings
  logout: 'sc --logout',
};

/**
 * Terminal spinner styles (newspaper theme)
 */
export const SPINNERS = {
  thinking: '⠋ Thinking...',
  executing: '⠙ Executing...',
  testing: '⠹ Testing...',
  done: '✓',
  error: '✗',
};

/**
 * Terminal output styles
 */
export function formatResponse(role: 'agent' | 'error' | 'tool', message: string): string {
  switch (role) {
    case 'agent':
      return message; // plain black text
    case 'error':
      return `✗ ${message}`; // error prefix
    case 'tool':
      return `→ ${message}`; // tool indicator
    default:
      return message;
  }
}

/**
 * Show diff before applying changes
 */
export function formatDiff(oldContent: string, newContent: string): string {
  const oldLines = oldContent.split('\n');
  const newLines = newContent.split('\n');
  let output = '';

  for (let i = 0; i < Math.max(oldLines.length, newLines.length); i++) {
    const old = oldLines[i] ?? '';
    const neu = newLines[i] ?? '';
    if (old !== neu) {
      output += `- ${old}\n`;
      output += `+ ${neu}\n`;
    }
  }

  return output;
}
