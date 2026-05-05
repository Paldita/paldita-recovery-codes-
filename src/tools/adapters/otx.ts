// filepath: src/tools/adapters/otx.ts
import type { ToolAdapter, AdapterInput, AdapterOutput } from './index.js';

const DEFAULT_TIMEOUT = 15000; // 15 seconds
const OTX_API_BASE = 'https://otx.alienvault.com/api/v1';

export class OTXClient implements ToolAdapter {
  name = 'otx';

  private apiKey: string;
  private baseUrl: string;

  constructor(apiKey?: string) {
    this.apiKey = apiKey || process.env.OTX_API_KEY || '';
    this.baseUrl = OTX_API_BASE;
  }

  async execute(input: AdapterInput): Promise<AdapterOutput> {
    const startTime = Date.now();

    if (!this.apiKey) {
      return {
        success: false,
        error: 'OTX API key not configured. Set OTX_API_KEY environment variable.',
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    }

    try {
      const query = input.query;
      const pulseId = input.options?.pulseId as string;

      if (!query && !pulseId) {
        return {
          success: false,
          error: 'Missing required: query or pulseId',
          metadata: { duration: Date.now() - startTime, tool: this.name }
        };
      }

      let url: string;
      let method = 'GET';

      if (pulseId) {
        // Get specific pulse
        url = `${this.baseUrl}/pulse/${this.sanitizeInput(pulseId)}`;
      } else if (query) {
        // Search indicators
        url = `${this.baseUrl}/search indicators?query=${encodeURIComponent(this.sanitizeInput(query))}`;
      } else {
        return {
          success: false,
          error: 'Invalid request: must provide query or pulseId',
          metadata: { duration: Date.now() - startTime, tool: this.name }
        };
      }

      const response = await this.fetchWithTimeout(url, method, input.options);
      
      return {
        success: response.ok,
        data: await response.json().catch(() => ({})),
        error: response.ok ? undefined : `HTTP ${response.status}`,
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'OTX API request failed',
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    }
  }

  private async fetchWithTimeout(
    url: string,
    method: string,
    options?: Record<string, unknown>
  ): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          'X-OTX-API-KEY': this.apiKey,
          'Content-Type': 'application/json'
        },
        signal: controller.signal
      });
      return response;
    } finally {
      clearTimeout(timeout);
    }
  }

  private sanitizeInput(input: string): string {
    // Remove any characters that could be used for injection
    return input.replace(/[^a-zA-Z0-9\-_]/g, '');
  }
}