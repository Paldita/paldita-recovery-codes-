import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: __ENV.VUS ? parseInt(__ENV.VUS) : 200,
  duration: __ENV.DURATION || '2m',
  thresholds: {
    http_req_duration: ['p(95) < 1000'],
  },
};

export default function () {
  const base = __ENV.BASE_URL || 'http://127.0.0.1:8080';
  const payload = JSON.stringify({ deviceId: `dev-${Math.random().toString(36).slice(2,8)}`, clientInfo: { os: 'k6' } });
  const res = http.post(`${base}/auth/connect`, payload, { headers: { 'Content-Type': 'application/json' } });
  check(res, { 'connect status 200': (r) => r.status === 200 });
  // short sleep to simulate client think time
  sleep(0.05);
}
