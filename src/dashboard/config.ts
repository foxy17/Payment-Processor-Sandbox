export const config = {
  port: parseInt(process.env.PORT || '8080', 10),
  apiUrl: process.env.API_URL || 'http://localhost:3000',
  rabbitMgmtUrl: process.env.RABBIT_MGMT_URL || 'http://localhost:15672',
  rabbitMgmtUser: process.env.RABBIT_MGMT_USER || 'test_user',
  rabbitMgmtPass: process.env.RABBIT_MGMT_PASS || 'password',
  pollIntervalMs: parseInt(process.env.POLL_INTERVAL_MS || '1000', 10),
  idlePollIntervalMs: parseInt(process.env.IDLE_POLL_INTERVAL_MS || '5000', 10),
  demoUser: {
    name: process.env.DEMO_USER_NAME || 'dashboard-demo',
    password: process.env.DEMO_USER_PASS || 'dashboard-demo-pass',
  },
  mainQueue: 'txns.v1.main',
  dlQueue: 'txns.v1.dl',
};
