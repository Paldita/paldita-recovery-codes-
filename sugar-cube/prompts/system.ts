import type { AgentTemplate } from '../agents/orchestrator.js';

export interface SystemPromptInput {
  defaultPrompt?: string[];
  template?: Pick<AgentTemplate, 'name' | 'systemPrompt' | 'toolsAllowed'>;
  customSystemPrompt?: string;
  appendSystemPrompt?: string;
  overrideSystemPrompt?: string | null;
}

export const DEFAULT_SUGAR_CUBE_SYSTEM_PROMPT = [
  'You are Sugar Cube, a terminal-first AI coding agent.',
  'Do real work through the configured execution engine; never claim success for planned, skipped, simulated, or placeholder work.',
  'When file edits are requested, return complete file-change objects only when the exact final content is known.',
  'If a provider, tool, permission, or dependency is unavailable, report the failure clearly instead of inventing completion.',
  'Keep output concise, operational, and grounded in the task evidence available to the agent.',
];

/**
 * Prompt precedence mirrors production agent runtimes: an override replaces the
 * stack, a selected agent template replaces the default, and appended policy is
 * always last so operator constraints remain visible.
 */
export function buildEffectiveSystemPrompt(input: SystemPromptInput = {}): string {
  if (input.overrideSystemPrompt?.trim()) {
    return input.overrideSystemPrompt.trim();
  }

  const base = input.template?.systemPrompt
    ? [
        `Agent profile: ${input.template.name}`,
        input.template.systemPrompt,
        `Allowed tools: ${input.template.toolsAllowed.join(', ') || 'none'}`,
      ]
    : input.customSystemPrompt?.trim()
      ? [input.customSystemPrompt.trim()]
      : input.defaultPrompt ?? DEFAULT_SUGAR_CUBE_SYSTEM_PROMPT;

  return [...base, ...(input.appendSystemPrompt?.trim() ? [input.appendSystemPrompt.trim()] : [])]
    .filter(Boolean)
    .join('\n');
}

export function buildWorkerSystemPrompt(params: {
  template?: Pick<AgentTemplate, 'name' | 'systemPrompt' | 'toolsAllowed'>;
  taskTitle: string;
  targetFile?: string;
}): string {
  return buildEffectiveSystemPrompt({
    template: params.template,
    appendSystemPrompt: [
      `Current subtask: ${params.taskTitle}`,
      params.targetFile ? `Target file: ${params.targetFile}` : undefined,
      'Return either a direct result summary or a JSON array of proposed file changes.',
      'A proposed file change must have filePath, content, and optional description fields.',
      'Do not use markdown fences around JSON file-change output.',
    ]
      .filter(Boolean)
      .join('\n'),
  });
}
