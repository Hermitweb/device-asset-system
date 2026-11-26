import http from 'k6/http';
import { check, sleep } from 'k6';

// 认证链路压测：登录接口有 20 次/15 分钟限流，不适合高并发直压。
// 因此 setup() 阶段只登录一次拿到 token，VU 循环用该 token 访问需鉴权的轻量接口，
// 验证「登录 → 鉴权访问」链路在并发下的稳定性。
export const options = {
  scenarios: {
    auth_load: {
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
  const res = http.get(`${BASE_URL}/api/master/categories`, {
    headers: { Authorization: `Bearer ${data.token}` }
  });

  check(res, {
    'categories status 200': (r) => r.status === 200,
    'categories is array': (r) => Array.isArray(r.json())
  });

  sleep(1);
}
