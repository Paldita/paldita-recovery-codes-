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

export declare class GodotAdapter {
  constructor(initialState?: Partial<GodotPipelineState>);
  getState(): GodotPipelineState;
  execute(input: GodotExecuteInput): Promise<{
    success: boolean;
    error?: string;
    data: any;
    input: GodotExecuteInput;
  }>;
}
