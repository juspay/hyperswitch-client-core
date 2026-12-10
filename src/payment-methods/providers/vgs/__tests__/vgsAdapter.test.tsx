import { createRef } from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, screen, act, waitFor } from '@testing-library/react-native';

jest.mock(
  '@vgs/collect-react-native',
  () => {
    const React = require('react');
    const { Text } = require('react-native');
    class VGSCollect {
      id: string;
      environment?: string;
      routeId?: string;
      constructor(id: string, environment?: string) {
        this.id = id;
        this.environment = environment;
      }
      setRouteId(routeId: string) {
        this.routeId = routeId;
      }
      setCname() {
        return Promise.resolve();
      }
      submit = jest.fn(async () => ({
        status: 200,
        response: { card_number: 'tok_vgs' },
      }));
    }
    const makeField =
      (label: string) =>
      (props: {
        fieldName: string;
        onStateChange?: (state: unknown) => void;
      }) => {
        React.useEffect(() => {
          props.onStateChange?.({
            isValid: true,
            isEmpty: false,
            isDirty: true,
            isFocused: true,
            validationErrors: [],
            cardBrand: 'visa',
          });
        }, [props]);
        return React.createElement(
          Text,
          { testID: `vgs-${props.fieldName}` },
          label
        );
      };
    const VGSTextInput = makeField('text-input');
    const VGSCardInput = makeField('card-input');
    const VGSCVCInput = makeField('cvc-input');
    return {
      __esModule: true,
      VGSCollect,
      VGSTextInput,
      VGSCardInput,
      VGSCVCInput,
    };
  },
  { virtual: true }
);

import { CardForm } from '../../../core/CardForm';
import {
  CardNumberField,
  CardExpiryField,
  CardCVCField,
  CardholderNameField,
} from '../../../fields';
import { vgsAdapter } from '../adapter';
import { FormEvent } from '../../../hosted/protocol';
import { toWire } from '../../../hosted/wire';
import type {
  CardFormHandle,
  FieldChange,
  TokenizeResult,
  VaultDetails,
} from '../../../core/types';

const vgsDetails: VaultDetails = {
  vaultType: 'vgs',
  vaultData: { vaultId: 'tntabc123', environment: 'sandbox' },
};

const errorOf = (result: TokenizeResult) =>
  result.status === 'success' ? undefined : result.error;

type FakeCollector = { submit: jest.Mock };
function fakeCollector(
  impl: () => Promise<{ status: number; response: unknown }>
): { collector: unknown; submit: jest.Mock } {
  const submit = jest.fn(impl);
  return { collector: { submit } as FakeCollector, submit };
}

afterEach(() => {
  jest.clearAllMocks();
});

describe('vgsAdapter', () => {
  it('renders a VGS field for each card field and tokenizes successfully', async () => {
    const ref = createRef<CardFormHandle>();
    render(
      <CardForm ref={ref} vaultDetails={vgsDetails}>
        <CardNumberField />
        <CardExpiryField />
        <CardCVCField />
        <CardholderNameField />
      </CardForm>
    );

    await waitFor(() =>
      expect(screen.getByTestId('vgs-card_number')).toBeTruthy()
    );
    expect(screen.getByTestId('vgs-expiration_date')).toBeTruthy();
    expect(screen.getByTestId('vgs-card_cvc')).toBeTruthy();
    expect(screen.getByTestId('vgs-card_holder')).toBeTruthy();

    expect(screen.getByTestId('vgs-card_number')).toHaveTextContent(
      'card-input'
    );
    expect(screen.getByTestId('vgs-card_cvc')).toHaveTextContent('cvc-input');
    expect(screen.getByTestId('vgs-expiration_date')).toHaveTextContent(
      'text-input'
    );
    expect(screen.getByTestId('vgs-card_holder')).toHaveTextContent(
      'text-input'
    );

    let result: TokenizeResult | undefined;
    await act(async () => {
      result = await ref.current!.tokenize();
    });
    expect(result?.status).toBe('success');
    expect(result?.vaultType).toBe('vgs');
  });

  it('maps VGS field state to the web change, and its focus flag to onFocus', async () => {
    const onChange = jest.fn();
    const onFocus = jest.fn();
    render(
      <CardForm vaultDetails={vgsDetails}>
        <CardNumberField onChange={onChange} onFocus={onFocus} />
      </CardForm>
    );
    await waitFor(() =>
      expect(screen.getByTestId('vgs-card_number')).toBeTruthy()
    );

    const change = onChange.mock.calls.at(-1)?.[0] as FieldChange;
    expect(change).toEqual({
      elementType: 'cardNumber',
      empty: false,
      complete: true,
      valid: true,
      brand: 'Visa',
      touched: true,
    });
    expect(onFocus).toHaveBeenCalledWith({ elementType: 'cardNumber' });
  });

  describe('validateVaultData', () => {
    it('accepts vaultData with a string vaultId', () => {
      expect(() =>
        vgsAdapter.validateVaultData({ vaultId: 'tnt', environment: 'live' })
      ).not.toThrow();
    });

    it('throws when vaultId is missing', () => {
      expect(() =>
        vgsAdapter.validateVaultData({ environment: 'live' })
      ).toThrow(/vaultId/i);
    });
  });

  describe('tokenize', () => {
    it('maps a 2xx VGS response to a success result with raw payload', async () => {
      const { collector, submit } = fakeCollector(async () => ({
        status: 200,
        response: { card_number: 'tok_1' },
      }));
      const result = await vgsAdapter.tokenize(collector);
      expect(submit).toHaveBeenCalledWith('/post', 'POST', undefined);
      expect(result.status).toBe('success');
      expect(result.status === 'success' && result.data?.raw).toEqual({
        card_number: 'tok_1',
      });
      expect(result.status === 'success' && result.data?.tokens).toEqual({
        card_number: 'tok_1',
      });
    });

    it('maps a non-2xx VGS response to tokenization_failed', async () => {
      const { collector } = fakeCollector(async () => ({
        status: 422,
        response: { error: 'bad' },
      }));
      const result = await vgsAdapter.tokenize(collector);
      expect(result.status).toBe('error');
      expect(errorOf(result)?.code).toBe('tokenization_failed');
      expect(errorOf(result)?.type).toBe('api_error');
      expect(errorOf(result)?.message).toMatch(/422/);
    });

    it('maps a rejected VGS submit to tokenization_failed', async () => {
      const { collector } = fakeCollector(async () => {
        throw new Error('validation failed');
      });
      const result = await vgsAdapter.tokenize(collector);
      expect(result.status).toBe('error');
      expect(errorOf(result)?.message).toMatch(/validation failed/);
    });

    it('forwards path, method and extraData from providerData', async () => {
      const { collector, submit } = fakeCollector(async () => ({
        status: 200,
        response: {},
      }));
      await vgsAdapter.tokenize(collector, {
        path: '/cards',
        method: 'PUT',
        extraData: { merchant: 'acme' },
      });
      expect(submit).toHaveBeenCalledWith('/cards', 'PUT', {
        merchant: 'acme',
      });
    });

    it('keeps only token fields from the response', async () => {
      const { collector } = fakeCollector(async () => ({
        status: 200,
        response: {
          json: { card_number: 'tok_num', card_cvc: 'tok_cvc', note: 'x' },
          headers: { Authorization: 'Bearer upstream' },
          origin: '203.0.113.7',
          expiration_date: 'tok_exp',
          card_holder: 42,
          account: { email: 'someone@example.com' },
        },
      }));
      const result = await vgsAdapter.tokenize(collector);
      expect(result.status === 'success' && result.data?.tokens).toEqual({
        card_number: 'tok_num',
        card_cvc: 'tok_cvc',
        expiration_date: 'tok_exp',
      });
    });

    it('reads the payment method token of a Hyperswitch session response', async () => {
      const { collector } = fakeCollector(async () => ({
        status: 200,
        response: {
          id: '12345_pms_01',
          customer_id: 'cus_1',
          associated_payment_methods: [
            { payment_method_token: { type: 'single_use', data: 'token_abc' } },
          ],
          payment_method_data: { card: { last4_digits: '4242' } },
        },
      }));
      const result = await vgsAdapter.tokenize(collector);
      expect(result.status === 'success' && result.data?.tokens).toEqual({
        payment_method_token: 'token_abc',
      });
    });

    it('has no tokens when the response carries none', async () => {
      const { collector } = fakeCollector(async () => ({
        status: 200,
        response: { headers: { Host: 'echo' }, origin: '203.0.113.7' },
      }));
      const result = await vgsAdapter.tokenize(collector);
      expect(result.status).toBe('success');
      expect(result.status === 'success' && result.data?.tokens).toBeUndefined();
    });
  });

  describe('tokenize result sent to the native host', () => {
    it('drops unrelated provider fields and keeps the tokens', async () => {
      const { collector } = fakeCollector(async () => ({
        status: 200,
        response: {
          card_number: 'tok_num',
          card_cvc: 'tok_cvc',
          payment_method_token: 'token_abc',
          upstream_secret: 'sk_live_should_not_leave',
          headers: { Authorization: 'Bearer upstream' },
        },
      }));
      const result = await vgsAdapter.tokenize(collector);

      const sent = toWire(FormEvent.CommandResult, {
        commandId: 'cmd_1',
        name: 'tokenize',
        ok: true,
        result,
      }) as { result: { status: string; data: { tokens: unknown } } };

      expect(sent.result.status).toBe('success');
      expect(sent.result.data).toEqual({
        tokens: {
          card_number: 'tok_num',
          card_cvc: 'tok_cvc',
          payment_method_token: 'token_abc',
        },
      });
      const text = JSON.stringify(sent);
      expect(text).not.toContain('sk_live_should_not_leave');
      expect(text).not.toContain('Bearer upstream');
    });
  });
});
