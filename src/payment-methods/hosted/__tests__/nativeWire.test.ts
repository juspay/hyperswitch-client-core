import { describe, it, expect } from '@jest/globals';
import { processColor } from 'react-native';

import { resolveFieldStyles } from '../../core/appearance';
import { toVaultAppearance } from '../../providers/hyperswitch/appearance';
import type { Appearance } from '../../core/types';
import { readFieldDescriptor, readFormDescriptor } from '../descriptor';
import { PROTOCOL_VERSION } from '../protocol';

/* What the Android SDK sends for the documented samples, as its WireTest pins them
   (io.hyperswitch.paymentmethods, Appearance.toWire / CardFieldOptions.toWire /
   VaultDetails.toWire). If either side renames a key, one of the two tests fails. */
const DOCS_APPEARANCE: Appearance = {
  colors: {
    light: {
      primary: 'rgba(0, 109, 249, 1.000)',
      componentText: 'rgba(17, 17, 17, 1.000)',
    },
  },
  shapes: { borderRadius: 8, inputHeight: 44 },
  labels: 'floating',
  fields: {
    cardCvc: { container: { borderColor: 'rgba(204, 204, 204, 1.000)' } },
  },
};

describe('what the native SDKs send', () => {
  it('reads as a form descriptor with vault details, appearance and timeout', () => {
    const read = readFormDescriptor({
      type: 'paymentMethodsForm',
      protocolVersion: PROTOCOL_VERSION,
      hyper: { publishableKey: 'pk_snd_1' },
      vaultDetails: {
        vaultType: 'hyperswitch',
        vaultData: { sdkAuthorization: 'a1' },
      },
      appearance: DOCS_APPEARANCE,
      locale: 'fr',
      readyTimeoutMs: 5000,
    });
    expect(read.ok).toBe(true);
  });

  it('gives the vault the documented variables and labels', () => {
    expect(toVaultAppearance([DOCS_APPEARANCE])).toEqual({
      variables: {
        colorPrimary: 'rgba(0, 109, 249, 1.000)',
        colorText: 'rgba(17, 17, 17, 1.000)',
        borderRadius: 8,
        inputFieldHeight: 44,
      },
      labels: 'floating',
    });
    /* One set of colors serves the dark scheme too. */
    expect(
      toVaultAppearance([DOCS_APPEARANCE], 'dark')?.variables?.colorPrimary
    ).toBe('rgba(0, 109, 249, 1.000)');
  });

  it('puts the per-field style under the field own styles', () => {
    expect(
      resolveFieldStyles([DOCS_APPEARANCE], 'cardCvc', {
        container: { borderWidth: 1 },
      })
    ).toEqual({
      container: { borderColor: 'rgba(204, 204, 204, 1.000)', borderWidth: 1 },
    });
    expect(
      resolveFieldStyles([DOCS_APPEARANCE], 'cardNumber', undefined)
    ).toEqual({});
  });

  it('uses colors React Native can read', () => {
    for (const color of [
      'rgba(0, 109, 249, 1.000)',
      'rgba(255, 0, 0, 0.502)',
      'rgba(0, 0, 0, 0.000)',
    ]) {
      expect(typeof processColor(color)).toBe('number');
    }
    /* React Native's own reading: alpha 0.502 of 255 is 0x80, red full. */
    expect(processColor('rgba(255, 0, 0, 0.502)')).toBe(0x80ff0000);
  });

  it('reads field options with savedCard and cardBrandIcon in options', () => {
    const read = readFieldDescriptor({
      type: 'paymentMethodsField',
      protocolVersion: PROTOCOL_VERSION,
      formTag: 5,
      elementType: 'cardCvc',
      placeholder: 'CVC',
      cvcIcon: 'default',
      options: {
        cardBrandIcon: 'hideGeneric',
        savedCard: {
          paymentMethodToken: 'token_1',
          paymentMethodData: { card: { cardNetwork: 'Visa' } },
        },
      },
      styles: { input: { fontSize: 16 } },
    });
    expect(read.ok).toBe(true);
  });

  it('reads what a host asks of a form and of a field, beside their props', () => {
    expect(
      readFormDescriptor({
        type: 'paymentMethodsForm',
        protocolVersion: PROTOCOL_VERSION,
        hyper: { publishableKey: 'pk_snd_1' },
        sdkAuthorization: 'a1',
        tokenize: { attempt: 1, providerData: { routeId: 'r1' } },
      }).ok
    ).toBe(true);
    expect(
      readFieldDescriptor({
        type: 'paymentMethodsField',
        protocolVersion: PROTOCOL_VERSION,
        formTag: 5,
        elementType: 'cardCvc',
        focus: { attempt: 1 },
        clear: { attempt: 2 },
      }).ok
    ).toBe(true);
  });
});
