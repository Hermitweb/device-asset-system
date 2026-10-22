import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    login_load: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '2m', target: 100 },
        { duration: '3m', target: 500 },
        { duration: '2m', target: 0 }
      ],
      gracefulStop: '30s'
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<300', 'p(99)<500'],
    failures: ['rate==0']
  }
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5173';

export default function () {
  const loginPayload = JSON.stringify({
    username: 'admin',
    password: 'admin123'
  });

  const params = {
    headers: { 
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    }
  };

  const res = http.post(`${BASE_URL}/api/auth/login`, loginPayload, params);
  
  const checks = {
    'status is 200': (r) => r.status === 200,
    'response time < 300ms': (r) => r.timings.duration < 300,
    'token received': (r) => r.json('token') !== undefined,
    'user object exists': (r) => r.json('user') !== null
  };

  check(res, checks);
  
  if (!res.ok) {
    console.error(`Login failed with status ${res.status}: ${res.body}`);
  }
  
  sleep(1);
}
