import { describe, it, expect, afterEach } from '@jest/globals';
import { useEffect, useSyncExternalStore } from 'react';
import { render, waitFor, act } from '@testing-library/react-native';

import { createMockAdapter } from '../../__fixtures__/mockAdapter';
import type { ProviderAdapter } from '../../core/ProviderAdapter';
import { errorResult } from '../../core/results';
import { registerAdapter } from '../../providers/registry';
import type { HostBridge, RawCommand } from '../bridge';
import { startCommands } from '../commands';
import { readFieldUpdate } from '../descriptor';
import { FieldSurface } from '../FieldSurface';
import { FormSurface } from '../FormSurface';
import {
  FormEvent,
  PROTOCOL_VERSION,
  SURFACE_TYPE_FIELD,
  SURFACE_TYPE_FORM,
} from '../protocol';
import type { CommandResultPayload } from '../protocol';

/* The Hyperswitch vault, as far as this race goes: the CVC field hands its saved
   card to the form's store in an effect, a new card clears the CVC typed for the
   old one (CardStateReducer), and tokenize reads what the form last rendered
   (latestRef), not the store. */
function vaultModel() {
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
    tokenize: async () =>
      rendered.cvc === ''
        ? errorResult('vgs', 'validation_error', 'Enter the CVC.')
        : {
            status: 'success',
            vaultType: 'vgs',
            data: { tokens: { card: rendered.token } },
          },
  };
  return { adapter, store };
}

const FORM_ID = 'form-1';
const FORM_TAG = 5;
const savedCard = (token: string) => ({
  paymentMethodToken: token,
  paymentMethodData: { card: { cardNetwork: 'Visa', last4Digits: '4242' } },
});

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function start() {
  const model = vaultModel();
  cleanups.push(registerAdapter(model.adapter));

  const formEvents: Array<{ event: string; payload: any }> = [];
  let listener: ((command: RawCommand) => void) | null = null;
  const bridge: HostBridge = {
    emitField: () => {},
    emitForm: (_rootTag, event, payload) => void formEvents.push({ event, payload }),
    onCommand: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
  };
  cleanups.push(startCommands(bridge));

  render(
    <FormSurface
      props={{
        type: SURFACE_TYPE_FORM,
        protocolVersion: PROTOCOL_VERSION,
        formId: FORM_ID,
        hyper: { publishableKey: 'pk_snd_1' },
        vaultDetails: { vaultType: 'vgs', vaultData: {} },
      }}
      rootTag={FORM_TAG}
      bridge={bridge}
    />
  );
  const cvc = render(
    <FieldSurface
      props={{
        type: SURFACE_TYPE_FIELD,
        protocolVersion: PROTOCOL_VERSION,
        formId: FORM_ID,
        elementType: 'cardCvc',
        options: { savedCard: savedCard('card_A') },
      }}
      rootTag={31}
      bridge={bridge}
    />
  );

  return {
    ...model,
    cvc,
    send: (command: Omit<RawCommand, 'rootTag' | 'formId'>) =>
      listener?.({ rootTag: FORM_TAG, formId: FORM_ID, ...command }),
    replyTo: (commandId: string) =>
      formEvents.find(
        (e) => e.event === FormEvent.CommandResult && e.payload.commandId === commandId
      )?.payload as CommandResultPayload | undefined,
  };
}

describe('a field update sent before a tokenize', () => {
  it('is on screen before the vault tokenizes, so card A is never sent for card B', async () => {
    const form = start();
    await waitFor(() => expect(form.store.get().token).toBe('card_A'));
    /* The shopper types card A's CVC. */
    await act(async () => form.store.set({ token: 'card_A', cvc: '123' }));

    /* The app picks card B and tokenizes at once: two commands, back to back. */
    await act(async () => {
      form.send({
        commandId: 'u1',
        name: 'update',
        elementType: 'cardCvc',
        options: readFieldUpdate({ options: { savedCard: savedCard('card_B') } }),
      });
      form.send({ commandId: 't1', name: 'tokenize' });
    });

    await waitFor(() => expect(form.replyTo('t1')).toBeDefined());
    expect(form.replyTo('u1')).toMatchObject({ ok: true });
    /* Card B with no CVC typed for it yet: refused, never card A's token. */
    expect(form.replyTo('t1')!.result).toMatchObject({ status: 'validation_error' });
    expect(JSON.stringify(form.replyTo('t1'))).not.toContain('card_A');
  });

  it('tokenizes card B once its own CVC is typed', async () => {
    const form = start();
    await waitFor(() => expect(form.store.get().token).toBe('card_A'));

    await act(async () => {
      form.send({
        commandId: 'u1',
        name: 'update',
        elementType: 'cardCvc',
        options: readFieldUpdate({ options: { savedCard: savedCard('card_B') } }),
      });
    });
    await waitFor(() => expect(form.replyTo('u1')).toMatchObject({ ok: true }));
    expect(form.store.get()).toEqual({ token: 'card_B', cvc: '' });

    await act(async () => form.store.set({ token: 'card_B', cvc: '456' }));
    await act(async () => {
      form.send({ commandId: 't1', name: 'tokenize' });
    });
    await waitFor(() => expect(form.replyTo('t1')).toBeDefined());
    expect(form.replyTo('t1')!.result).toMatchObject({
      status: 'success',
      data: { tokens: { card: 'card_B' } },
    });
  });

  it('answers an update for a field that goes away, and the tokenize behind it', async () => {
    const form = start();
    await waitFor(() => expect(form.store.get().token).toBe('card_A'));

    await act(async () => {
      form.send({
        commandId: 'u1',
        name: 'update',
        elementType: 'cardCvc',
        options: readFieldUpdate({ placeholder: 'CVV' }),
      });
      form.send({ commandId: 't1', name: 'tokenize' });
      form.cvc.unmount();
    });
    await waitFor(() => expect(form.replyTo('t1')).toBeDefined());
    expect(form.replyTo('u1')).toMatchObject({ ok: true });
  });
});
