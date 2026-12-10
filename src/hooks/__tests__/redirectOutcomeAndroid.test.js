import {describe, it, expect, jest, beforeEach} from '@jest/globals';
import {encode} from 'base-64';

jest.mock('react-native-inappbrowser-reborn', () => ({
  InAppBrowser: {openAuth: jest.fn(), isAvailable: jest.fn(async () => true)},
}));

// On Android the redirect result is read from `message`, which a cancel does not carry.
let InAppBrowser;
let browserRedirectionHandler;
let nativeProp;
jest.isolateModules(() => {
  require('react-native').Platform.OS = 'android';
  ({InAppBrowser} = require('react-native-inappbrowser-reborn'));
  ({
    browserRedirectionHandler,
  } = require('../../headless/HeadlessCommon.bs.js'));
  const {nativeJsonToRecord} = require('../../types/SdkTypes.bs.js');
  nativeProp = nativeJsonToRecord(
    {
      type: 'payment',
      hyperswitchConfig: {
        publishableKey: 'pk_snd_merchant',
        environment: 'sandbox',
      },
      paymentSessionConfig: {
        sdkAuthorization: encode(
          'publishable_key=pk_snd_merchant,client_secret=pay_1_secret_abc,payment_id=pay_1',
        ),
      },
      configuration: {},
      sdkParams: {},
    },
    1,
  );
});

const retrieveRequests = () =>
  global.fetch.mock.calls
    .map(([url]) => String(url))
    .filter(url => /\/payments\/pay_1\?/.test(url));

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    headers: {get: () => 'application/json'},
    json: async () => ({status: 'succeeded'}),
    text: async () => '{"status":"succeeded"}',
  }));
});

describe('headless redirect on Android', () => {
  it('keeps a cancel without a message as a cancellation', async () => {
    InAppBrowser.openAuth.mockResolvedValue({type: 'cancel'});
    const responseCallback = jest.fn();
    const errorCallback = jest.fn();
    await browserRedirectionHandler(
      nativeProp,
      'https://acs.example/x',
      responseCallback,
      errorCallback,
      false,
    );
    expect(retrieveRequests()).toEqual([]);
    expect(errorCallback).toHaveBeenCalledWith(
      expect.objectContaining({status: 'cancelled'}),
    );
  });

  it('retrieves when the message returns a status', async () => {
    InAppBrowser.openAuth.mockResolvedValue({
      type: 'success',
      message: 'app://return?status=failed&payment_id=pay_1',
    });
    const responseCallback = jest.fn();
    await browserRedirectionHandler(
      nativeProp,
      'https://acs.example/x',
      responseCallback,
      jest.fn(),
      false,
    );
    expect(retrieveRequests()).toHaveLength(1);
    expect(responseCallback).toHaveBeenCalledWith(
      expect.objectContaining({status: 'succeeded'}),
    );
  });
});
