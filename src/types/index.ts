export interface Agent {
  name: string;
  execute(input: string): Promise<string>;
}

export interface GraphInput {
  request: string;
}

export interface PlannerOutput {
  plan: string;
  intent: string;
}

export interface ExecutorOutput {
  result: string;
  tool: string;
}

export interface ValidatorOutput {
  valid: boolean;
  errors: string[];
  summary: string;
}

export interface NodeResponse<T> {
  agent: string;
  data?: T;
  error?: string;
}

export interface GraphResult {
  input: GraphInput;
  planner: NodeResponse<PlannerOutput>;
  executor: NodeResponse<ExecutorOutput>;
  validator: NodeResponse<ValidatorOutput>;
}

export interface StructuredError {
  name: string;
  message: string;
  details?: string;
}

export interface Context {
  requestId: string;
  timestamp: number;
  userId?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
}
