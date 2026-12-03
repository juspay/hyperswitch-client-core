import { describe, it, expect } from '@jest/globals';

import * as Flow from '../CardWidgetFlow.bs.js';
import { readFormDescriptor } from '../../../payment-methods/hosted/descriptor';
import { PROTOCOL_VERSION, SURFACE_TYPE_FORM } from '../../../payment-methods/hosted/protocol';
import { errorResult } from '../../../payment-methods/core/results';

/* ReScript's runtime shapes for the values CardWidget receives. */
const hyperswitchVault = {
  vaultTypeStr: 'hyperswitch',
  config: { TAG: 'HyperswitchVault', sdkAuthorization: 'vault-auth' },
};
const vgsVault = {
  vaultTypeStr: 'vgs',
  config: { TAG: 'VgsVault', vaultId: 'tnt_123', environment: 'sandbox' },
};

const descriptor = (vaultDetails, extra = {}) =>
  Flow.descriptorOf(
    'form_1',
    'pk_snd_123',
    extra.profileId,
    'SANDBOX',
    vaultDetails,
    extra.appearance,
    extra.locale
  );

/* The hosted form's PM_COMMAND_RESULT for one tokenize, as the relay hands it over. */
const reply = (result, ok = true, message) =>
  JSON.stringify({ commandId: 'c1', name: 'tokenize', ok, message, result });

describe('descriptorOf', () => {
  it('builds a descriptor the hosted form accepts, with the vault details it needs', () => {
    const built = descriptor(hyperswitchVault, { profileId: 'pro_1', locale: 'en' });
    const parsed = readFormDescriptor(built);

    expect(parsed.ok).toBe(true);
    expect(built).toEqual({
      protocolVersion: PROTOCOL_VERSION,
      type: SURFACE_TYPE_FORM,
      formId: 'form_1',
      purpose: 'pay',
      hyper: { publishableKey: 'pk_snd_123', environment: 'SANDBOX', profileId: 'pro_1' },
      vaultDetails: {
        vaultType: 'hyperswitch',
        vaultData: { sdkAuthorization: 'vault-auth', environment: 'SANDBOX' },
      },
      locale: 'en',
    });
  });

  it('passes a VGS vault and the merchant appearance through unchanged', () => {
    const appearance = { variables: { colorPrimary: '#000' } };
    const built = descriptor(vgsVault, { appearance });

    expect(readFormDescriptor(built).ok).toBe(true);
    expect(built.vaultDetails).toEqual({
      vaultType: 'vgs',
      vaultData: { vaultId: 'tnt_123', environment: 'sandbox' },
    });
    expect(built.appearance).toBe(appearance);
    expect(built).not.toHaveProperty('locale');
  });
});

describe("descriptorOf and the merchant's endpoints", () => {
  const withEndpoints = (customEndpoints) =>
    Flow.descriptorOf(
      'form_1',
      'pk_snd_123',
      undefined,
      'SANDBOX',
      hyperswitchVault,
      undefined,
      undefined,
      customEndpoints
    );

  it('carries a common endpoint, so a paying form tokenizes against it', () => {
    const built = withEndpoints({
      overrideEndpoints: undefined,
      commonEndpoint: 'https://vault.acme.test/api',
    });
    expect(readFormDescriptor(built).ok).toBe(true);
    expect(built.hyper.customEndpoints).toEqual({ commonEndpoint: 'https://vault.acme.test/api' });
  });

  it('carries override endpoints, leaving out the ones not set', () => {
    const built = withEndpoints({
      overrideEndpoints: {
        customBackendEndpoint: 'https://api.acme.test',
        customLoggingEndpoint: undefined,
        customAssetEndpoint: undefined,
      },
      commonEndpoint: undefined,
    });
    expect(built.hyper.customEndpoints).toEqual({
      overrideEndpoints: { customBackendEndpoint: 'https://api.acme.test' },
    });
  });

  it('adds nothing when the merchant set no endpoints', () => {
    expect(descriptor(hyperswitchVault).hyper).not.toHaveProperty('customEndpoints');
    expect(
      withEndpoints({ overrideEndpoints: undefined, commonEndpoint: '' }).hyper
    ).not.toHaveProperty('customEndpoints');
  });
});

describe('vaultEndpointsOf', () => {
  it('gives the vault the backend this SDK resolves from a commonEndpoint (host/api)', () => {
    expect(
      Flow.vaultEndpointsOf({ overrideEndpoints: undefined, commonEndpoint: 'https://proxy.example' })
    ).toEqual({
      commonEndpoint: undefined,
      overrideEndpoints: {
        customBackendEndpoint: 'https://proxy.example/api',
        customLoggingEndpoint: 'https://proxy.example/api/logs/sdk',
        customAssetEndpoint: undefined,
      },
    });
  });

  it('passes explicit overrides through unchanged', () => {
    const overrideEndpoints = {
      customBackendEndpoint: 'https://api.acme.test',
      customLoggingEndpoint: 'https://logs.acme.test',
      customAssetEndpoint: 'https://assets.acme.test',
    };
    expect(Flow.vaultEndpointsOf({ overrideEndpoints, commonEndpoint: undefined })).toEqual({
      commonEndpoint: undefined,
      overrideEndpoints,
    });
  });

  it('is what reaches the descriptor', () => {
    const built = Flow.descriptorOf(
      'form_1',
      'pk_snd_123',
      undefined,
      'SANDBOX',
      hyperswitchVault,
      undefined,
      undefined,
      Flow.vaultEndpointsOf({ overrideEndpoints: undefined, commonEndpoint: 'https://proxy.example' })
    );
    expect(built.hyper.customEndpoints).toEqual({
      overrideEndpoints: {
        customBackendEndpoint: 'https://proxy.example/api',
        customLoggingEndpoint: 'https://proxy.example/api/logs/sdk',
      },
    });
  });
});

describe('standingOf', () => {
  it('reports as they are only statuses a host understands; the rest are reconciled', () => {
    const tag = (status) => Flow.standingOf(status);
    for (const done of ['succeeded', 'processing', 'requires_capture', 'partially_captured',
      'partially_captured_and_capturable', 'partially_authorized_and_requires_capture',
      'partially_captured_and_processing', 'requires_merchant_action']) {
      expect(tag(done)).toBe('Done');
    }
    expect(tag('cancelled')).toBe('Cancelled');
    expect(tag('failed')).toBe('Failed');
    for (const notPaid of ['requires_customer_action', 'requires_payment_method', 'requires_confirmation', 'expired']) {
      expect(tag(notPaid)).toBe('NotPaid');
    }
    for (const unclear of ['', 'Error', '{"status":"Error"}', 'conflicted', 'review', 'cancelled_post_capture']) {
      expect(tag(unclear)).toBe('Unclear');
    }
  });
});

describe('outcomeOfReply', () => {
  it('turns a Hyperswitch vault token into a payment_token', () => {
    const outcome = Flow.outcomeOfReply(
      reply({
        status: 'success',
        vaultType: 'hyperswitch',
        data: { tokens: { payment_method_token: 'tok_1' } },
      })
    );
    expect(outcome).toEqual({
      TAG: 'Tokenized',
      _0: { fragment: { payment_token: 'tok_1' }, savedCardToken: undefined },
    });
  });

  it('turns VGS aliases into vault_card', () => {
    const outcome = Flow.outcomeOfReply(
      reply({
        status: 'success',
        vaultType: 'vgs',
        data: {
          tokens: {
            json: {
              card_number: 'alias_pan',
              card_cvc: 'alias_cvc',
              expiration_date: '12 / 30',
            },
          },
        },
      })
    );
    expect(outcome.TAG).toBe('Tokenized');
    expect(outcome._0.fragment).toEqual({
      payment_method_data: {
        vault_card: {
          card_number: 'alias_pan',
          card_cvc: 'alias_cvc',
          card_exp_month: '12',
          card_exp_year: '2030',
        },
      },
    });
  });

  it('confirms a saved card with its own token and the tokenized CVC', () => {
    const outcome = Flow.outcomeOfReply(
      reply({
        status: 'success',
        vaultType: 'hyperswitch',
        data: {
          tokens: { payment_method_token: 'cvc_tok' },
          savedCard: { paymentMethodToken: 'pm_saved' },
        },
      })
    );
    expect(outcome).toEqual({
      TAG: 'Tokenized',
      _0: {
        fragment: { payment_method_data: { card_token: { card_cvc_token: 'cvc_tok' } } },
        savedCardToken: 'pm_saved',
      },
    });
  });

  it('confirms with the saved card the confirm names when the vault only tokenized the CVC', () => {
    const outcome = Flow.outcomeOfReply(
      reply({
        status: 'success',
        vaultType: 'hyperswitch',
        data: { tokens: { payment_method_token: 'cvc_tok' }, savedCard: {} },
      }),
      'token_saved'
    );
    expect(outcome).toEqual({
      TAG: 'Tokenized',
      _0: {
        fragment: { payment_method_data: { card_token: { card_cvc_token: 'cvc_tok' } } },
        savedCardToken: 'token_saved',
      },
    });
  });

  it('refuses a confirm that names a saved card when the form tokenized a new card', () => {
    const outcome = Flow.outcomeOfReply(
      reply({
        status: 'success',
        vaultType: 'hyperswitch',
        data: { tokens: { payment_method_token: 'tok_new' } },
      }),
      'token_saved'
    );
    expect(outcome).toEqual({
      TAG: 'Failed',
      _0: { code: 'tokenization_failed', message: expect.any(String) },
    });
  });

  it('refuses a tokenized CVC when no saved card is named to pay with', () => {
    const outcome = Flow.outcomeOfReply(
      reply({
        status: 'success',
        vaultType: 'hyperswitch',
        data: { tokens: { payment_method_token: 'cvc_tok' }, savedCard: {} },
      })
    );
    expect(outcome).toEqual({
      TAG: 'Failed',
      _0: { code: 'tokenization_failed', message: expect.any(String) },
    });
  });

  it('still asks for input on a saved card whose CVC is incomplete', () => {
    const result = errorResult('hyperswitch', 'validation_error', 'fix it');
    expect(Flow.outcomeOfReply(reply({ ...result, data: { savedCard: {} } }), 'token_saved')).toBe(
      'NeedsInput'
    );
  });

  it('asks for input when the fields are incomplete or invalid', () => {
    for (const code of ['validation_error', 'incomplete_field_set']) {
      expect(Flow.outcomeOfReply(reply(errorResult('hyperswitch', code, 'fix it')))).toBe(
        'NeedsInput'
      );
    }
  });

  it('passes the vault error code through', () => {
    const outcome = Flow.outcomeOfReply(
      reply(errorResult('hyperswitch', 'session_expired', 'The session expired.'))
    );
    expect(outcome).toEqual({
      TAG: 'Failed',
      _0: { code: 'session_expired', message: 'The session expired.' },
    });
  });

  it('reports a malformed success as tokenization_failed', () => {
    const outcome = Flow.outcomeOfReply(
      reply({ status: 'success', vaultType: 'hyperswitch', data: { tokens: {} } })
    );
    expect(outcome.TAG).toBe('Failed');
    expect(outcome._0.code).toBe('tokenization_failed');
  });

  it('reports a command the form could not run, or an unreadable reply, as sdk_not_ready', () => {
    expect(Flow.outcomeOfReply(reply(undefined, false, 'No form "form_1" is open.'))).toEqual({
      TAG: 'Failed',
      _0: { code: 'sdk_not_ready', message: 'No form "form_1" is open.' },
    });
    expect(Flow.outcomeOfReply('not json')._0.code).toBe('sdk_not_ready');
    expect(Flow.outcomeOfReply(reply(undefined, true))._0.code).toBe('tokenization_failed');
  });
});

describe('refusalOf', () => {
  it('lets a pending or vaulted form through', () => {
    expect(Flow.refusalOf('Pending')).toBeUndefined();
    expect(Flow.refusalOf({ TAG: 'VaultCard', _0: hyperswitchVault })).toBeUndefined();
  });

  it('refuses a skip profile and a missing or unreadable vault as unsupported_configuration', () => {
    for (const strategy of [
      'DirectCard',
      { TAG: 'Refused', _0: 'VaultUnavailable' },
      { TAG: 'Refused', _0: 'UnreadableVaultingAction' },
    ]) {
      expect(Flow.refusalOf(strategy).code).toBe('unsupported_configuration');
    }
  });
});

describe('results', () => {
  it('reports a confirm in the widgets result payload', () => {
    expect(Flow.succeeded('processing')).toEqual({ status: 'processing' });
    expect(Flow.failed(Flow.validationError)).toEqual({
      status: 'failed',
      code: 'validation_error',
      message: Flow.validationError.message,
    });
    expect(Flow.errorJson(Flow.sdkNotReady('No relay.'))).toEqual({
      code: 'sdk_not_ready',
      message: 'No relay.',
    });
  });

  it('keeps the status of a failed or cancelled confirm, as the other widgets do', () => {
    expect(
      Flow.paymentOutcomeOf({
        status: 'cancelled',
        code: '',
        message: '',
        type_: '',
      })
    ).toEqual({
      status: 'cancelled',
      code: 'payment_cancelled',
      message: expect.any(String),
    });
    expect(
      Flow.paymentOutcomeOf({
        status: 'failed',
        code: 'IR_19',
        message: 'Declined',
        type_: 'card_error',
      })
    ).toEqual({
      status: 'failed',
      type: 'card_error',
      code: 'IR_19',
      message: 'Declined',
    });
    expect(Flow.paymentOutcomeOf({})).toEqual({
      status: 'failed',
      code: 'payment_failed',
      message: expect.any(String),
    });
  });

  it('reports an unknown outcome as a failure the merchant must check, typed unknown_outcome', () => {
    expect(Flow.unknownOutcome).toEqual({
      status: 'failed',
      type: 'unknown_outcome',
      code: 'unknown_outcome',
      message: expect.any(String),
    });
  });

  it('gives a payment failure a code and a message even when the API sent neither', () => {
    expect(Flow.paymentErrorOf({ status: 'failed' })).toEqual({
      code: 'payment_failed',
      message: expect.any(String),
    });
    expect(Flow.paymentErrorOf({ code: 'IR_19', message: 'Declined' })).toEqual({
      code: 'IR_19',
      message: 'Declined',
    });
  });
});
