export declare class OTXClient {
  async execute(input: {
    indicatorType?: string;
    indicatorValue?: string;
  }): Promise<{
    success: boolean;
    error?: string;
    data: any;
    input: Record<string, any>;
  }>;
}
