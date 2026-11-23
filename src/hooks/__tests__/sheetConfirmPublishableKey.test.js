import {describe, it, expect, jest, beforeEach} from '@jest/globals';
import React from 'react';
import {renderHook, act} from '@testing-library/react-native';
import {encode} from 'base-64';

import {nativeJsonToRecord} from '../../types/SdkTypes.bs.js';
import {nativePropContext} from '../../contexts/NativePropContext.bs.js';
import {useRedirectHook} from '../AllPaymentHooks.bs.js';

const MERCHANT_KEY = 'pk_snd_merchant';

const nativePropWith = sdkAuthorizationKey =>
  nativeJsonToRecord(
    {
      type: 'payment',
      hyperswitchConfig: {publishableKey: MERCHANT_KEY, environment: 'sandbox'},
      paymentSessionConfig: {
        sdkAuthorization: encode(
          `publishable_key=${sdkAuthorizationKey},client_secret=pay_1_secret_abc,payment_id=pay_1`,
        ),
      },
      configuration: {},
      sdkParams: {},
    },
    1,
  );

const confirmRequests = () =>
  global.fetch.mock.calls
    .map(([url]) => String(url))
    .filter(url => url.endsWith('/confirm'));

// Confirms through the sheet's hook with the session's own sdkAuthorization.
const confirmFromSheet = async nativeProp => {
  const wrapper = ({children}) =>
    React.createElement(
      nativePropContext.Provider,
      {value: [nativeProp, () => {}]},
      children,
    );
  const {result} = renderHook(() => useRedirectHook(), {wrapper});
  const errorCallback = jest.fn();
  await act(async () => {
    result.current(
      '{}',
      MERCHANT_KEY,
      'pay_1_secret_abc',
      errorCallback,
      'card',
      undefined,
      jest.fn(),
      false,
      undefined,
    );
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  return errorCallback;
};

beforeEach(() => {
  global.fetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    headers: {get: () => 'application/json'},
    json: async () => ({status: 'succeeded'}),
    text: async () => JSON.stringify({status: 'succeeded'}),
  }));
});

describe('sheet confirm checks the session sdkAuthorization', () => {
  it('confirms when its key matches', async () => {
    const errorCallback = await confirmFromSheet(nativePropWith(MERCHANT_KEY));
    expect(confirmRequests()).toEqual([
      expect.stringContaining('/payments/pay_1/confirm'),
    ]);
    expect(errorCallback).not.toHaveBeenCalledWith(
      expect.objectContaining({code: 'publishable_key_mismatch'}),
      expect.anything(),
      undefined,
    );
  });

  it('refuses before any request when its key differs', async () => {
    const errorCallback = await confirmFromSheet(
      nativePropWith('pk_snd_other'),
    );
    expect(confirmRequests()).toEqual([]);
    expect(errorCallback).toHaveBeenCalledWith(
      expect.objectContaining({code: 'publishable_key_mismatch'}),
      true,
      undefined,
    );
  });
});
