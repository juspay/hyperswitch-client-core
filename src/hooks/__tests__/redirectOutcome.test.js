import {describe, it, expect, jest, beforeEach} from '@jest/globals';
import React from 'react';
import {renderHook, act} from '@testing-library/react-native';
import {encode} from 'base-64';

jest.mock('react-native-inappbrowser-reborn', () => ({
  InAppBrowser: {openAuth: jest.fn(), isAvailable: jest.fn(async () => true)},
}));
jest.mock('../../components/modules/HyperModuleNative', () => ({
  ...jest.requireActual('../../components/modules/HyperModuleNative'),
  openIframeBridge: jest.fn(),
}));

import {InAppBrowser} from 'react-native-inappbrowser-reborn';
import {openIframeBridge} from '../../components/modules/HyperModuleNative';
import {
  getRedirectStatus,
  getRedirectParam,
  getReturnedStatus,
} from '../BrowserHook.bs.js';
import {
  browserRedirectionHandler,
  handleInvokeDDCFlow,
} from '../../headless/HeadlessCommon.bs.js';
import {useBrowserHook, useRedirectHook} from '../AllPaymentHooks.bs.js';
import {nativeJsonToRecord} from '../../types/SdkTypes.bs.js';
import {nativePropContext} from '../../contexts/NativePropContext.bs.js';

const KEY = 'pk_snd_merchant';
const RETURN = 'https://merchant.example/return';
const ACS_URL = 'https://acs.example/challenge?session=abc';
const DDC = {iframe_url: 'https://ddc.example/collect', timeout_ms: 5000};

const nativeProp = nativeJsonToRecord(
  {
    type: 'payment',
    hyperswitchConfig: {publishableKey: KEY, environment: 'sandbox'},
    paymentSessionConfig: {
      sdkAuthorization: encode(
        `publishable_key=${KEY},client_secret=pay_1_secret_abc,payment_id=pay_1`,
      ),
    },
    configuration: {},
    sdkParams: {},
  },
  1,
);

let retrievedStatus;
let confirmResponse;
const json = body => ({
  ok: true,
  status: 200,
  headers: {get: () => 'application/json'},
  json: async () => body,
  text: async () => JSON.stringify(body),
});
const retrieveRequests = () =>
  global.fetch.mock.calls
    .map(([url]) => String(url))
    .filter(url => /\/payments\/pay_1\?/.test(url));
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

beforeEach(() => {
  jest.clearAllMocks();
  retrievedStatus = 'succeeded';
  confirmResponse = {status: 'requires_customer_action'};
  global.fetch = jest.fn(async url =>
    String(url).endsWith('/confirm')
      ? json(confirmResponse)
      : json({status: retrievedStatus}),
  );
});

describe('reading a redirect URL', () => {
  it('takes status by its exact name', () => {
    expect(getRedirectStatus(`${RETURN}?payment_status=succeeded`)).toBe('');
    expect(
      getReturnedStatus(
        `${RETURN}?payment_status=succeeded&mystatus=succeeded`,
      ),
    ).toBeUndefined();
    expect(
      getRedirectStatus(`${RETURN}?a=1&status=requires_merchant_action`),
    ).toBe('requires_merchant_action');
    expect(getRedirectStatus(`${RETURN}#status=failed`)).toBe('failed');
  });

  it('keeps the last of duplicate values', () => {
    const url = `${RETURN}?status=succeeded&payment_id=pay_x&status=failed&payment_id=pay_1&amount=100`;
    expect(getRedirectStatus(url)).toBe('failed');
    expect(getRedirectParam(url, 'payment_id')).toBe('pay_1');
    expect(getRedirectParam(url, 'amount')).toBe('100');
  });
});

describe('headless redirect', () => {
  const run = async () => {
    const responseCallback = jest.fn();
    const errorCallback = jest.fn();
    await browserRedirectionHandler(
      nativeProp,
      ACS_URL,
      responseCallback,
      errorCallback,
      false,
    );
    return {responseCallback, errorCallback};
  };

  it.each([
    'failed',
    'requires_confirmation',
    'requires_merchant_action',
    'requires_payment_method',
  ])(
    'retrieves when the redirect returns %s, and reports the retrieved status',
    async returned => {
      InAppBrowser.openAuth.mockResolvedValue({
        type: 'success',
        url: `${RETURN}?status=${returned}&payment_id=pay_1&amount=100`,
      });
      const {responseCallback, errorCallback} = await run();
      expect(retrieveRequests()).toHaveLength(1);
      expect(responseCallback).toHaveBeenCalledWith(
        expect.objectContaining({status: 'succeeded'}),
      );
      expect(errorCallback).not.toHaveBeenCalled();
    },
  );

  it('reports a failure only when the retrieved payment failed', async () => {
    retrievedStatus = 'failed';
    InAppBrowser.openAuth.mockResolvedValue({
      type: 'success',
      url: `${RETURN}?status=succeeded`,
    });
    const {responseCallback, errorCallback} = await run();
    expect(responseCallback).not.toHaveBeenCalled();
    expect(errorCallback).toHaveBeenCalledWith(
      expect.objectContaining({status: 'failed'}),
    );
  });

  it('keeps an explicit cancellation, without retrieving', async () => {
    InAppBrowser.openAuth.mockResolvedValue({type: 'cancel'});
    const {responseCallback, errorCallback} = await run();
    expect(retrieveRequests()).toEqual([]);
    expect(responseCallback).not.toHaveBeenCalled();
    expect(errorCallback).toHaveBeenCalledWith(
      expect.objectContaining({status: 'cancelled'}),
    );
  });

  describe('device data collection', () => {
    const runDdc = async redirectUrl => {
      openIframeBridge.mockImplementation((_url, _timeout, callback) =>
        callback(
          JSON.stringify({
            next_action: {type: 'redirect_to_url', url: redirectUrl},
          }),
        ),
      );
      const responseCallback = jest.fn();
      const errorCallback = jest.fn();
      handleInvokeDDCFlow(
        nativeProp,
        {ddc_data: {iframeUrl: DDC.iframe_url, timeoutMs: DDC.timeout_ms}},
        responseCallback,
        errorCallback,
      );
      await flush();
      return {responseCallback, errorCallback};
    };

    it('retrieves when the callback returns a status', async () => {
      retrievedStatus = 'requires_merchant_action';
      const {responseCallback} = await runDdc(
        `${RETURN}?status=failed&payment_id=pay_1`,
      );
      expect(InAppBrowser.openAuth).not.toHaveBeenCalled();
      expect(retrieveRequests()).toHaveLength(1);
      expect(responseCallback).toHaveBeenCalledWith(
        expect.objectContaining({status: 'requires_merchant_action'}),
      );
    });

    it('reports a failed retrieved payment as an error', async () => {
      retrievedStatus = 'failed';
      const {responseCallback, errorCallback} = await runDdc(
        `${RETURN}?status=succeeded`,
      );
      expect(responseCallback).not.toHaveBeenCalled();
      expect(errorCallback).toHaveBeenCalledWith(
        expect.objectContaining({status: 'failed'}),
      );
    });

    it('still opens a URL that carries no status', async () => {
      InAppBrowser.openAuth.mockResolvedValue({type: 'cancel'});
      await runDdc(ACS_URL);
      expect(InAppBrowser.openAuth.mock.calls.map(([url]) => url)).toEqual([
        ACS_URL,
      ]);
      expect(retrieveRequests()).toEqual([]);
    });
  });
});

describe('sheet redirect', () => {
  const wrapper = ({children}) =>
    React.createElement(
      nativePropContext.Provider,
      {value: [nativeProp, () => {}]},
      children,
    );

  const runBrowser = async () => {
    const {result} = renderHook(() => useBrowserHook(), {wrapper});
    const responseCallback = jest.fn();
    const errorCallback = jest.fn();
    await act(async () => {
      await result.current(
        'pay_1_secret_abc',
        KEY,
        ACS_URL,
        responseCallback,
        errorCallback,
        'card',
        false,
      );
    });
    return {responseCallback, errorCallback};
  };

  it.each(['failed', 'requires_confirmation', 'requires_merchant_action'])(
    'retrieves when the redirect returns %s',
    async returned => {
      InAppBrowser.openAuth.mockResolvedValue({
        type: 'success',
        url: `${RETURN}?status=${returned}`,
      });
      const {responseCallback, errorCallback} = await runBrowser();
      expect(retrieveRequests()).toHaveLength(1);
      expect(responseCallback).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({status: 'succeeded'}),
      );
      expect(errorCallback).not.toHaveBeenCalled();
    },
  );

  it('keeps an explicit cancellation, without retrieving', async () => {
    InAppBrowser.openAuth.mockResolvedValue({type: 'cancel'});
    const {responseCallback, errorCallback} = await runBrowser();
    expect(retrieveRequests()).toEqual([]);
    expect(responseCallback).not.toHaveBeenCalled();
    expect(errorCallback).toHaveBeenCalledWith(
      expect.objectContaining({status: 'cancelled'}),
      true,
      undefined,
    );
  });

  describe('device data collection', () => {
    const confirmWithDdc = async redirectUrl => {
      confirmResponse = {
        status: 'requires_customer_action',
        next_action: {type: 'invoke_ddc', ddc_data: DDC},
      };
      openIframeBridge.mockImplementation((_url, _timeout, callback) =>
        callback(
          JSON.stringify({
            next_action: {type: 'redirect_to_url', url: redirectUrl},
          }),
        ),
      );
      const {result} = renderHook(() => useRedirectHook(), {wrapper});
      const responseCallback = jest.fn();
      const errorCallback = jest.fn();
      await act(async () => {
        result.current(
          '{}',
          KEY,
          'pay_1_secret_abc',
          errorCallback,
          'card',
          undefined,
          responseCallback,
          true,
          undefined,
        );
        for (let i = 0; i < 5; i++) await flush();
      });
      return {responseCallback, errorCallback};
    };

    it('retrieves when the callback returns a status', async () => {
      const {responseCallback, errorCallback} = await confirmWithDdc(
        `${RETURN}?status=failed`,
      );
      expect(openIframeBridge).toHaveBeenCalledWith(
        DDC.iframe_url,
        DDC.timeout_ms,
        expect.any(Function),
      );
      expect(InAppBrowser.openAuth).not.toHaveBeenCalled();
      expect(retrieveRequests()).toHaveLength(1);
      expect(responseCallback).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({status: 'succeeded'}),
      );
      expect(errorCallback).not.toHaveBeenCalled();
    });

    it('still opens a URL that carries no status', async () => {
      InAppBrowser.openAuth.mockResolvedValue({type: 'cancel'});
      await confirmWithDdc(ACS_URL);
      expect(InAppBrowser.openAuth.mock.calls.map(([url]) => url)).toEqual([
        ACS_URL,
      ]);
      expect(retrieveRequests()).toEqual([]);
    });
  });
});
