/* The web SDK's postMessage traffic with the page embedding it, against a fake framed window. */
const {describe, it, expect, jest, afterEach} = require('@jest/globals');

// The web build: WebKit picks its platform when it loads.
require('react-native').Platform.OS = 'web';
const {renderHook} = require('@testing-library/react-native');
const Window = require('../Window.bs.js');
const WebKit = require('../../../hooks/WebKit.bs.js');

const MERCHANT = 'https://merchant.example';
const INTERMEDIATE = 'https://intermediate.example';
const SDK = 'https://sdk.example';
const STATUS = JSON.stringify({
  status: 'succeeded',
  message: '',
  code: '',
  type: '',
});
const GPAY_REQUEST = JSON.stringify({gpayRequest: {}});
const SDK_LOADED = JSON.stringify({sdkLoaded: true});

const GLOBALS = [
  'parent',
  'location',
  'document',
  'addEventListener',
  'removeEventListener',
  'postMessage',
];
afterEach(() => GLOBALS.forEach(name => delete global[name]));

// framed: the SDK page sits in an iframe, so window.parent is the embedding page.
const loadSdk = ({framed = true, ancestorOrigins, referrer = ''} = {}) => {
  const listeners = new Set();
  const parent = framed ? {postMessage: jest.fn()} : global;
  if (!framed) global.postMessage = jest.fn();
  Object.assign(global, {
    parent,
    location: {origin: SDK, ancestorOrigins},
    document: {referrer},
    addEventListener: (type, listener) =>
      type === 'message' && listeners.add(listener),
    removeEventListener: (type, listener) => listeners.delete(listener),
  });
  Window.embedderOriginFromMessages.contents = undefined;

  const onInitialProps = jest.fn();
  Window.registerEventListener('initialProps', onInitialProps);
  const {result} = renderHook(() => {
    Window.useEventListener();
    return WebKit.useWebKit();
  });

  const receive = (payload, {source, origin}) =>
    listeners.forEach(listener =>
      listener({data: JSON.stringify(payload), source, origin}),
    );
  const sent = () => (framed ? parent : global).postMessage.mock.calls;
  return {parent, receive, sent, onInitialProps, webKit: result.current};
};

const initialProps = {initialProps: {props: {type: 'payment'}}};

describe('web SDK in an iframe', () => {
  it('direct embedding: everything goes to the merchant origin', () => {
    const sdk = loadSdk({
      ancestorOrigins: [MERCHANT],
      referrer: `${MERCHANT}/checkout`,
    });

    sdk.webKit.sdkInitialised(SDK_LOADED);
    sdk.receive(initialProps, {source: sdk.parent, origin: MERCHANT});
    sdk.webKit.exitPaymentSheet(STATUS);

    expect(sdk.onInitialProps).toHaveBeenCalledWith({props: {type: 'payment'}});
    expect(sdk.sent()).toEqual([
      [SDK_LOADED, MERCHANT],
      [STATUS, MERCHANT],
    ]);
  });

  describe('reached through an intermediate page, without ancestorOrigins', () => {
    const load = () =>
      loadSdk({ancestorOrigins: undefined, referrer: `${INTERMEDIATE}/hop`});

    it('sends only sdkLoaded before the parent has spoken, and never to the referrer', () => {
      const sdk = load();

      sdk.webKit.sdkInitialised(SDK_LOADED);
      sdk.webKit.exitPaymentSheet(STATUS);
      sdk.webKit.launchGPay(GPAY_REQUEST);

      expect(sdk.sent()).toEqual([[SDK_LOADED, '*']]);
    });

    it('delivers the final status to the parent once it has sent initialProps', () => {
      const sdk = load();

      sdk.webKit.sdkInitialised(SDK_LOADED);
      sdk.receive(initialProps, {source: sdk.parent, origin: MERCHANT});
      sdk.webKit.launchGPay(GPAY_REQUEST);
      sdk.webKit.exitPaymentSheet(STATUS);

      expect(sdk.onInitialProps).toHaveBeenCalledWith({
        props: {type: 'payment'},
      });
      expect(sdk.sent()).toEqual([
        [SDK_LOADED, '*'],
        [GPAY_REQUEST, MERCHANT],
        [STATUS, MERCHANT],
      ]);
      expect(JSON.stringify(sdk.sent())).not.toContain(INTERMEDIATE);
    });

    it('ignores another window, which neither configures the SDK nor sets the origin', () => {
      const sdk = load();
      const popup = {postMessage: jest.fn()};

      sdk.receive(initialProps, {
        source: popup,
        origin: 'https://attacker.example',
      });
      sdk.webKit.exitPaymentSheet(STATUS);

      expect(sdk.onInitialProps).not.toHaveBeenCalled();
      expect(sdk.sent()).toEqual([]);
    });
  });
});

describe('web SDK in a Lite WebView (not framed)', () => {
  it('accepts the props the native side posts to the page itself', () => {
    const sdk = loadSdk({framed: false});

    sdk.receive(initialProps, {source: global, origin: SDK});

    expect(sdk.onInitialProps).toHaveBeenCalledWith({props: {type: 'payment'}});
  });
});
