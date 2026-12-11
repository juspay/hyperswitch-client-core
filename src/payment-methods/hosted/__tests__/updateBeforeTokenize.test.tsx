import { describe, it, expect, afterEach } from '@jest/globals';
import { useEffect, useSyncExternalStore } from 'react';
import { render, waitFor, act } from '@testing-library/react-native';

import { createMockAdapter } from '../../__fixtures__/mockAdapter';
import type { ProviderAdapter } from '../../core/ProviderAdapter';
import { errorResult } from '../../core/results';
import { registerAdapter } from '../../providers/registry';
import type { HostBridge } from '../bridge';
import { FieldSurface } from '../FieldSurface';
import { FormSurface } from '../FormSurface';
import {
  FormEvent,
  PROTOCOL_VERSION,
  SURFACE_TYPE_FIELD,
  SURFACE_TYPE_FORM,
} from '../protocol';
import type { TokenizeResultPayload } from '../protocol';

/* The Hyperswitch vault, as far as this race goes: the CVC field hands its saved
   card to the form's store in an effect, a new card clears the CVC typed for the
   old one (CardStateReducer), and tokenize reads what the form last rendered
   (latestRef), not the store. A `gate` holds the request open after it has read
   the card, as the vault's network call does. */
function vaultModel(gate?: Promise<void>) {
  let state = { token: '', cvc: '' };
  const listeners = new Set<() => void>();
  const store = {
    get: () => state,
    set: (next: typeof state) => {
      state = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  let rendered = state;
  const base = createMockAdapter({ vaultType: 'vgs' });

  const adapter: ProviderAdapter = {
    ...base,
    DetachedHost: () => {
      rendered = useSyncExternalStore(store.subscribe, store.get);
      return null;
    },
    Field: (props) => {
      const token = props.savedCard?.paymentMethodToken ?? '';
      useEffect(() => {
        if (store.get().token !== token) store.set({ token, cvc: '' });
      }, [token]);
      return <base.Field {...props} />;
    },
    tokenize: async () => {
      model.requests += 1;
      const sent = rendered;
      if (sent.cvc === '')
        return errorResult('vgs', 'validation_error', 'Enter the CVC.');
      await gate;
      return {
        status: 'success',
        vaultType: 'vgs',
        data: { tokens: { card: sent.token } },
      };
    },
  };
  const model = { adapter, store, requests: 0 };
  return model;
}

const FORM_TAG = 5;
const savedCard = (token: string) => ({
  paymentMethodToken: token,
  paymentMethodData: { card: { cardNetwork: 'Visa', last4Digits: '4242' } },
});

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function start(gate?: Promise<void>) {
  const model = vaultModel(gate);
  cleanups.push(registerAdapter(model.adapter));

  const formEvents: Array<{ event: string; payload: any }> = [];
  const bridge: HostBridge = {
    emitField: () => {},
    emitForm: (_rootTag, event, payload) =>
      void formEvents.push({ event, payload }),
  };

  const formSurface = (attempt?: number) => (
    <FormSurface
      props={{
        type: SURFACE_TYPE_FORM,
        protocolVersion: PROTOCOL_VERSION,
        hyper: { publishableKey: 'pk_snd_1' },
        vaultDetails: { vaultType: 'vgs', vaultData: {} },
        ...(attempt === undefined ? {} : { tokenize: { attempt } }),
      }}
      rootTag={FORM_TAG}
      bridge={bridge}
    />
  );
  const cvcSurface = (token: string) => (
    <FieldSurface
      props={{
        type: SURFACE_TYPE_FIELD,
        protocolVersion: PROTOCOL_VERSION,
        formTag: FORM_TAG,
        elementType: 'cardCvc',
        options: { savedCard: savedCard(token) },
      }}
      rootTag={31}
      bridge={bridge}
    />
  );
  const formView = render(formSurface());
  const cvc = render(cvcSurface('card_A'));

  return {
    ...model,
    get requests() {
      return model.requests;
    },
    cvc,
    /* The host sends a root its props again. Not wrapped in act, so a test can
       do two of them back to back. */
    tokenize: (attempt: number) => formView.rerender(formSurface(attempt)),
    pickCard: (token: string) => cvc.rerender(cvcSurface(token)),
    answerTo: (attempt: number) =>
      formEvents.find(
        (e) =>
          e.event === FormEvent.TokenizeResult && e.payload.attempt === attempt
      )?.payload as TokenizeResultPayload | undefined,
  };
}

describe('a saved card changed while the vault tokenizes', () => {
  /* The rule: once a tokenize is out for card A, that request stays bound to
     card A until it finishes. The change to card B waits for it. */
  const pickCardBDuringCardA = async () => {
    let release!: () => void;
    const form = start(new Promise<void>((resolve) => (release = resolve)));
    await waitFor(() => expect(form.store.get().token).toBe('card_A'));
    await act(async () => form.store.set({ token: 'card_A', cvc: '123' }));

    await act(async () => form.tokenize(1));
    await waitFor(() => expect(form.requests).toBe(1));
    /* While card A's request is out, the shopper picks card B. */
    await act(async () => form.pickCard('card_B'));
    return { form, release };
  };
  const cardA = {
    status: 'success',
    data: {
      tokens: { card: 'card_A' },
      savedCard: { paymentMethodToken: 'card_A' },
    },
  };

  it("keeps the field on card A until card A's request finishes, then shows card B", async () => {
    const { form, release } = await pickCardBDuringCardA();
    /* The vault's field is not changed under the request. */
    expect(form.store.get()).toEqual({ token: 'card_A', cvc: '123' });
    expect(form.answerTo(1)).toBeUndefined();

    await act(async () => release());
    await waitFor(() => expect(form.answerTo(1)).toBeDefined());
    expect(form.answerTo(1)!.result).toMatchObject(cardA);
    expect(JSON.stringify(form.answerTo(1))).not.toContain('card_B');

    await waitFor(() =>
      expect(form.store.get()).toEqual({ token: 'card_B', cvc: '' })
    );
  });

  it('gives a second attempt, joining the first, the card the first was made for', async () => {
    const { form, release } = await pickCardBDuringCardA();
    await act(async () => form.tokenize(2));
    /* A tokenize starts one turn after it is asked (tokenizeForm). */
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    await act(async () => release());
    await waitFor(() => expect(form.answerTo(2)).toBeDefined());
    expect(form.requests).toBe(1);
    for (const attempt of [1, 2]) {
      expect(form.answerTo(attempt)!.result).toMatchObject(cardA);
    }
  });

  it('tokenizes card B on the next attempt, once its own CVC is typed', async () => {
    const { form, release } = await pickCardBDuringCardA();
    await act(async () => release());
    await waitFor(() => expect(form.store.get().token).toBe('card_B'));

    await act(async () => form.store.set({ token: 'card_B', cvc: '456' }));
    await act(async () => form.tokenize(2));
    await waitFor(() => expect(form.answerTo(2)).toBeDefined());
    expect(form.requests).toBe(2);
    expect(form.answerTo(2)!.result).toMatchObject({
      status: 'success',
      data: { tokens: { card: 'card_B' } },
    });
  });
});

describe('a saved card changed right before a tokenize', () => {
  it('is on screen before the vault tokenizes, so card A is never sent for card B', async () => {
    const form = start();
    await waitFor(() => expect(form.store.get().token).toBe('card_A'));
    /* The shopper types card A's CVC. */
    await act(async () => form.store.set({ token: 'card_A', cvc: '123' }));

    /* The app picks card B and tokenizes at once: two roots, back to back. */
    await act(async () => {
      form.pickCard('card_B');
      form.tokenize(1);
    });

    await waitFor(() => expect(form.answerTo(1)).toBeDefined());
    /* Card B with no CVC typed for it yet: refused, never card A's token. */
    expect(form.answerTo(1)!.result).toMatchObject({
      status: 'validation_error',
    });
    expect(JSON.stringify(form.answerTo(1))).not.toContain('card_A');
  });

  it('tokenizes card B once its own CVC is typed', async () => {
    const form = start();
    await waitFor(() => expect(form.store.get().token).toBe('card_A'));

    await act(async () => form.pickCard('card_B'));
    expect(form.store.get()).toEqual({ token: 'card_B', cvc: '' });

    await act(async () => form.store.set({ token: 'card_B', cvc: '456' }));
    await act(async () => form.tokenize(1));
    await waitFor(() => expect(form.answerTo(1)).toBeDefined());
    expect(form.answerTo(1)!.result).toMatchObject({
      status: 'success',
      data: { tokens: { card: 'card_B' } },
    });
  });

  it('answers the tokenize when the field goes away behind it', async () => {
    const form = start();
    await waitFor(() => expect(form.store.get().token).toBe('card_A'));

    await act(async () => {
      form.pickCard('card_B');
      form.tokenize(1);
      form.cvc.unmount();
    });
    await waitFor(() => expect(form.answerTo(1)).toBeDefined());
  });
});
