/* Custom endpoints in the ReScript SDK (payment sheet, widgets and headless). */
const {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} = require('@jest/globals');
const React = require('react');
const {renderHook, act} = require('@testing-library/react-native');

const GlobalHooks = require('../GlobalHooks.bs.js');
const {nativeJsonToRecord} = require('../../../types/SdkTypes.bs.js');
const {
  nativePropContext,
} = require('../../../contexts/NativePropContext.bs.js');
const {useLoggerHook} = require('../../../hooks/LoggerHook.bs.js');
const HeadlessUtils = require('../../../headless/HeadlessUtils.bs.js');
const cases = require('./endpointCases.json');

const PROD = 'PROD';
const SANDBOX = 'SANDBOX';
const HOSTED = {
  HYPERSWITCH_PRODUCTION_URL: 'https://hosted-prod.hyperswitch.test',
  HYPERSWITCH_SANDBOX_URL: 'https://hosted-sandbox.hyperswitch.test',
};
const HOSTED_HOSTS = Object.values(HOSTED);

const savedEnv = {};
let warn;
beforeEach(() => {
  Object.entries(HOSTED).forEach(([name, value]) => {
    savedEnv[name] = process.env[name];
    process.env[name] = value;
  });
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  global.fetch = jest.fn(() =>
    Promise.resolve({json: () => Promise.resolve({})}),
  );
});
afterEach(() => {
  Object.entries(savedEnv).forEach(([name, value]) =>
    value === undefined
      ? delete process.env[name]
      : (process.env[name] = value),
  );
  warn.mockRestore();
  delete global.fetch;
});

const allowed = (environment, endpoint) =>
  GlobalHooks.isAllowedEndpoint(environment, endpoint);

describe('isAllowedEndpoint', () => {
  it.each(cases.both.allowed)('accepts %j with any key', endpoint => {
    expect(allowed(PROD, endpoint)).toBe(true);
    expect(allowed(SANDBOX, endpoint)).toBe(true);
  });

  it.each(cases.both.rejected)('rejects %j with any key', endpoint => {
    expect(allowed(PROD, endpoint)).toBe(false);
    expect(allowed(SANDBOX, endpoint)).toBe(false);
  });

  it.each(cases.productionOnly.rejected)(
    'rejects %j with a production key',
    endpoint => {
      expect(allowed(PROD, endpoint)).toBe(false);
    },
  );

  it.each(cases.sandboxOnly.allowed)(
    'accepts %j with a sandbox key',
    endpoint => {
      expect(allowed(SANDBOX, endpoint)).toBe(true);
    },
  );

  it.each(cases.sandboxOnly.rejected)(
    'rejects %j with a sandbox key',
    endpoint => {
      expect(allowed(SANDBOX, endpoint)).toBe(false);
    },
  );

  it('warns once per rejected endpoint', () => {
    allowed(PROD, 'http://warn-once.example');
    allowed(PROD, 'http://warn-once.example');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('http://warn-once.example');
  });
});

const common = commonEndpoint => ({
  commonEndpoint,
  overrideEndpoints: undefined,
});
const overrides = endpoints => ({
  commonEndpoint: undefined,
  overrideEndpoints: {
    customBackendEndpoint: undefined,
    customLoggingEndpoint: undefined,
    customAssetEndpoint: undefined,
    ...endpoints,
  },
});
const NONE = {commonEndpoint: undefined, overrideEndpoints: undefined};

describe('backend URL', () => {
  const backend = (customEndpoints, environment) =>
    GlobalHooks.getUrl(customEndpoints, 'backend', environment);

  it('uses an accepted custom endpoint', () => {
    expect(backend(common('https://pay.merchant.example'), PROD)).toBe(
      'https://pay.merchant.example/api',
    );
    expect(backend(common('http://localhost:8080'), SANDBOX)).toBe(
      'http://localhost:8080/api',
    );
  });

  it('falls back to the hosted backend for a rejected one, never the rejected URL', () => {
    expect(backend(common('http://pay.merchant.example'), PROD)).toBe(
      `${HOSTED.HYPERSWITCH_PRODUCTION_URL}/api`,
    );
    expect(
      backend(
        overrides({
          customBackendEndpoint: 'https://pay.merchant.example:99999',
        }),
        SANDBOX,
      ),
    ).toBe(`${HOSTED.HYPERSWITCH_SANDBOX_URL}/api`);
  });
});

describe('logging URL', () => {
  const logging = (customEndpoints, environment = PROD) =>
    GlobalHooks.getLoggingUrl(customEndpoints, environment);

  it('uses the hosted logger only when no endpoint is configured', () => {
    expect(logging(NONE)).toBe(
      `${HOSTED.HYPERSWITCH_PRODUCTION_URL}/api/logs/sdk`,
    );
  });

  it('is off for a backend-only configuration, accepted or rejected', () => {
    expect(
      logging(
        overrides({customBackendEndpoint: 'https://pay.merchant.example'}),
      ),
    ).toBeUndefined();
    expect(
      logging(
        overrides({customBackendEndpoint: 'http://pay.merchant.example'}),
      ),
    ).toBeUndefined();
  });

  it("uses the merchant's logging endpoint when it is accepted, and is off when it is not", () => {
    expect(
      logging(
        overrides({customLoggingEndpoint: 'https://logs.merchant.example/sdk'}),
      ),
    ).toBe('https://logs.merchant.example/sdk');
    expect(
      logging(
        overrides({customLoggingEndpoint: 'http://logs.merchant.example/sdk'}),
      ),
    ).toBeUndefined();
    expect(logging(common('https://merchant.example'))).toBe(
      'https://merchant.example/api/logs/sdk',
    );
    expect(logging(common('http://merchant.example'))).toBeUndefined();
  });
});

describe('logs from a rejected backend-only configuration', () => {
  const nativeProp = customEndpoints =>
    nativeJsonToRecord(
      {
        type: 'payment',
        hyperswitchConfig: {publishableKey: 'pk_prd_merchant', customEndpoints},
        paymentSessionConfig: {},
        configuration: {},
        sdkParams: {},
      },
      1,
    );
  const REJECTED = {
    overrideEndpoints: {customBackendEndpoint: 'http://pay.merchant.example'},
  };
  const sentTo = () => global.fetch.mock.calls.map(([url]) => String(url));
  const toHosted = () =>
    sentTo().filter(url => HOSTED_HOSTS.some(host => url.startsWith(host)));

  const logFromSheet = async customEndpoints => {
    jest.useFakeTimers();
    const wrapper = ({children}) =>
      React.createElement(
        nativePropContext.Provider,
        {value: [nativeProp(customEndpoints), () => {}]},
        children,
      );
    const {result, unmount} = renderHook(() => useLoggerHook(), {wrapper});
    await act(async () => {
      result.current(
        'INFO',
        'value',
        'USER_EVENT',
        undefined,
        undefined,
        undefined,
        undefined,
        'PAYMENT_ATTEMPT',
        0,
        undefined,
      );
    });
    unmount();
    jest.clearAllTimers();
    jest.useRealTimers();
  };

  const logFromHeadless = customEndpoints =>
    HeadlessUtils.apiLogWrapper(
      nativeProp(customEndpoints),
      'https://example.test/payments',
      'pay_1',
      'CONFIRM_CALL_INIT',
    );

  it('sends nothing to the hosted logger from the sheet', async () => {
    await logFromSheet(REJECTED);
    expect(toHosted()).toEqual([]);

    // The same logger does reach it when nothing is configured.
    await logFromSheet(undefined);
    expect(toHosted()).toEqual([
      `${HOSTED.HYPERSWITCH_PRODUCTION_URL}/api/logs/sdk`,
    ]);
  });

  it('sends nothing to the hosted logger from headless', async () => {
    logFromHeadless(REJECTED);
    await Promise.resolve();
    expect(toHosted()).toEqual([]);

    logFromHeadless(undefined);
    await Promise.resolve();
    expect(toHosted()).toEqual([
      `${HOSTED.HYPERSWITCH_PRODUCTION_URL}/api/logs/sdk`,
    ]);
  });
});
