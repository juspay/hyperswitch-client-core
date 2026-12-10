import {describe, it, expect, jest, beforeEach} from '@jest/globals';
import {encode} from 'base-64';

import {nativeJsonToRecord} from '../../types/SdkTypes.bs.js';
import {confirmCall} from '../HeadlessCommon.bs.js';

const MERCHANT_KEY = 'pk_snd_merchant';
const OTHER_KEY = 'pk_snd_other';

const sdkAuthorization = (publishableKey, paymentId) =>
  encode(
    `publishable_key=${publishableKey},client_secret=${paymentId}_secret_abc,payment_id=${paymentId},profile_id=pro_1`,
  );

const nativePropWith = sessionAuthorization =>
  nativeJsonToRecord(
    {
      type: 'payment',
      hyperswitchConfig: {publishableKey: MERCHANT_KEY, environment: 'sandbox'},
      paymentSessionConfig: {sdkAuthorization: sessionAuthorization},
      configuration: {},
      sdkParams: {},
    },
    1,
  );

const confirmRequests = () =>
  global.fetch.mock.calls
    .map(([url]) => String(url))
    .filter(url => url.endsWith('/confirm'));

const run = async (nativeProp, supplied) => {
  const exitHeadless = jest.fn();
  await confirmCall({exitHeadless}, '{}', nativeProp, supplied);
  return exitHeadless;
};

const exitCode = exitHeadless => {
  const payload = exitHeadless.mock.calls[0]?.[1];
  return payload?.code;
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

describe('headless confirm checks the sdkAuthorization it sends', () => {
  describe('inherited from the session', () => {
    it('confirms when its key matches', async () => {
      const exitHeadless = await run(
        nativePropWith(sdkAuthorization(MERCHANT_KEY, 'pay_1')),
        undefined,
      );
      expect(confirmRequests()).toEqual([
        expect.stringContaining('/payments/pay_1/confirm'),
      ]);
      expect(exitCode(exitHeadless)).not.toBe('publishable_key_mismatch');
    });

    it('refuses before any request when its key differs', async () => {
      const exitHeadless = await run(
        nativePropWith(sdkAuthorization(OTHER_KEY, 'pay_1')),
        undefined,
      );
      expect(confirmRequests()).toEqual([]);
      expect(exitCode(exitHeadless)).toBe('publishable_key_mismatch');
    });
  });

  describe('supplied by the callback', () => {
    const session = sdkAuthorization(MERCHANT_KEY, 'pay_1');

    it('confirms when its key matches', async () => {
      const exitHeadless = await run(
        nativePropWith(session),
        sdkAuthorization(MERCHANT_KEY, 'pay_2'),
      );
      expect(confirmRequests()).toEqual([
        expect.stringContaining('/payments/pay_2/confirm'),
      ]);
      expect(exitCode(exitHeadless)).not.toBe('publishable_key_mismatch');
    });

    it('refuses before any request when its key differs', async () => {
      const exitHeadless = await run(
        nativePropWith(session),
        sdkAuthorization(OTHER_KEY, 'pay_2'),
      );
      expect(confirmRequests()).toEqual([]);
      expect(exitCode(exitHeadless)).toBe('publishable_key_mismatch');
    });
  });
});
