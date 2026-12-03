import { describe, it, expect } from '@jest/globals';

import { payReplyOf } from '../payReply';

/* Provider results with fields the types do not list: exactly what the filter is for. */
const reply = (result: unknown) => payReplyOf(result as any);

describe('payReplyOf', () => {
  it('keeps a Hyperswitch token and nothing else', () => {
    expect(
      reply({
        status: 'success',
        vaultType: 'hyperswitch',
        data: { tokens: { payment_method_token: 'pmt_1', other: 'x' }, card: { last4: '4242' } },
      })
    ).toEqual({
      status: 'success',
      vaultType: 'hyperswitch',
      data: { tokens: { payment_method_token: 'pmt_1' } },
    });
  });

  it("keeps VGS aliases nested under json, as the normalizer reads them", () => {
    expect(
      reply({
        status: 'success',
        vaultType: 'vgs',
        data: { tokens: { json: { card_number: 'a', card_cvc: 'b', expiration_date: 'c', card_holder: 'd', extra: 'e' }, headers: {} } },
      })
    ).toEqual({
      status: 'success',
      vaultType: 'vgs',
      data: { tokens: { json: { card_number: 'a', card_cvc: 'b', expiration_date: 'c', card_holder: 'd' } } },
    });
  });

  it("keeps a saved card's token and a refusal's code and message", () => {
    expect(
      reply({
        status: 'success',
        vaultType: 'hyperswitch',
        data: { tokens: { payment_method_token: 'cvc_1' }, savedCard: { paymentMethodToken: 'pm_1', paymentMethodData: {} } },
      })
    ).toMatchObject({ data: { savedCard: { paymentMethodToken: 'pm_1' } } });
    expect(
      reply({
        status: 'error',
        vaultType: 'vgs',
        error: { code: 'tokenization_failed', message: 'No', type: 'api_error', detail: 'x' },
      })
    ).toEqual({
      status: 'error',
      vaultType: 'vgs',
      error: { code: 'tokenization_failed', message: 'No', type: 'api_error' },
    });
  });

  it('passes anything that is not an object through untouched', () => {
    expect(reply(undefined)).toBeUndefined();
    expect(reply('text')).toBe('text');
  });
});
