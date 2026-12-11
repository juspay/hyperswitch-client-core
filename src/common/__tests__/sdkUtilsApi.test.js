import * as ApiClient from '../../../shared-code/sdk-utils/api/ApiClient.bs.js';
import * as ApiPayments from '../../../shared-code/sdk-utils/api/ApiPayments.bs.js';
import * as ApiClientResponse from '../../../shared-code/sdk-utils/api/ApiClientResponse.bs.js';
import * as ApiConfigHook from '../../common/hooks/ApiConfigHook.bs.js';

const originalFetch = globalThis.fetch;
let fetchMock;

const headerValue = (init, key) =>
  typeof init.headers?.get === 'function' ? init.headers.get(key) : init.headers?.[key];

const jsonResponse = (status, body) => ({
  status,
  json: async () => body,
});

const makeConfig = overrides => ({
  baseUrl: 'https://api.test',
  publishableKey: 'pk_snd_123',
  sdkAuthorization: undefined,
  appId: 'com.example.hyperswitch://',
  platformHeader: 'android',
  logger: jest.fn(),
  ...overrides,
});

beforeEach(() => {
  fetchMock = jest.fn();
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.useRealTimers();
});

describe('ApiPayments.retrieve', () => {
  it('returns the decoded intent and logs request and response on 2xx', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {status: 'succeeded'}));
    const config = makeConfig();

    const result = await ApiPayments.retrieve(config, 'pay_1', 'cs_1', undefined);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/payments/pay_1?force_sync=false&client_secret=cs_1');
    expect(init.method).toBe('GET');
    expect(headerValue(init, 'api-key')).toBe('pk_snd_123');
    expect(headerValue(init, 'x-app-id')).toBe('com.example');
    expect(headerValue(init, 'X-Client-Platform')).toBe('android');
    expect(headerValue(init, 'Content-Type')).toBe('application/json');
    expect(result.TAG).toBe('Success');
    expect(result._0.status).toBe('succeeded');
    expect(ApiPayments.statusOf(result)).toBe('succeeded');
    expect(config.logger.mock.calls).toEqual([
      ['Retrieve', url, 'Request'],
      ['Retrieve', url, {TAG: 'Response', statusCode: '200', body: {status: 'succeeded'}}],
    ]);
  });

  it('uses sdkAuthorization instead of the api key and client secret', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {status: 'processing'}));
    const config = makeConfig({sdkAuthorization: 'auth_token'});

    await ApiPayments.retrieve(config, 'pay_1', 'cs_1', true);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/payments/pay_1?force_sync=true');
    expect(headerValue(init, 'Authorization')).toBe('auth_token');
    expect(headerValue(init, 'api-key') ?? undefined).toBeUndefined();
  });

  it('returns Failure with the error body on a non-2xx status', async () => {
    const errorBody = {error: {message: 'bad request', code: 'IR_09', type: 'invalid_request'}};
    fetchMock.mockResolvedValue(jsonResponse(400, errorBody));
    const config = makeConfig();

    const result = await ApiPayments.retrieve(config, 'pay_1', 'cs_1', undefined);

    expect(result).toEqual({TAG: 'Failure', _0: {statusCode: '400', body: errorBody}});
    expect(ApiPayments.statusOf(result)).toBe('');
    expect(ApiPayments.toIntent(result).error.message).toBe('bad request');
    expect(config.logger.mock.calls[1][2]).toEqual({TAG: 'Err', statusCode: '400', body: errorBody});
  });

  it('returns NoResponse and logs it when the request fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    const config = makeConfig();

    const result = await ApiPayments.retrieve(config, 'pay_1', 'cs_1', undefined);

    expect(result).toBe('NoResponse');
    expect(ApiPayments.statusOf(result)).toBeUndefined();
    expect(ApiClient.toJson(result)).toBeNull();
    const [event, , phase] = config.logger.mock.calls[1];
    expect(event).toBe('Retrieve');
    expect(phase.TAG).toBe('NoResponse');
  });

  it('gives up with NoResponse after the request timeout', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );

    const pending = ApiPayments.retrieve(makeConfig(), 'pay_1', 'cs_1', undefined);
    await jest.advanceTimersByTimeAsync(ApiClient.requestTimeoutMs);

    await expect(pending).resolves.toBe('NoResponse');
  });
});

describe('ApiPayments.sessionTokens', () => {
  it('sends client_secret only without sdkAuthorization', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, []));

    await ApiPayments.sessionTokens(makeConfig(), 'pay_1', 'cs_1', undefined);
    await ApiPayments.sessionTokens(
      makeConfig({sdkAuthorization: 'auth_token'}),
      'pay_1',
      'cs_1',
      undefined,
    );

    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/payments/session_tokens');
    expect(bodies[0]).toEqual({payment_id: 'pay_1', wallets: [], client_secret: 'cs_1'});
    expect(bodies[1]).toEqual({payment_id: 'pay_1', wallets: []});
  });
});

describe('ApiClientResponse.filterCustomerPaymentMethods', () => {
  const methods = [
    {payment_method_type: 'apple_pay', payment_method_type_wallet: 'APPLE_PAY'},
    {payment_method_type: 'google_pay', payment_method_type_wallet: 'GOOGLE_PAY'},
    {payment_method_type: 'credit', payment_method_type_wallet: 'NONE'},
  ];
  const types = list => list.map(method => method.payment_method_type);

  it.each([
    ['android', ['google_pay', 'credit']],
    ['androidWebView', ['google_pay', 'credit']],
    ['ios', ['apple_pay', 'credit']],
    ['iosWebView', ['apple_pay', 'credit']],
    ['web', ['apple_pay', 'google_pay', 'credit']],
  ])('keeps the wallets supported on %s', (platform, expected) => {
    expect(types(ApiClientResponse.filterCustomerPaymentMethods(methods, [], platform))).toEqual(
      expected,
    );
  });

  it('drops hidden payment methods', () => {
    expect(
      types(ApiClientResponse.filterCustomerPaymentMethods(methods, ['credit'], 'web')),
    ).toEqual(['apple_pay', 'google_pay']);
  });
});

describe('ApiConfigHook.loggerEventName', () => {
  it('maps API events to the existing logger events', () => {
    expect(ApiConfigHook.loggerEventName('Retrieve')).toBe('RETRIEVE_CALL');
    expect(ApiConfigHook.loggerEventName('SdkConfig')).toBe('CONFIG_CALL');
    expect(ApiConfigHook.loggerEventName('PaymentMethodSessionList')).toBe('SESSIONS_CALL');
    expect(ApiConfigHook.loggerEventName('DeletePaymentMethod')).toBe(
      'DELETE_PAYMENT_METHODS_CALL',
    );
    expect(ApiConfigHook.loggerEventName('Eligibility')).toBeUndefined();
  });
});
