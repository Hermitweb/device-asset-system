import http from 'k6/http';
import { check, sleep } from 'k6';

// 资产查询压测：setup() 阶段登录一次拿 token，VU 循环并发查询资产列表。
// 阈值按 CI 共享 runner 的现实水平设定，用于发现明显性能退化而非卡绝对毫秒数。
export const options = {
  scenarios: {
    asset_query: {
      executor: 'constant-vus',
      vus: 10,
      duration: '1m',
      gracefulStop: '5s'
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<1500', 'p(99)<3000'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99']
  }
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:3000';

export function setup() {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ username: 'admin', password: 'admin123' }),
    { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } }
  );
  check(res, {
    'setup: login 200': (r) => r.status === 200,
    'setup: token received': (r) => !!r.json('token')
  });
  return { token: res.json('token') };
}

export default function (data) {
  const res = http.get(`${BASE_URL}/api/assets?page=1&page_size=20`, {
    headers: { Authorization: `Bearer ${data.token}` }
  });

  check(res, {
    'assets status 200': (r) => r.status === 200,
    'assets has list': (r) => Array.isArray(r.json('list'))
  });

  sleep(1);
}
