import { randomUUID } from 'node:crypto';
import type { ExecutionTrace } from '../execution/mock-detection.js';

export type ExecutionMessageType = 'task.created' | 'task.step' | 'task.result' | 'task.error';

export interface ExecutionMessage<TPayload = unknown> {
  id: string;
  type: ExecutionMessageType;
  timestamp: number;
  source: string;
  destination?: string;
  correlationId: string;
  payload: TPayload;
}

export function createExecutionMessage<TPayload>(params: {
  type: ExecutionMessageType;
  source: string;
  destination?: string;
  correlationId?: string;
  payload: TPayload;
}): ExecutionMessage<TPayload> {
  return {
    id: randomUUID(),
    type: params.type,
    timestamp: Date.now(),
    source: params.source,
    destination: params.destination,
    correlationId: params.correlationId ?? randomUUID(),
    payload: params.payload,
  };
}

export function executionTraceToMessages(trace: ExecutionTrace): ExecutionMessage[] {
  const correlationId = trace.taskId;
  const messages: ExecutionMessage[] = [
    createExecutionMessage({
      type: 'task.created',
      source: trace.agentId,
      correlationId,
      payload: {
        taskId: trace.taskId,
        agentId: trace.agentId,
        startTime: trace.startTime,
      },
    }),
  ];

  for (const step of trace.steps) {
    messages.push(
      createExecutionMessage({
        type: step.success ? 'task.step' : 'task.error',
        source: trace.agentId,
        correlationId,
        payload: {
          taskId: trace.taskId,
          stepId: step.id,
          action: step.action,
          input: step.input,
          output: step.output,
          duration: step.duration,
          error: step.error,
        },
      }),
    );
  }

  messages.push(
    createExecutionMessage({
      type: trace.steps.every((step) => step.success) ? 'task.result' : 'task.error',
      source: trace.agentId,
      correlationId,
      payload: {
        taskId: trace.taskId,
        agentId: trace.agentId,
        duration: trace.totalDuration,
        stateTransitions: trace.stateTransitions,
      },
    }),
  );

  return messages;
}
