import {describe, it, expect} from '@jest/globals';
import {encode} from 'base-64';

import {nativeJsonToRecord} from '../../../types/SdkTypes.bs.js';
import {withSdkAuthorization} from '../PaymentUtils.bs.js';

const MERCHANT_KEY = 'pk_snd_merchant';

const authorization = (publishableKey, paymentId) =>
  encode(
    `publishable_key=${publishableKey},client_secret=${paymentId}_secret_abc,payment_id=${paymentId}`,
  );

const SESSION_AUTH = authorization(MERCHANT_KEY, 'pay_1');

const nativeProp = nativeJsonToRecord(
  {
    type: 'payment',
    hyperswitchConfig: {publishableKey: MERCHANT_KEY},
    paymentSessionConfig: {sdkAuthorization: SESSION_AUTH},
    configuration: {},
    sdkParams: {},
  },
  1,
);

describe('withSdkAuthorization', () => {
  it('refuses an sdkAuthorization for another publishable key', () => {
    const result = withSdkAuthorization(
      nativeProp,
      authorization('pk_snd_other', 'pay_2'),
    );

    expect(result.TAG).toBe('Error');
    expect(result._0.code).toBe('publishable_key_mismatch');
  });

  it("moves to the new intent for the merchant's own key", () => {
    const next = authorization(MERCHANT_KEY, 'pay_2');
    const result = withSdkAuthorization(nativeProp, next);

    expect(result.TAG).toBe('Ok');
    expect(result._0.paymentSessionConfig).toMatchObject({
      sdkAuthorization: next,
      clientSecret: 'pay_2_secret_abc',
      paymentId: 'pay_2',
    });
    expect(result._0.hyperswitchConfig.publishableKey).toBe(MERCHANT_KEY);
  });

  it('keeps the session when the sdkAuthorization is empty or unchanged', () => {
    for (const same of ['', SESSION_AUTH]) {
      const result = withSdkAuthorization(nativeProp, same);
      expect(result.TAG).toBe('Ok');
      expect(result._0).toBe(nativeProp);
    }
  });
});
