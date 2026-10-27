import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from '@jest/globals';

import { fetchVaultDetails } from '../fetchVaultDetails';
import {
  allowedCustomEndpoints,
  isAllowedEndpoint,
  isWellFormedEndpoint,
} from '../endpointPolicy';
/* The same cases run against the ReScript SDK's rule (GlobalHooks). */
import cases from '../../../utility/constants/__tests__/endpointCases.json';

const VALID_AUTH = Buffer.from(
  'payment_method_session_id=0a_pms_0192,profile_id=pro_456',
  'utf8'
).toString('base64');

const original = globalThis.fetch;
let fetchMock: jest.Mock<(...args: unknown[]) => Promise<unknown>>;
let warn: ReturnType<typeof jest.spyOn>;

beforeEach(() => {
  fetchMock = jest.fn<(...args: unknown[]) => Promise<unknown>>();
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ id: '0a_pms_0192' }),
  });
  (globalThis as { fetch?: unknown }).fetch = fetchMock;
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  (globalThis as { fetch?: unknown }).fetch = original;
  warn.mockRestore();
});

describe('isWellFormedEndpoint', () => {
  it.each(cases.both.allowed)('accepts %j with any key', (endpoint) => {
    expect(isWellFormedEndpoint(endpoint, false)).toBe(true);
    expect(isWellFormedEndpoint(endpoint, true)).toBe(true);
  });

  it.each(cases.both.rejected)('rejects %j with any key', (endpoint) => {
    expect(isWellFormedEndpoint(endpoint, false)).toBe(false);
    expect(isWellFormedEndpoint(endpoint, true)).toBe(false);
  });

  it.each(cases.productionOnly.rejected)(
    'rejects %j with a production key',
    (endpoint) => {
      expect(isAllowedEndpoint(endpoint, 'PROD')).toBe(false);
    }
  );

  it.each(cases.sandboxOnly.allowed)(
    'accepts %j with a sandbox key',
    (endpoint) => {
      expect(isAllowedEndpoint(endpoint, 'SANDBOX')).toBe(true);
      expect(isAllowedEndpoint(endpoint, 'INTEG')).toBe(true);
    }
  );

  it.each(cases.sandboxOnly.rejected)(
    'rejects %j with a sandbox key',
    (endpoint) => {
      expect(isAllowedEndpoint(endpoint, 'SANDBOX')).toBe(false);
    }
  );

  it('warns once per rejected endpoint', () => {
    isAllowedEndpoint('http://warn-once.example', 'PROD');
    isAllowedEndpoint('http://warn-once.example', 'PROD');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

const lookup = async (
  customEndpoints: Parameters<typeof fetchVaultDetails>[0]['customEndpoints'],
  environment: 'PROD' | 'SANDBOX' | 'INTEG' = 'PROD'
) => {
  await fetchVaultDetails({
    sdkAuthorization: VALID_AUTH,
    environment,
    customEndpoints,
  });
  const [url, init] = fetchMock.mock.calls.at(-1) as [
    string,
    { headers: Record<string, string> }
  ];
  return { url, authorization: init.headers.Authorization };
};

const SESSION = '/v1/payment-method-sessions/0a_pms_0192';

describe('fetchVaultDetails endpoint', () => {
  it('uses an accepted custom endpoint', async () => {
    expect(
      (await lookup({ commonEndpoint: 'https://pay.merchant.example/api/' }))
        .url
    ).toBe(`https://pay.merchant.example/api${SESSION}`);
    expect(
      (
        await lookup(
          {
            overrideEndpoints: {
              customBackendEndpoint: 'http://localhost:8080',
            },
          },
          'SANDBOX'
        )
      ).url
    ).toBe(`http://localhost:8080${SESSION}`);
  });

  it.each([
    ['plain http with a production key', 'http://pay.merchant.example', 'PROD'],
    [
      'credentials before the host',
      'https://user@pay.merchant.example',
      'PROD',
    ],
    ['a port out of range', 'https://pay.merchant.example:99999', 'SANDBOX'],
    ['a bad host name', 'https://pay..merchant.example', 'SANDBOX'],
  ] as const)(
    'falls back to the hosted endpoint for %s, without sending it the sdkAuthorization',
    async (_, endpoint, environment) => {
      const hosted = {
        PROD: 'https://live.hyperswitch.io/api',
        SANDBOX: 'https://app.hyperswitch.io/api',
      }[environment];

      for (const customEndpoints of [
        { commonEndpoint: endpoint },
        { overrideEndpoints: { customBackendEndpoint: endpoint } },
      ]) {
        const { url, authorization } = await lookup(
          customEndpoints,
          environment
        );
        expect(url).toBe(`${hosted}${SESSION}`);
        expect(authorization).toBe(VALID_AUTH);
      }
      const merchantHost = new RegExp(
        endpoint.split('//')[1]!.split(/[:/]/)[0]!
      );
      expect(
        fetchMock.mock.calls.some(([url]) => merchantHost.test(String(url)))
      ).toBe(false);
    }
  );
});

describe('allowedCustomEndpoints (the detached card form)', () => {
  it('keeps accepted endpoints and drops rejected ones', () => {
    expect(
      allowedCustomEndpoints(
        { commonEndpoint: 'https://merchant.example' },
        'PROD'
      )
    ).toEqual({ commonEndpoint: 'https://merchant.example' });
    expect(
      allowedCustomEndpoints(
        { commonEndpoint: 'http://merchant.example' },
        'PROD'
      )
    ).toBeUndefined();
    expect(
      allowedCustomEndpoints(
        {
          overrideEndpoints: {
            customBackendEndpoint: 'http://pay.merchant.example',
            customLoggingEndpoint: 'https://logs.merchant.example',
          },
        },
        'PROD'
      )
    ).toEqual({
      overrideEndpoints: {
        customLoggingEndpoint: 'https://logs.merchant.example',
      },
    });
    expect(allowedCustomEndpoints(undefined, 'PROD')).toBeUndefined();
  });
});
