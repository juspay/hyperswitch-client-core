import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import * as React from 'react';
import { render, act } from '@testing-library/react-native';

/* The relay is the host's; here it records what CardWidget asks of it. */
jest.mock('../../../components/modules/HyperVaultRelayNative', () => ({
  isAvailable: jest.fn(() => true),
  openVaultForm: jest.fn(),
  tokenizeVaultForm: jest.fn(),
}));

/* Results and events go out on the widgets' existing channels. */
jest.mock('../../../components/modules/HyperModuleNative', () => ({
  ...jest.requireActual('../../../components/modules/HyperModuleNative'),
  notifyWidgetPaymentResult: jest.fn(),
  emitPaymentEvent: jest.fn(),
  exitCardForm: jest.fn(),
}));

/* The confirm itself (network, 3DS) is the existing redirect hook; it is replaced by a recorder. */
const mockRedirect = jest.fn();
/* The payment's status, as a browser cancel retrieves it (with force_sync) before reporting. */
const mockRetrieve = jest.fn();
jest.mock('../../../hooks/AllPaymentHooks.bs.js', () => ({
  ...jest.requireActual('../../../hooks/AllPaymentHooks.bs.js'),
  useRedirectHook: () => mockRedirect,
  useRetrieveHook: () => mockRetrieve,
}));
jest.mock('../../../hooks/LoggerHook.bs.js', () => ({
  ...jest.requireActual('../../../hooks/LoggerHook.bs.js'),
  useLoggerHook: () => () => {},
}));

const relay = require('../../../components/modules/HyperVaultRelayNative');
const host = require('../../../components/modules/HyperModuleNative');
const { make: CardWidget } = require('../CardWidget.bs.js');
const SdkTypes = require('../../../types/SdkTypes.bs.js');
const NativePropContext = require('../../../contexts/NativePropContext.bs.js');
const CardStrategyContext = require('../../../contexts/CardStrategyContext.bs.js');
const AllApiDataContextNew = require('../../../contexts/AllApiDataContextNew.bs.js');
const LoadingContext = require('../../../contexts/LoadingContext.bs.js');
const SessionStore = require('../../../utility/logics/SessionStore.bs.js');
const UpdateIntentHook = require('../../../hooks/UpdateIntentHook.bs.js');
const AllPaymentHooks = require('../../../hooks/AllPaymentHooks.bs.js');

const ROOT_TAG = 41;
const sdkAuthorization = Buffer.from(
  'publishable_key=pk_snd_123,client_secret=pay_1_secret_abc,payment_id=pay_1',
  'utf8'
).toString('base64');

const SESSION_TAG = 7;

const nativePropWith = ({
  attempt,
  savedCardToken,
  cardForm = { formId: 'form_1' },
  auth = sdkAuthorization,
} = {}) =>
  SdkTypes.nativeJsonToRecord(
    {
      type: 'card',
      hyperswitchConfig: { publishableKey: 'pk_snd_123' },
      paymentSessionConfig: { sdkAuthorization: auth },
      sdkParams: { sessionTag: SESSION_TAG },
      ...(cardForm ? { cardForm } : {}),
      ...(attempt === undefined
        ? {}
        : {
            widgetConfirm: {
              attempt,
              ...(savedCardToken ? { savedCardToken } : {}),
            },
          }),
    },
    ROOT_TAG
  );

/* The payment's /client data, as the router loads it (ReScript's runtime shape). */
const clientData = {
  intent_data: {
    payment_type: 'NORMAL',
    payment_type_str: undefined,
    return_url: 'demo://return',
    is_guest_customer: false,
  },
};

const vaultCard = {
  TAG: 'VaultCard',
  _0: {
    vaultTypeStr: 'hyperswitch',
    config: { TAG: 'HyperswitchVault', sdkAuthorization: 'vault-auth' },
  },
};

const element = (nativeProp, strategy, { loaded = true, data = clientData } = {}) =>
  React.createElement(
    NativePropContext.nativePropContext.Provider,
    { value: [nativeProp, () => {}] },
    React.createElement(
      AllApiDataContextNew.allApiDataContext.Provider,
      { value: [loaded ? data : undefined, undefined, undefined] },
      React.createElement(
        CardStrategyContext.cardStrategyContext.Provider,
        {
          value: {
            strategy,
            getFormState: () => ({ isValid: false, showErrors: false }),
            setFormValid: () => {},
            setShowErrors: () => {},
          },
        },
        React.createElement(CardWidget, {})
      )
    )
  );

const results = () => host.notifyWidgetPaymentResult.mock.calls;
const events = () => host.emitPaymentEvent.mock.calls;

const tokenReply = (tokens) =>
  JSON.stringify({
    commandId: 'c',
    name: 'tokenize',
    ok: true,
    result: { status: 'success', vaultType: 'hyperswitch', data: { tokens } },
  });

/* Lets the relay's promise and its continuation run. */
const settle = () => act(async () => {});

/* The redirect hook answers through ~responseCallback, its 7th (positional) argument, and
   ~errorCallback, its 4th. */
const respond = (call, status) => act(() => call[6]('PaymentSuccess', { status }));
const respondError = (call, error) => act(() => call[3](error, true, undefined));
/* ~onUnsettled, the 9th: the confirm's response carried no payment status; with no response at
   all, the error it gets is the decoder's empty one. */
const respondUnsettled = (call, error = { status: 'failed', code: '', message: 'confirmPayment failed', type_: 'confirmPayment failed' }) =>
  act(() => call[8](error));
const respondNothing = (call) => respondUnsettled(call);

const notReadyResult = {
  status: 'failed',
  type: 'widget_not_ready',
  code: 'widget_not_ready',
  message: expect.any(String),
};

beforeEach(() => {
  jest.clearAllMocks();
  relay.isAvailable.mockImplementation(() => true);
  SessionStore.forget(SESSION_TAG);
});

describe('CardWidget', () => {
  it('opens the vault form once, however often it re-renders', () => {
    const view = render(element(nativePropWith(), vaultCard));
    view.rerender(element(nativePropWith(), vaultCard));

    expect(relay.openVaultForm).toHaveBeenCalledTimes(1);
    const [tag, json] = relay.openVaultForm.mock.calls[0];
    expect(tag).toBe(ROOT_TAG);
    expect(JSON.parse(json)).toMatchObject({
      formId: 'form_1',
      type: 'paymentMethodsForm',
      vaultDetails: { vaultType: 'hyperswitch', vaultData: { sdkAuthorization: 'vault-auth' } },
    });
    expect(events()).toEqual([]);
  });

  it('reports once why a skip profile cannot pay, and opens nothing', () => {
    const view = render(element(nativePropWith(), 'DirectCard'));
    view.rerender(element(nativePropWith(), 'DirectCard'));

    expect(relay.openVaultForm).not.toHaveBeenCalled();
    expect(events()).toEqual([
      [ROOT_TAG, 'error', { code: 'unsupported_configuration', message: expect.any(String) }],
    ]);
  });

  it('reports sdk_not_ready when the host has no relay', () => {
    relay.isAvailable.mockImplementation(() => false);
    render(element(nativePropWith(), vaultCard));

    expect(relay.openVaultForm).not.toHaveBeenCalled();
    expect(events()[0][2].code).toBe('sdk_not_ready');
  });

  it('tokenizes, confirms with the token and reports the outcome', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));

    const view = render(element(nativePropWith(), vaultCard));
    view.rerender(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();

    expect(relay.tokenizeVaultForm).toHaveBeenCalledWith(ROOT_TAG, 'form_1');
    expect(mockRedirect).toHaveBeenCalledTimes(1);
    const call = mockRedirect.mock.calls[0];
    const body = JSON.parse(call[0]);
    expect(body).toMatchObject({ payment_method: 'card', payment_token: 'tok_1' });
    expect(body).not.toHaveProperty('client_secret');

    respond(call, 'succeeded');
    expect(results()).toEqual([[ROOT_TAG, { status: 'succeeded', attempt: 0 }]]);
  });

  it('ignores a confirm that overlaps a running one, and reports only the first', async () => {
    let resolveTokenize;
    relay.tokenizeVaultForm.mockReturnValue(new Promise((resolve) => (resolveTokenize = resolve)));

    const view = render(element(nativePropWith({ attempt: 0 }), vaultCard));
    view.rerender(element(nativePropWith({ attempt: 1 }), vaultCard));

    expect(relay.tokenizeVaultForm).toHaveBeenCalledTimes(1);
    expect(results()).toEqual([]);

    resolveTokenize(tokenReply({ payment_method_token: 'tok_1' }));
    await settle();
    expect(mockRedirect).toHaveBeenCalledTimes(1);
    respond(mockRedirect.mock.calls[0], 'processing');
    expect(results()).toEqual([[ROOT_TAG, { status: 'processing', attempt: 0 }]]);
  });

  it('reports validation_error and confirms nothing when the fields are incomplete', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(
      JSON.stringify({
        ok: true,
        result: {
          status: 'validation_error',
          error: { code: 'validation_error', message: 'x', type: 'validation_error' },
        },
      })
    );
    render(element(nativePropWith({ attempt: 3 }), vaultCard));
    await settle();

    expect(mockRedirect).not.toHaveBeenCalled();
    expect(results()).toEqual([
      [
        ROOT_TAG,
        { status: 'failed', code: 'validation_error', message: expect.any(String), attempt: 3 },
      ],
    ]);
  });

  it('refuses a confirm while the data is still loading, and one for a skip profile', () => {
    render(element(nativePropWith({ attempt: 0 }), 'Pending'));
    render(element(nativePropWith({ attempt: 0 }), 'DirectCard'));

    expect(relay.tokenizeVaultForm).not.toHaveBeenCalled();
    expect(results().map(([, payload]) => payload.code)).toEqual([
      'widget_not_ready',
      'unsupported_configuration',
    ]);
  });

  it('answers widget_not_ready, and tokenizes nothing, until the payment data has loaded', () => {
    render(element(nativePropWith({ attempt: 0 }), vaultCard, { loaded: false }));

    expect(relay.tokenizeVaultForm).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(results()).toEqual([[ROOT_TAG, notReadyResult]]);
  });

  it('answers widget_not_ready, and tokenizes nothing, while an intent update runs', () => {
    SessionStore.publish(SESSION_TAG, 'IntentUpdating');
    render(element(nativePropWith({ attempt: 0 }), vaultCard));

    expect(relay.tokenizeVaultForm).not.toHaveBeenCalled();
    expect(results()).toEqual([[ROOT_TAG, notReadyResult]]);
  });

  it("builds the confirm from the payment's loaded data: a known customer's mandate", async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    const mandate = {
      intent_data: {
        ...clientData.intent_data,
        payment_type: 'SETUP_MANDATE',
        payment_type_str: 'setup_mandate',
        is_guest_customer: false,
      },
    };
    render(element(nativePropWith({ attempt: 0 }), vaultCard, { data: mandate }));
    await settle();

    const body = JSON.parse(mockRedirect.mock.calls[0][0]);
    expect(body).toMatchObject({ payment_type: 'setup_mandate' });
    expect(body).toHaveProperty('customer_acceptance');
  });

  it('keeps a cancelled payment cancelled, and a failure with its code', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    /* The payment is still waiting on the payer: the cancel stands. */
    mockRetrieve.mockResolvedValue({ status: 'requires_customer_action' });
    const view = render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respondError(mockRedirect.mock.calls[0], {
      status: 'cancelled',
      message: '',
      code: '',
      type_: '',
    });
    await settle();

    view.rerender(element(nativePropWith({ attempt: 1 }), vaultCard));
    await settle();
    respondError(mockRedirect.mock.calls[1], {
      status: 'failed',
      code: 'IR_19',
      message: 'Declined',
    });

    expect(results()).toEqual([
      [
        ROOT_TAG,
        {
          status: 'cancelled',
          code: 'payment_cancelled',
          message: expect.any(String),
          attempt: 0,
        },
      ],
      [ROOT_TAG, { status: 'failed', code: 'IR_19', message: 'Declined', attempt: 1 }],
    ]);
  });

  it("reports what the bank did when the payer closes the browser after it approved", async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    mockRetrieve.mockResolvedValue({ status: 'succeeded' });
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respondError(mockRedirect.mock.calls[0], { status: 'cancelled', message: '', code: '', type_: '' });
    await settle();

    /* Retrieved once, synced with the processor (force_sync), before anything was reported. */
    expect(mockRetrieve).toHaveBeenCalledTimes(1);
    expect(mockRetrieve.mock.calls[0][3]).toBe(true);
    expect(results()).toEqual([[ROOT_TAG, { status: 'succeeded', attempt: 0 }]]);
  });

  it('reports an unknown outcome, not a cancel, when a cancelled payment cannot be read', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    mockRetrieve.mockRejectedValue(new Error('offline'));
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respondError(mockRedirect.mock.calls[0], { status: 'cancelled', message: '', code: '', type_: '' });
    await settle();

    expect(results()).toEqual([
      [
        ROOT_TAG,
        {
          status: 'failed',
          type: 'unknown_outcome',
          code: 'unknown_outcome',
          message: expect.any(String),
          attempt: 0,
        },
      ],
    ]);
  });

  it('reconciles a confirm whose response was lost, instead of reporting a failure', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    mockRetrieve.mockResolvedValueOnce({ status: 'succeeded' });
    const view = render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respondNothing(mockRedirect.mock.calls[0]);
    await settle();
    expect(mockRetrieve.mock.calls[0][3]).toBe(true);
    expect(results()).toEqual([[ROOT_TAG, { status: 'succeeded', attempt: 0 }]]);

    /* When the backend cannot be read either, the outcome is unknown, never failed. */
    mockRetrieve.mockRejectedValueOnce(new Error('offline'));
    view.rerender(element(nativePropWith({ attempt: 1 }), vaultCard));
    await settle();
    respondNothing(mockRedirect.mock.calls[1]);
    await settle();
    expect(results()[1][1]).toMatchObject({ code: 'unknown_outcome', attempt: 1 });
  });

  it('reports a payment that had already succeeded (IR_16) as succeeded, not failed', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    mockRetrieve.mockResolvedValue({ status: 'succeeded' });
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respondUnsettled(mockRedirect.mock.calls[0], {
      status: 'failed',
      code: 'IR_16',
      message: 'This payment has already been succeeded',
      type_: 'invalid_request',
    });
    await settle();
    expect(results()).toEqual([[ROOT_TAG, { status: 'succeeded', attempt: 0 }]]);
  });

  it("reports an API error's own code once the backend says nothing was paid", async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    mockRetrieve.mockResolvedValue({ status: 'requires_payment_method' });
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respondUnsettled(mockRedirect.mock.calls[0], {
      status: 'failed',
      code: 'IR_05',
      message: 'Card number is invalid',
      type_: 'invalid_request',
    });
    await settle();
    expect(results()).toEqual([
      [ROOT_TAG, { status: 'failed', code: 'IR_05', message: 'Card number is invalid', type: 'invalid_request', attempt: 0 }],
    ]);
  });

  it('keeps a partial authorization available to capture', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    mockRetrieve.mockResolvedValue({ status: 'partially_authorized_and_requires_capture' });
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respondNothing(mockRedirect.mock.calls[0]);
    await settle();
    expect(results()).toEqual([
      [ROOT_TAG, { status: 'partially_authorized_and_requires_capture', attempt: 0 }],
    ]);
  });

  it('never reports a browser return it cannot read as completed', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    mockRetrieve.mockResolvedValue({ status: 'failed' });
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    /* What the redirect handler passes for a callback URL with no known status. */
    respondError(mockRedirect.mock.calls[0], {
      status: JSON.stringify({ paymentID: '', amount: '', status: 'Error' }),
      code: '',
      message: '',
      type_: '',
    });
    await settle();
    expect(mockRetrieve).toHaveBeenCalledTimes(1);
    expect(results()).toEqual([
      [ROOT_TAG, { status: 'failed', code: 'payment_failed', message: expect.any(String), attempt: 0 }],
    ]);
  });

  it("reconciles the SDK's own unknown error before reporting", async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    mockRetrieve.mockResolvedValue({ status: 'processing' });
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respondError(mockRedirect.mock.calls[0], {
      status: 'failed',
      code: 'confirmPayment failed',
      message: 'An unknown error has occurred please retry',
      type_: '',
    });
    await settle();
    expect(results()).toEqual([[ROOT_TAG, { status: 'processing', attempt: 0 }]]);
  });

  it('keeps a manual-capture status as it is', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respond(mockRedirect.mock.calls[0], 'requires_capture');
    expect(mockRetrieve).not.toHaveBeenCalled();
    expect(results()).toEqual([[ROOT_TAG, { status: 'requires_capture', attempt: 0 }]]);
  });

  it('reports money taken when the payer closed the browser after a partial capture', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    mockRetrieve.mockResolvedValue({ status: 'partially_captured' });
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respondError(mockRedirect.mock.calls[0], { status: 'cancelled', message: '', code: '', type_: '' });
    await settle();
    expect(results()).toEqual([[ROOT_TAG, { status: 'partially_captured', attempt: 0 }]]);
  });

  it('confirms nothing when the payment changed while the card was being tokenized', async () => {
    let resolveTokenize;
    relay.tokenizeVaultForm.mockReturnValue(new Promise((resolve) => (resolveTokenize = resolve)));
    const view = render(element(nativePropWith({ attempt: 0 }), vaultCard));
    const otherPayment = Buffer.from(
      'publishable_key=pk_snd_123,client_secret=pay_2_secret_def,payment_id=pay_2',
      'utf8'
    ).toString('base64');
    view.rerender(element(nativePropWith({ attempt: 0, auth: otherPayment }), vaultCard));
    resolveTokenize(tokenReply({ payment_method_token: 'tok_1' }));
    await settle();

    expect(mockRedirect).not.toHaveBeenCalled();
    expect(results()).toEqual([
      [ROOT_TAG, { status: 'failed', code: 'widget_not_ready', message: expect.any(String), attempt: 0 }],
    ]);
  });

  it('confirms nothing when the session switched payment before the widget re-rendered', async () => {
    let resolveTokenize;
    relay.tokenizeVaultForm.mockReturnValue(new Promise((resolve) => (resolveTokenize = resolve)));
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    const paymentB = nativePropWith({
      auth: Buffer.from(
        'publishable_key=pk_snd_123,client_secret=pay_2_secret_def,payment_id=pay_2',
        'utf8'
      ).toString('base64'),
    }).paymentSessionConfig;
    /* The store has B at once; the widget is not re-rendered before the token arrives. */
    SessionStore.publish(SESSION_TAG, { TAG: 'IntentSwitched', _0: paymentB });
    resolveTokenize(tokenReply({ payment_method_token: 'tok_1' }));
    await settle();

    expect(mockRedirect).not.toHaveBeenCalled();
    expect(results()).toEqual([
      [ROOT_TAG, { status: 'failed', code: 'widget_not_ready', message: expect.any(String), attempt: 0 }],
    ]);
  });

  it('confirms nothing when the intent was updated in place while the card was being tokenized', async () => {
    let resolveTokenize;
    relay.tokenizeVaultForm.mockReturnValue(new Promise((resolve) => (resolveTokenize = resolve)));
    const prop = nativePropWith({ attempt: 0 });
    render(element(prop, vaultCard));
    /* The same payment, refreshed: the credentials do not change, its /client data does. */
    SessionStore.publish(SESSION_TAG, { TAG: 'IntentSwitched', _0: prop.paymentSessionConfig });
    resolveTokenize(tokenReply({ payment_method_token: 'tok_1' }));
    await settle();

    expect(mockRedirect).not.toHaveBeenCalled();
    expect(results()).toEqual([
      [ROOT_TAG, { status: 'failed', code: 'widget_not_ready', message: expect.any(String), attempt: 0 }],
    ]);
  });

  it('confirms nothing when the form went away before the token arrived', async () => {
    let resolveTokenize;
    relay.tokenizeVaultForm.mockReturnValue(new Promise((resolve) => (resolveTokenize = resolve)));
    const view = render(element(nativePropWith({ attempt: 0 }), vaultCard));
    view.unmount();
    resolveTokenize(tokenReply({ payment_method_token: 'tok_1' }));
    await settle();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('reports each attempt once, even when the payment flow answers twice', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    const call = mockRedirect.mock.calls[0];
    respondError(call, { status: 'failed', code: 'IR_19', message: 'Declined' });
    respond(call, 'succeeded');

    expect(results()).toEqual([
      [ROOT_TAG, { status: 'failed', code: 'IR_19', message: 'Declined', attempt: 0 }],
    ]);
  });

  it('reports an unknown outcome, never a success, when the answer carries no status', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    /* Reconciled first; the backend cannot settle it either. */
    mockRetrieve.mockResolvedValue({});
    render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    respond(mockRedirect.mock.calls[0], undefined);
    await settle();

    expect(results()).toEqual([
      [
        ROOT_TAG,
        {
          status: 'failed',
          type: 'unknown_outcome',
          code: 'unknown_outcome',
          message: expect.any(String),
          attempt: 0,
        },
      ],
    ]);
  });

  it('pays a saved card with the token the confirm names and the tokenized CVC', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(
      JSON.stringify({
        ok: true,
        result: {
          status: 'success',
          vaultType: 'hyperswitch',
          data: { tokens: { payment_method_token: 'cvc_tok' }, savedCard: {} },
        },
      })
    );
    render(element(nativePropWith({ attempt: 0, savedCardToken: 'pm_saved' }), vaultCard));
    await settle();

    expect(mockRedirect).toHaveBeenCalledTimes(1);
    const body = JSON.parse(mockRedirect.mock.calls[0][0]);
    expect(body).toMatchObject({
      payment_method: 'card',
      payment_token: 'pm_saved',
    });
    expect(JSON.stringify(body)).toContain('cvc_tok');
  });

  it('pays nothing when the confirm names a saved card but the form tokenized a new card', async () => {
    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_new' }));
    render(element(nativePropWith({ attempt: 0, savedCardToken: 'pm_saved' }), vaultCard));
    await settle();

    expect(mockRedirect).not.toHaveBeenCalled();
    expect(results()).toEqual([
      [
        ROOT_TAG,
        {
          status: 'failed',
          code: 'tokenization_failed',
          message: expect.any(String),
          attempt: 0,
        },
      ],
    ]);
  });

  it('reports sdk_not_ready when the form cannot be reached, and confirms again after it', async () => {
    relay.tokenizeVaultForm.mockRejectedValueOnce(new Error('no form'));
    const view = render(element(nativePropWith({ attempt: 0 }), vaultCard));
    await settle();
    expect(results()).toEqual([
      [
        ROOT_TAG,
        { status: 'failed', code: 'sdk_not_ready', message: expect.any(String), attempt: 0 },
      ],
    ]);

    relay.tokenizeVaultForm.mockResolvedValue(tokenReply({ payment_method_token: 'tok_1' }));
    view.rerender(element(nativePropWith({ attempt: 1 }), vaultCard));
    await settle();
    expect(mockRedirect).toHaveBeenCalledTimes(1);
  });
});

describe('CardWidget and an intent update', () => {
  /* Renders the update-intent listener as the router does, and records what it sets. */
  const listen = (nativeProp) => {
    const setNativeProp = jest.fn();
    const Probe = () => {
      UpdateIntentHook.useUpdateIntentListener();
      return null;
    };
    render(
      React.createElement(
        NativePropContext.nativePropContext.Provider,
        { value: [nativeProp, setNativeProp] },
        React.createElement(
          LoadingContext.loadingContext.Provider,
          { value: ['FillingDetails', () => {}] },
          React.createElement(Probe, {})
        )
      )
    );
    return setNativeProp;
  };

  it('follows the new payment, like the other widgets', () => {
    const nativeProp = nativePropWith();
    const setNativeProp = listen(nativeProp);
    const switched = {
      ...nativeProp.paymentSessionConfig,
      paymentId: 'pay_2',
      clientSecret: 'pay_2_secret_new',
    };

    act(() => SessionStore.publish(SESSION_TAG, { TAG: 'IntentSwitched', _0: switched }));

    expect(setNativeProp).toHaveBeenCalledWith(
      expect.objectContaining({ paymentSessionConfig: switched })
    );
  });
});

describe('a card widget whose data could not load', () => {
  const failLoad = (nativeProp) => {
    const Probe = () => {
      const handle = AllPaymentHooks.useHandleSuccessFailure();
      React.useEffect(() => {
        handle({ status: 'failed', code: 'IR_00', message: 'load failed' }, true, true, undefined);
      }, []);
      return null;
    };
    render(
      React.createElement(
        NativePropContext.nativePropContext.Provider,
        { value: [nativeProp, () => {}] },
        React.createElement(Probe, {})
      )
    );
  };

  it('is an error event for a hosted card form', () => {
    failLoad(nativePropWith());
    expect(events()).toEqual([[ROOT_TAG, 'error', { code: 'IR_00', message: 'load failed' }]]);
    expect(host.exitCardForm).not.toHaveBeenCalled();
  });

  it('still exits a legacy card widget, which attaches no card form', () => {
    failLoad(nativePropWith({ cardForm: null }));
    expect(host.exitCardForm).toHaveBeenCalledTimes(1);
    expect(events()).toEqual([]);
  });
});
