import { describe, it, expect, jest } from '@jest/globals';
import { createRef } from 'react';
import type { Ref } from 'react';
import { render } from '@testing-library/react-native';

import type { FieldHandle } from '../../../core/types';
import { hyperswitchVaultAdapter } from '../adapter';

/* A stand-in for the vault's fields, with the handle they give through their ref
   (CardNumberField.res: useImperativeHandle with focus, blur and clear). Mocked as in
   hyperswitchAdapter.test.tsx (__fixtures__/vaultMockOptions.ts says why). */
const mockCalls: string[] = [];
jest.mock(
  '@juspay-tech/react-native-hyperswitch-vault',
  () => {
    const { useImperativeHandle } =
      jest.requireActual<typeof import('react')>('react');
    const vaultField =
      (name: string) =>
      ({ ref }: { ref?: Ref<FieldHandle> }) => {
        useImperativeHandle(ref, () => ({
          focus: () => mockCalls.push(`${name}.focus`),
          blur: () => mockCalls.push(`${name}.blur`),
          clear: () => mockCalls.push(`${name}.clear`),
        }));
        return null;
      };
    return {
      CardForm: ({ children }: { children?: unknown }) => children,
      CardNumberField: vaultField('number'),
      CardExpiryField: vaultField('expiry'),
      CardCVCField: vaultField('cvc'),
      CardholderNameField: vaultField('name'),
    };
  },
  require('../../../__fixtures__/vaultMockOptions').vaultMockOptions()
);

describe("the Hyperswitch vault's fields", () => {
  it('give the card field their own focus, blur and clear', () => {
    const Field = hyperswitchVaultAdapter.Field;
    const number = createRef<FieldHandle>();
    const cvc = createRef<FieldHandle>();
    render(
      <>
        <Field collector={{}} elementType="cardNumber" fieldRef={number} />
        <Field collector={{}} elementType="cardCvc" fieldRef={cvc} />
      </>
    );

    number.current?.focus();
    number.current?.blur();
    cvc.current?.clear();
    expect(mockCalls).toEqual(['number.focus', 'number.blur', 'cvc.clear']);
  });
});
