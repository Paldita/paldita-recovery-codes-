export type GodotPipelineState = {
  currentStatus: string;
  otxAlertCount: number;
  ghidraAnalysisDone: boolean;
  extractedFunctions: Array<{
    name: string;
    entry_point: string;
    is_throttled?: boolean;
  }>;
  lastError?: string;
  lastUpdatedAt?: string;
};

export type GodotExecuteInput =
  | {
      action: 'publishStatus';
      payload: Partial<Pick<GodotPipelineState, 'currentStatus' | 'otxAlertCount' | 'lastError'>>;
    }
  | {
      action: 'publishGhidraResult';
      payload: {
        extractedFunctions: GodotPipelineState['extractedFunctions'];
      };
    }
  | {
      action: 'publishError';
      payload: { error: string };
    }
  | {
      action: 'getState';
      payload?: never;
    };

export class GodotAdapter {
  private state: GodotPipelineState;

  constructor(initialState?: Partial<GodotPipelineState>) {
    this.state = {
      currentStatus: 'Idle',
      otxAlertCount: 0,
      ghidraAnalysisDone: false,
      extractedFunctions: [],
      lastError: undefined,
      lastUpdatedAt: new Date().toISOString(),
      ...(initialState ?? {}),
    };
  }

  getState(): GodotPipelineState {
    return this.state;
  }

  async execute(input: GodotExecuteInput) {
    try {
      if (!input?.action) {
        return { success: false, error: 'Missing action in input.', data: null, input };
      }

      if (input.action === 'publishStatus') {
        this.state = {
          ...this.state,
          ...input.payload,
          lastUpdatedAt: new Date().toISOString(),
        };
        return { success: true, data: this.state, input };
      }

      if (input.action === 'publishGhidraResult') {
        this.state = {
          ...this.state,
          ghidraAnalysisDone: true,
          extractedFunctions: input.payload.extractedFunctions ?? [],
          currentStatus: 'Ghidra completed successfully. Results integrated.',
          lastUpdatedAt: new Date().toISOString(),
          lastError: undefined,
        };
        return { success: true, data: this.state, input };
      }

      if (input.action === 'publishError') {
        this.state = {
          ...this.state,
          currentStatus: 'Pipeline error',
          lastError: input.payload.error,
          lastUpdatedAt: new Date().toISOString(),
        };
        return { success: false, error: input.payload.error, data: this.state, input };
      }

      if (input.action === 'getState') {
        return { success: true, data: this.state, input };
      }

      return { success: false, error: `Unknown action: ${(input as any).action}`, data: null, input };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message ?? String(err),
        data: null,
        input,
      };
    }
  }
}
