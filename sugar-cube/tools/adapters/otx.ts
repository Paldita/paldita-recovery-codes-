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
          error: 'Missing required option: query or pulseId',
          metadata: { duration: Date.now() - startTime, tool: this.name }
        };
      }

      let url: string;
      const method = 'GET';

      if (pulseId) {
        // Correctly query specific pulse threat feeds using alphanumeric criteria
        url = `${this.baseUrl}/pulses/${this.sanitizePulseId(pulseId)}`;
      } else if (query) {
        // FIXED: Corrected path from 'search indicators' to 'search/indicators'
        // FIXED: Loosened query sanitization to preserve critical data formats like IPs and Hashes
        const safeQuery = this.sanitizeQuery(query);
        url = `${this.baseUrl}/search/indicators?q=${encodeURIComponent(safeQuery)}`;
      } else {
        return {
          success: false,
          error: 'Invalid request layout setup',
          metadata: { duration: Date.now() - startTime, tool: this.name }
        };
      }

      const response = await this.fetchWithTimeout(url, method, input.options);
      
      const isJson = response.headers.get('content-type')?.includes('application/json');
      const responseData = isJson ? await response.json().catch(() => ({})) : { raw: await response.text() };

      return {
        success: response.ok,
        data: responseData,
        error: response.ok ? undefined : `HTTP Status ${response.status}`,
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

  private sanitizePulseId(input: string): string {
    // Pulse IDs are strictly alphanumeric string tokens
    return input.replace(/[^a-zA-Z0-9]/g, '');
  }

  private sanitizeQuery(input: string): string {
    // FIXED: Preserves dots (IPs/Domains), colons (IPv6), forward slashes (URLs), and spaces
    return input.replace(/[^a-zA-Z0-9\-_.:/\s]/g, '');
  }
}
