export declare class GhidraAdapter {
  async execute(input: {
    binaryName?: string;
    binariesDir?: string;
    scriptName?: string;
    projectDir?: string;
    projectName?: string;
    scriptPath?: string;
    callbackUrl?: string;
    timeoutMs?: number;
  }): Promise<{
    success: boolean;
    error?: string;
    data: any;
    input: Record<string, any>;
  }>;
}
