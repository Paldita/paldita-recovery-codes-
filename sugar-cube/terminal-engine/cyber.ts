import fs from 'node:fs/promises';
import path from 'node:path';

export type CyberToolId = 'otx' | 'virustotal' | 'sigma' | 'mitre-attack' | 'anyrun' | 'zeek' | 'splunk';

export interface CyberToolDefinition {
  id: CyberToolId;
  name: string;
  capability: string;
  env?: string[];
  defaultUrl?: string;
  description: string;
}

export interface CyberQueryOptions {
  indicatorType?: IndicatorType;
  limit?: number;
  splunkIndex?: string;
  splunkSearch?: string;
}

export interface CyberToolResult {
  tool: CyberToolId;
  ok: boolean;
  summary: string;
  source?: string;
  data?: unknown;
  nextSteps?: string[];
}

export type IndicatorType = 'ip' | 'domain' | 'url' | 'hash' | 'cve' | 'attack-technique' | 'unknown';

export const CYBER_TOOLS: CyberToolDefinition[] = [
  {
    id: 'otx',
    name: 'AlienVault OTX',
    capability: 'Threat intelligence',
    env: ['OTX_API_KEY'],
    defaultUrl: 'https://otx.alienvault.com',
    description: 'Looks up IPs, domains, URLs, hashes, and CVEs in AlienVault Open Threat Exchange.',
  },
  {
    id: 'virustotal',
    name: 'VirusTotal',
    capability: 'Malware analysis',
    env: ['VIRUSTOTAL_API_KEY'],
    defaultUrl: 'https://www.virustotal.com',
    description: 'Queries VirusTotal v3 for reputation and malware analysis on files, URLs, IPs, and domains.',
  },
  {
    id: 'sigma',
    name: 'Sigma HQ',
    capability: 'Detection rules',
    defaultUrl: 'https://github.com/SigmaHQ/sigma',
    description: 'Builds Sigma HQ rule discovery links for ATT&CK techniques, products, and indicators.',
  },
  {
    id: 'mitre-attack',
    name: 'MITRE ATT&CK',
    capability: 'ATT&CK mapping',
    defaultUrl: 'https://attack.mitre.org',
    description: 'Maps technique IDs to official MITRE ATT&CK pages and search targets.',
  },
  {
    id: 'anyrun',
    name: 'ANY.RUN',
    capability: 'Sandbox analysis',
    env: ['ANYRUN_API_KEY', 'ANYRUN_API_URL'],
    defaultUrl: 'https://any.run',
    description: 'Prepares sandbox-analysis lookups and can call a custom ANY.RUN-compatible API endpoint.',
  },
  {
    id: 'zeek',
    name: 'Zeek',
    capability: 'Network telemetry',
    env: ['ZEEK_LOG_DIR'],
    description: 'Reads local Zeek logs such as conn.log, dns.log, and http.log for telemetry matches.',
  },
  {
    id: 'splunk',
    name: 'Splunk',
    capability: 'SIEM integration',
    env: ['SPLUNK_BASE_URL', 'SPLUNK_TOKEN'],
    description: 'Runs Splunk REST API searches against configured indexes.',
  },
];

export function getCyberToolDefinitions(): CyberToolDefinition[] {
  return CYBER_TOOLS.map((tool) => ({ ...tool, env: tool.env ? [...tool.env] : undefined }));
}

export function detectIndicatorType(value: string): IndicatorType {
  const input = value.trim();
  if (/^T\d{4}(?:\.\d{3})?$/i.test(input)) return 'attack-technique';
  if (/^CVE-\d{4}-\d{4,}$/i.test(input)) return 'cve';
  if (/^(?:[a-f0-9]{32}|[a-f0-9]{40}|[a-f0-9]{64})$/i.test(input)) return 'hash';
  if (/^(?:https?:\/\/)/i.test(input)) return 'url';
  if (/^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(input)) return 'ip';
  if (/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(input)) return 'domain';
  return 'unknown';
}

export async function queryCyberTool(tool: CyberToolId, target: string, options: CyberQueryOptions = {}): Promise<CyberToolResult> {
  const indicatorType = options.indicatorType ?? detectIndicatorType(target);
  switch (tool) {
    case 'otx':
      return queryOtx(target, indicatorType);
    case 'virustotal':
      return queryVirusTotal(target, indicatorType);
    case 'sigma':
      return querySigma(target);
    case 'mitre-attack':
      return queryMitreAttack(target);
    case 'anyrun':
      return queryAnyRun(target);
    case 'zeek':
      return queryZeek(target, options);
    case 'splunk':
      return querySplunk(target, options);
    default:
      return {
        tool,
        ok: false,
        summary: `Unsupported cyber tool: ${tool}`,
      };
  }
}

export async function investigateIndicator(target: string, options: CyberQueryOptions = {}): Promise<CyberToolResult[]> {
  const tools: CyberToolId[] = ['otx', 'virustotal', 'mitre-attack', 'sigma', 'zeek', 'splunk', 'anyrun'];
  const results: CyberToolResult[] = [];
  for (const tool of tools) {
    results.push(await queryCyberTool(tool, target, options));
  }
  return results;
}

async function queryOtx(target: string, indicatorType: IndicatorType): Promise<CyberToolResult> {
  const apiKey = process.env.OTX_API_KEY;
  if (!apiKey) return missingKey('otx', 'OTX_API_KEY');

  const otxType = toOtxIndicatorType(indicatorType);
  if (!otxType) {
    return {
      tool: 'otx',
      ok: false,
      summary: `AlienVault OTX does not know how to query indicator type "${indicatorType}".`,
      nextSteps: ['Use an IP, domain, URL, file hash, or CVE.'],
    };
  }

  const encoded = encodeURIComponent(target.trim());
  const url = `https://otx.alienvault.com/api/v1/indicators/${otxType}/${encoded}/general`;
  const response = await fetchJson(url, { headers: { 'X-OTX-API-KEY': apiKey } });
  if (!response.ok) return responseToResult('otx', response, url);

  const data: any = response.data;
  const pulseCount = Array.isArray(data?.pulse_info?.pulses) ? data.pulse_info.pulses.length : data?.pulse_info?.count ?? 0;
  return {
    tool: 'otx',
    ok: true,
    source: url,
    summary: `AlienVault OTX returned ${pulseCount} related pulse(s) for ${target}.`,
    data,
  };
}

async function queryVirusTotal(target: string, indicatorType: IndicatorType): Promise<CyberToolResult> {
  const apiKey = process.env.VIRUSTOTAL_API_KEY;
  if (!apiKey) return missingKey('virustotal', 'VIRUSTOTAL_API_KEY');

  const resource = toVirusTotalResource(indicatorType, target);
  if (!resource) {
    return {
      tool: 'virustotal',
      ok: false,
      summary: `VirusTotal does not know how to query indicator type "${indicatorType}".`,
      nextSteps: ['Use an IP, domain, URL, or MD5/SHA1/SHA256 hash.'],
    };
  }

  const url = `https://www.virustotal.com/api/v3/${resource}`;
  const response = await fetchJson(url, { headers: { 'x-apikey': apiKey } });
  if (!response.ok) return responseToResult('virustotal', response, url);

  const data: any = response.data;
  const stats = data?.data?.attributes?.last_analysis_stats;
  const statText = stats ? ` malicious=${stats.malicious ?? 0}, suspicious=${stats.suspicious ?? 0}, harmless=${stats.harmless ?? 0}` : '';
  return {
    tool: 'virustotal',
    ok: true,
    source: url,
    summary: `VirusTotal lookup completed for ${target}.${statText}`,
    data,
  };
}

async function querySigma(target: string): Promise<CyberToolResult> {
  const search = encodeURIComponent(target.trim());
  const url = `https://github.com/SigmaHQ/sigma/search?q=${search}&type=code`;
  return {
    tool: 'sigma',
    ok: true,
    source: url,
    summary: `Sigma HQ rule discovery link prepared for "${target}".`,
    data: { repository: 'SigmaHQ/sigma', searchUrl: url },
    nextSteps: ['Open the search URL or use it as analyst context for converting matching Sigma rules into SIEM detections.'],
  };
}

async function queryMitreAttack(target: string): Promise<CyberToolResult> {
  const trimmed = target.trim().toUpperCase();
  const techniqueMatch = trimmed.match(/^T\d{4}(?:\.\d{3})?$/);
  const source = techniqueMatch ? techniqueUrl(trimmed) : `https://attack.mitre.org/search/?q=${encodeURIComponent(target.trim())}`;
  return {
    tool: 'mitre-attack',
    ok: true,
    source,
    summary: techniqueMatch ? `MITRE ATT&CK technique page prepared for ${trimmed}.` : `MITRE ATT&CK search prepared for "${target}".`,
    data: { source },
  };
}

async function queryAnyRun(target: string): Promise<CyberToolResult> {
  const apiKey = process.env.ANYRUN_API_KEY;
  const customEndpoint = process.env.ANYRUN_API_URL;
  if (!apiKey || !customEndpoint) {
    return {
      tool: 'anyrun',
      ok: false,
      summary: 'ANY.RUN sandbox lookup is not configured.',
      source: `https://any.run/report/${encodeURIComponent(target.trim())}`,
      nextSteps: ['Set ANYRUN_API_KEY and ANYRUN_API_URL to enable automated sandbox API calls.'],
    };
  }

  const separator = customEndpoint.includes('?') ? '&' : '?';
  const url = `${customEndpoint}${separator}query=${encodeURIComponent(target.trim())}`;
  const response = await fetchJson(url, { headers: { Authorization: `Bearer ${apiKey}` } });
  if (!response.ok) return responseToResult('anyrun', response, url);
  return {
    tool: 'anyrun',
    ok: true,
    source: url,
    summary: `ANY.RUN-compatible sandbox lookup completed for ${target}.`,
    data: response.data,
  };
}

async function queryZeek(target: string, options: CyberQueryOptions): Promise<CyberToolResult> {
  const logDir = process.env.ZEEK_LOG_DIR;
  if (!logDir) return missingKey('zeek', 'ZEEK_LOG_DIR');

  const limit = options.limit ?? 20;
  const matches: Array<Record<string, unknown>> = [];
  const files = await fs.readdir(logDir).catch(() => []);
  const logFiles = files.filter((file) => file.endsWith('.log')).slice(0, 50);

  for (const file of logFiles) {
    if (matches.length >= limit) break;
    const fullPath = path.join(logDir, file);
    const text = await fs.readFile(fullPath, 'utf-8').catch(() => '');
    if (!text) continue;
    for (const event of parseZeekLog(text)) {
      if (matches.length >= limit) break;
      if (Object.values(event).some((value) => String(value).includes(target))) {
        matches.push({ log: file, ...event });
      }
    }
  }

  return {
    tool: 'zeek',
    ok: true,
    source: logDir,
    summary: `Zeek telemetry search found ${matches.length} matching event(s) for "${target}".`,
    data: matches,
  };
}

async function querySplunk(target: string, options: CyberQueryOptions): Promise<CyberToolResult> {
  const baseUrl = process.env.SPLUNK_BASE_URL;
  const token = process.env.SPLUNK_TOKEN;
  if (!baseUrl || !token) {
    return {
      tool: 'splunk',
      ok: false,
      summary: 'Splunk REST search is not configured.',
      nextSteps: ['Set SPLUNK_BASE_URL and SPLUNK_TOKEN.'],
    };
  }

  const index = options.splunkIndex ?? process.env.SPLUNK_INDEX ?? 'main';
  const search = options.splunkSearch ?? `search index=${index} "${escapeSplunkSearch(target)}" | head ${options.limit ?? 20}`;
  const url = `${baseUrl.replace(/\/$/, '')}/services/search/jobs/export`;
  const body = new URLSearchParams({ search, output_mode: 'json' });
  const response = await fetchJson(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  if (!response.ok) return responseToResult('splunk', response, url);

  return {
    tool: 'splunk',
    ok: true,
    source: url,
    summary: `Splunk search executed: ${search}`,
    data: response.data,
  };
}

export function parseZeekLog(text: string): Array<Record<string, string>> {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const jsonEvents: Array<Record<string, string>> = [];
  const tsvEvents: Array<Record<string, string>> = [];
  let fields: string[] = [];

  for (const line of lines) {
    if (line.startsWith('#fields')) {
      fields = line.split('\t').slice(1);
      continue;
    }
    if (line.startsWith('#')) continue;

    const trimmed = line.trim();
    if (trimmed.startsWith('{')) {
      try {
        jsonEvents.push(JSON.parse(trimmed));
      } catch {
        // Ignore malformed log fragments and keep scanning.
      }
      continue;
    }

    if (fields.length > 0) {
      const values = line.split('\t');
      const event: Record<string, string> = {};
      fields.forEach((field, index) => {
        event[field] = values[index] ?? '';
      });
      tsvEvents.push(event);
    }
  }

  return [...jsonEvents, ...tsvEvents];
}

function toOtxIndicatorType(type: IndicatorType): string | undefined {
  switch (type) {
    case 'ip':
      return 'IPv4';
    case 'domain':
      return 'domain';
    case 'url':
      return 'url';
    case 'hash':
      return 'file';
    case 'cve':
      return 'cve';
    default:
      return undefined;
  }
}

function toVirusTotalResource(type: IndicatorType, target: string): string | undefined {
  switch (type) {
    case 'ip':
      return `ip_addresses/${encodeURIComponent(target.trim())}`;
    case 'domain':
      return `domains/${encodeURIComponent(target.trim())}`;
    case 'hash':
      return `files/${encodeURIComponent(target.trim())}`;
    case 'url':
      return `urls/${base64Url(target.trim())}`;
    default:
      return undefined;
  }
}

function techniqueUrl(technique: string): string {
  const parts = technique.split('.');
  const base = parts[0];
  return parts.length > 1
    ? `https://attack.mitre.org/techniques/${base}/${parts[1]}/`
    : `https://attack.mitre.org/techniques/${base}/`;
}

function base64Url(value: string): string {
  return Buffer.from(value, 'utf-8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function escapeSplunkSearch(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function missingKey(tool: CyberToolId, envName: string): CyberToolResult {
  return {
    tool,
    ok: false,
    summary: `${envName} is not configured.`,
    nextSteps: [`Set ${envName} in the environment before running this integration.`],
  };
}

async function fetchJson(url: string, init: RequestInit): Promise<{ ok: boolean; status: number; data: unknown }> {
  try {
    const response = await fetch(url, init);
    const text = await response.text();
    let data: unknown = text;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = text;
    }
    return { ok: response.ok, status: response.status, data };
  } catch (err: any) {
    return { ok: false, status: 0, data: String(err?.message ?? err) };
  }
}

function responseToResult(tool: CyberToolId, response: { status: number; data: unknown }, source: string): CyberToolResult {
  return {
    tool,
    ok: false,
    source,
    summary: `${tool} request failed with status ${response.status}.`,
    data: response.data,
  };
}
