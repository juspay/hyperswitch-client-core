import { describe, it, expect, afterEach, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';

import { createMockAdapter } from '../../__fixtures__/mockAdapter';
import type { ProviderAdapter } from '../../core/ProviderAdapter';
import type { TokenizeResult } from '../../core/types';
import { registerAdapter } from '../../providers/registry';
import type { HostBridge, RawCommand } from '../bridge';
import { TOKENIZE_TIMEOUT_MS } from '../../core/formSession';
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

const FORM_ID = 'form-timeout';
const FORM_TAG = 7;
const success: TokenizeResult = {
  status: 'success',
  vaultType: 'vgs',
  data: { tokens: { card: 'tok_second' } },
};

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
  jest.useRealTimers();
});

/* A vault whose first request never settles, as a request on a connection that
   hangs; later requests answer at once. */
function start() {
  jest.useFakeTimers();
  const vault = { requests: 0 };
  const base = createMockAdapter({ vaultType: 'vgs' });
  const adapter: ProviderAdapter = {
    ...base,
    tokenize: () => {
      vault.requests += 1;
      return vault.requests === 1
        ? new Promise<TokenizeResult>(() => {})
        : Promise.resolve(success);
    },
  };
  cleanups.push(registerAdapter(adapter));

  const formEvents: Array<{ event: string; payload: any }> = [];
  let listener: ((command: RawCommand) => void) | null = null;
  const bridge: HostBridge = {
    emitField: () => {},
    emitForm: (_rootTag, event, payload) =>
      void formEvents.push({ event, payload }),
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
  render(
    <FieldSurface
      props={{
        type: SURFACE_TYPE_FIELD,
        protocolVersion: PROTOCOL_VERSION,
        formId: FORM_ID,
        elementType: 'cardNumber',
      }}
      rootTag={41}
      bridge={bridge}
    />
  );

  return {
    vault,
    send: async (command: Omit<RawCommand, 'rootTag' | 'formId'>) => {
      await act(async () => {
        listener?.({ rootTag: FORM_TAG, formId: FORM_ID, ...command });
      });
    },
    repliesTo: (commandId: string) =>
      formEvents.filter(
        (e) =>
          e.event === FormEvent.CommandResult &&
          e.payload.commandId === commandId
      ).length,
    replyTo: (commandId: string) =>
      formEvents.find(
        (e) =>
          e.event === FormEvent.CommandResult &&
          e.payload.commandId === commandId
      )?.payload as CommandResultPayload | undefined,
    ready: async () => {
      await act(async () => {
        jest.runOnlyPendingTimers();
      });
    },
    wait: async (ms: number) => {
      await act(async () => {
        jest.advanceTimersByTime(ms);
      });
    },
  };
}

describe('a tokenize the vault never answers', () => {
  it('is answered unknown_outcome in time, with the call that joined it', async () => {
    const form = start();
    await form.ready();
    await form.send({ commandId: 't1', name: 'tokenize' });
    await form.send({ commandId: 't2', name: 'tokenize' });

    await form.wait(TOKENIZE_TIMEOUT_MS - 1);
    expect(form.replyTo('t1')).toBeUndefined();

    await form.wait(1);
    for (const id of ['t1', 't2']) {
      expect(form.replyTo(id)).toMatchObject({
        ok: true,
        result: {
          status: 'error',
          error: { code: 'unknown_outcome', type: 'api_error' },
        },
      });
    }
    expect(form.vault.requests).toBe(1);
  });

  it('no longer holds the form: the next tokenize and update run', async () => {
    const form = start();
    await form.ready();
    await form.send({ commandId: 't1', name: 'tokenize' });
    await form.wait(TOKENIZE_TIMEOUT_MS);
    expect(form.replyTo('t1')?.result).toMatchObject({
      error: { code: 'unknown_outcome' },
    });

    await form.send({ commandId: 't2', name: 'tokenize' });
    expect(form.vault.requests).toBe(2);
    expect(form.replyTo('t2')?.result).toMatchObject({ status: 'success' });

    await form.send({
      commandId: 'u1',
      name: 'update',
      elementType: 'cardNumber',
      options: readFieldUpdate({ options: { placeholder: 'Card' } }),
    });
    expect(form.replyTo('u1')).toMatchObject({ ok: true });
  });

  it('does not answer a tokenize the vault answered a second time when the limit passes', async () => {
    const form = start();
    await form.ready();
    await form.send({ commandId: 't1', name: 'tokenize' });
    await form.wait(TOKENIZE_TIMEOUT_MS);
    await form.send({ commandId: 't2', name: 'tokenize' });
    expect(form.replyTo('t2')?.result).toMatchObject({ status: 'success' });

    await form.wait(TOKENIZE_TIMEOUT_MS);
    expect(form.repliesTo('t2')).toBe(1);
    expect(form.replyTo('t2')?.result).toMatchObject({ status: 'success' });
  });
});
