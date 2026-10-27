/**
 * mockServer.js and the Maestro e2e server, run as child processes against a stub Hyperswitch API.
 * No request leaves this machine and no .env is read for mockServer.js.
 */
const {spawn} = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DEMO_ORIGIN = 'http://localhost:8083';

jest.setTimeout(30000);

const freePort = () =>
  new Promise(resolve => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const {port} = server.address();
      server.close(() => resolve(port));
    });
  });

// Answers like the payments API and records every request it gets.
const startStubApi = async () => {
  const requests = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      requests.push({
        method: req.method,
        path: req.url,
        apiKey: req.headers['api-key'],
        body: body ? JSON.parse(body) : undefined,
      });
      res.writeHead(200, {'content-type': 'application/json'});
      res.end(
        JSON.stringify({
          payment_id: 'pay_stub',
          sdk_authorization: 'auth_stub',
        }),
      );
    });
  });
  const port = await freePort();
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () => server.close(),
  };
};

const cleanEnv = extra => ({
  PATH: process.env.PATH,
  HYPERSWITCH_SECRET_KEY: 'snd_test_secret',
  HYPERSWITCH_PUBLISHABLE_KEY: 'pk_snd_test',
  ...extra,
});

// Starts a server script and waits for the output saying it is ready; one that is not ready
// within ten seconds is stopped.
const startServer = (script, env, ready) =>
  new Promise((resolve, reject) => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'mock-server-test-'));
    const child = spawn(process.execPath, [script], {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const timer = setTimeout(() => {
      child.removeAllListeners('exit');
      child.kill();
      reject(new Error(`not ready in 10s: ${output}`));
    }, 10000);
    const onData = chunk => {
      output += chunk.toString();
      if (ready.test(output)) {
        clearTimeout(timer);
        resolve({child, output: () => output});
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('exit', code => {
      clearTimeout(timer);
      reject(new Error(`exited ${code}: ${output}`));
    });
  });

const stop = server => {
  server.child.removeAllListeners('exit');
  server.child.kill();
};

const request = (
  port,
  method,
  urlPath,
  {headers = {}, json, host = '127.0.0.1'} = {},
) =>
  new Promise((resolve, reject) => {
    const body = json === undefined ? undefined : JSON.stringify(json);
    const req = http.request(
      {
        host,
        port,
        method,
        path: urlPath,
        headers: body
          ? {'content-type': 'application/json', ...headers}
          : headers,
      },
      res => {
        let text = '';
        res.on('data', chunk => (text += chunk));
        res.on('end', () =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            json: text ? JSON.parse(text) : undefined,
          }),
        );
      },
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });

// Whether a TCP connection to host:port is accepted within two seconds.
const reachable = (host, port) =>
  new Promise(resolve => {
    const socket = net.connect({host, port});
    const done = result => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(2000, () => done(false));
    socket.on('connect', () => done(true));
    socket.on('error', () => done(false));
  });

const lanAddress = () =>
  Object.values(os.networkInterfaces())
    .flat()
    .find(address => address && address.family === 'IPv4' && !address.internal)
    ?.address;

describe('mockServer.js', () => {
  let api;
  let server;
  let port;

  beforeAll(async () => {
    api = await startStubApi();
  });
  afterAll(() => api.close());
  afterEach(() => {
    if (server) stop(server);
    server = undefined;
  });

  const start = async (extra, ready = /server running on/) => {
    port = await freePort();
    server = await startServer(
      path.join(ROOT, 'mockServer.js'),
      cleanEnv({
        HYPERSWITCH_SANDBOX_URL: api.url,
        PORT: String(port),
        ...extra,
      }),
      ready,
    );
    api.requests.length = 0;
  };

  describe('GET /create-payment-intent', () => {
    beforeEach(() => start());

    it('creates no payment, with or without an Origin header', async () => {
      const plain = await request(port, 'GET', '/create-payment-intent');
      const local = await request(port, 'GET', '/create-payment-intent', {
        headers: {origin: DEMO_ORIGIN},
      });
      expect(plain.status).toBe(405);
      expect(plain.headers.allow).toBe('POST');
      expect(local.status).toBe(405);
      expect(api.requests).toEqual([]);
    });
  });

  describe('POST /create-payment-intent', () => {
    beforeEach(() => start());

    it('works for the local web demo, preflight included', async () => {
      const preflight = await request(
        port,
        'OPTIONS',
        '/create-payment-intent',
        {
          headers: {
            origin: DEMO_ORIGIN,
            'access-control-request-method': 'POST',
            'access-control-request-headers': 'content-type',
          },
        },
      );
      expect(preflight.headers['access-control-allow-origin']).toBe(
        DEMO_ORIGIN,
      );

      const created = await request(port, 'POST', '/create-payment-intent', {
        headers: {origin: DEMO_ORIGIN},
        json: {amount: 100, currency: 'USD'},
      });
      expect(created.status).toBe(200);
      expect(created.json).toMatchObject({
        sdkAuthorization: 'auth_stub',
        paymentId: 'pay_stub',
      });
      expect(api.requests).toEqual([
        expect.objectContaining({
          method: 'POST',
          path: '/payments',
          apiKey: 'snd_test_secret',
          body: expect.objectContaining({amount: 100, currency: 'USD'}),
        }),
      ]);
    });

    it('works for a native app, which sends no Origin', async () => {
      const created = await request(port, 'POST', '/create-payment-intent', {
        json: {amount: 100, currency: 'USD'},
      });
      expect(created.status).toBe(200);
      expect(api.requests).toHaveLength(1);
      expect(api.requests[0].body).toMatchObject({
        amount: 100,
        currency: 'USD',
      });
    });

    it('refuses another site before calling the API', async () => {
      const refused = await request(port, 'POST', '/create-payment-intent', {
        headers: {origin: 'https://attacker.example'},
        json: {amount: 100, currency: 'USD'},
      });
      expect(refused.status).toBe(403);
      expect(api.requests).toEqual([]);
    });
  });

  describe('bind address', () => {
    it('ignores an inherited HOST', async () => {
      await start({HOST: '0.0.0.0'});
      expect(server.output()).toContain(`running on 127.0.0.1:${port}`);
      const lan = lanAddress();
      if (lan) {
        expect(await reachable(lan, port)).toBe(false);
      }
      expect((await request(port, 'GET', '/health')).status).toBe(200);
    });

    it('opens to the network only with MOCK_SERVER_HOST', async () => {
      await start({MOCK_SERVER_HOST: '0.0.0.0'}, /anyone on your network/);
      expect(server.output()).toContain(`running on 0.0.0.0:${port}`);
      const lan = lanAddress();
      if (lan) {
        expect(await reachable(lan, port)).toBe(true);
      }
    });
  });
});

describe('Maestro e2e server', () => {
  let api;
  let server;
  let port;
  let backendPort;

  beforeAll(async () => {
    api = await startStubApi();
    port = await freePort();
    backendPort = await freePort();
    server = await startServer(
      path.join(ROOT, 'maestro/server/e2e-server.js'),
      cleanEnv({
        HYPERSWITCH_SANDBOX_URL: api.url,
        E2E_PORT: String(port),
        E2E_BACKEND_PORT: String(backendPort),
        // Must not reach the internal backend.
        MOCK_SERVER_HOST: '0.0.0.0',
        HOST: '0.0.0.0',
      }),
      /server running on[\s\S]*listening on|listening on[\s\S]*server running on/,
    );
  });
  afterAll(() => {
    stop(server);
    api.close();
  });
  beforeEach(() => {
    api.requests.length = 0;
  });

  it('passes other requests through, as the CI start-up check makes them', async () => {
    for (const urlPath of ['/health', '/scenarios', '/health']) {
      expect((await request(port, 'GET', urlPath)).status).toBe(200);
    }
    expect(api.requests).toEqual([]);
  });

  it('keeps the internal mockServer.js on loopback', () => {
    expect(server.output()).toContain(`running on 127.0.0.1:${backendPort}`);
  });

  it('creates a payment for a demo app that sends POST', async () => {
    const created = await request(port, 'POST', '/create-payment-intent', {
      json: {amount: 100, currency: 'USD'},
    });
    expect(created.status).toBe(200);
    expect(api.requests).toEqual([
      expect.objectContaining({
        method: 'POST',
        path: '/payments',
        body: expect.objectContaining({amount: 100}),
      }),
    ]);
  });

  it('turns a GET from an older demo app into a POST with the same payment', async () => {
    const created = await request(port, 'GET', '/create-payment-intent');
    expect(created.status).toBe(200);
    expect(created.json).toMatchObject({sdkAuthorization: 'auth_stub'});
    expect(api.requests).toEqual([
      expect.objectContaining({
        method: 'POST',
        path: '/payments',
        body: expect.objectContaining({amount: 100, currency: 'USD'}),
      }),
    ]);
  });
});
