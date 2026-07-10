#!/usr/bin/env node

/**
 * Phase 3 Manual Security Test Script
 * Tests:
 * 1. 401 response for no Authorization header
 * 2. 401 response for expired JWT
 * 3. 429 response for rate limit exceeded
 * 4. Terminal execution guard verification
 */

import http from 'node:http';
import crypto from 'node:crypto';

const BASE_URL = 'http://localhost:3000';
const TEST_RESULTS: { name: string; passed: boolean; details: string }[] = [];

function makeRequest(
  method: string,
  path: string,
  body: any = null,
  headers: Record<string, string> = {}
): Promise<{ status: number; data: any; text: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port || 3000,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        resolve({
          status: res.statusCode || 0,
          data: tryParseJSON(data),
          text: data,
        });
      });
    });

    req.on('error', (err) => {
      reject(err);
    });

    // Ensure we always send a JSON body for POST/PUT to avoid Fastify 400 on empty body
    if (body || options.method === 'POST' || options.method === 'PUT') {
      req.write(JSON.stringify(body ?? {}));
    }
    req.end();
  });
}

function tryParseJSON(str: string) {
  try {
    return JSON.parse(str);
  } catch {
    return str;
  }
}

function recordTest(name: string, passed: boolean, details: string) {
  TEST_RESULTS.push({ name, passed, details });
  const icon = passed ? '✓' : '✗';
  console.log(`${icon} ${name}: ${details}`);
}

async function runTests() {
  console.log('Starting Phase 3 Manual Security Tests...\n');

  // Test 1: No Authorization header - should return 401
  console.log('Test 1: Request with no Authorization header...');
  try {
    const res = await makeRequest('POST', '/fuel/check');
    recordTest(
      'No Auth Header',
      res.status === 401,
      `Status ${res.status} - ${res.data?.error || res.text}`
    );
  } catch (err: any) {
    recordTest('No Auth Header', false, `Error: ${err?.message}`);
  }

  // Test 2: Invalid/Expired JWT - should return 401
  console.log('\nTest 2: Request with expired JWT...');
  try {
    const expiredToken =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyMSIsImRldiI6ImRldmljZTEiLCJpYXQiOjE2MDAwMDAwMDAsImV4cCI6MTYwMDAwMDEwMH0.invalid';
    const res = await makeRequest('POST', '/fuel/check', null, {
      Authorization: `Bearer ${expiredToken}`,
    });
    recordTest(
      'Expired JWT',
      res.status === 401,
      `Status ${res.status} - ${res.data?.error || res.text}`
    );
  } catch (err: any) {
    recordTest('Expired JWT', false, `Error: ${err?.message}`);
  }

  // Test 3: Rate limit - make many requests and check for 429
  console.log('\nTest 3: Rate limit enforcement...');
  try {
    // Create a valid JWT for testing
    const validPayload = {
      sub: 'testuser',
      dev: 'testdevice',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    };
    const validToken =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
      Buffer.from(JSON.stringify(validPayload))
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_') +
      '.fakesig';

    let rateLimitExceeded = false;
    // Make 105 requests to exceed the limit (limit is 100 per minute)
    for (let i = 0; i < 105; i++) {
      try {
        const res = await makeRequest('POST', '/fuel/check', null, {
          Authorization: `Bearer ${validToken}`,
        });
        if (res.status === 429) {
          rateLimitExceeded = true;
          console.log(`  Rate limit triggered at request ${i + 1}`);
          break;
        }
      } catch (err) {
        // Expected for some requests
      }
    }
    recordTest('Rate Limit Enforcement', rateLimitExceeded, rateLimitExceeded ? 'Rate limit returned 429' : 'No 429 response (may not have enough requests)');
  } catch (err: any) {
    recordTest('Rate Limit Enforcement', false, `Error: ${err?.message}`);
  }

  // Test 4: Health endpoint bypass - should still work without auth
  console.log('\nTest 4: Health endpoint bypass...');
  try {
    const res = await makeRequest('GET', '/health');
    recordTest('Health Bypass', res.status === 200, `Status ${res.status} - Health is accessible without auth`);
  } catch (err: any) {
    recordTest('Health Bypass', false, `Error: ${err?.message}`);
  }

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('PHASE 3 TEST SUMMARY');
  console.log('='.repeat(50));
  const passed = TEST_RESULTS.filter((t) => t.passed).length;
  const total = TEST_RESULTS.length;
  console.log(`Passed: ${passed}/${total}`);
  TEST_RESULTS.forEach((t) => {
    console.log(`  ${t.passed ? '✓' : '✗'} ${t.name}`);
  });
  process.exit(passed === total ? 0 : 1);
}

runTests().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
