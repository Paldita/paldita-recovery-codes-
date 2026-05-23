import { describe, expect, test } from 'vitest';
import { detectIndicatorType, getCyberToolDefinitions, parseZeekLog } from '../terminal-engine/cyber.js';

describe('cyber terminal tools', () => {
  test('registers the requested security integrations', () => {
    const ids = getCyberToolDefinitions().map((tool) => tool.id);

    expect(ids).toEqual(expect.arrayContaining([
      'otx',
      'virustotal',
      'sigma',
      'mitre-attack',
      'anyrun',
      'zeek',
      'splunk',
    ]));
  });

  test('detects common indicator types', () => {
    expect(detectIndicatorType('8.8.8.8')).toBe('ip');
    expect(detectIndicatorType('example.com')).toBe('domain');
    expect(detectIndicatorType('https://example.com/a')).toBe('url');
    expect(detectIndicatorType('44d88612fea8a8f36de82e1278abb02f')).toBe('hash');
    expect(detectIndicatorType('CVE-2024-12345')).toBe('cve');
    expect(detectIndicatorType('T1059.001')).toBe('attack-technique');
  });

  test('parses Zeek TSV logs', () => {
    const log = [
      '#separator \\x09',
      '#fields\tts\tuid\tid.orig_h\tid.resp_h\tproto',
      '1710000000\tC1\t10.0.0.5\t8.8.8.8\ttcp',
    ].join('\n');

    expect(parseZeekLog(log)).toEqual([
      {
        ts: '1710000000',
        uid: 'C1',
        'id.orig_h': '10.0.0.5',
        'id.resp_h': '8.8.8.8',
        proto: 'tcp',
      },
    ]);
  });

  test('parses Zeek JSON logs', () => {
    expect(parseZeekLog('{"uid":"C2","query":"example.com"}\n')).toEqual([
      { uid: 'C2', query: 'example.com' },
    ]);
  });
});
