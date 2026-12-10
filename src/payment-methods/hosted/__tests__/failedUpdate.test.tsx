import { describe, it, expect, afterEach } from '@jest/globals';
import { render, waitFor, act } from '@testing-library/react-native';

import { createMockAdapter } from '../../__fixtures__/mockAdapter';
import { registerAdapter } from '../../providers/registry';
import type { HostBridge, RawCommand } from '../bridge';
import { startCommands } from '../commands';
import { FormSurface } from '../FormSurface';
import { attachField, getForm } from '../forms';
import { FormEvent, PROTOCOL_VERSION, SURFACE_TYPE_FORM } from '../protocol';
import type { CommandResultPayload } from '../protocol';

/* The field screens' own updater never fails (FieldSurface resolves it once the
   update is on screen, or when the field goes). An updater that does must still
   leave the form able to tokenize: its failure is the update's answer, no more. */

const FORM_ID = 'form-failed-update';
const FORM_TAG = 5;

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

async function openForm() {
  cleanups.push(registerAdapter(createMockAdapter({ vaultType: 'vgs' })));
  const sent: Array<{ event: string; payload: any }> = [];
  let listener: ((command: RawCommand) => void) | null = null;
  const bridge: HostBridge = {
    emitField: () => {},
    emitForm: (_rootTag, event, payload) => {
      sent.push({ event, payload });
    },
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
  await waitFor(() => expect(getForm(FORM_ID)?.instance).toBeDefined());

  const send = (commandId: string, name: 'update' | 'tokenize') =>
    act(async () => {
      listener?.({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId,
        name,
        ...(name === 'update'
          ? { elementType: 'cardCvc', options: { placeholder: 'CVC' } }
          : {}),
      });
    });
  const replyTo = (commandId: string) =>
    sent.find(
      (e) =>
        e.event === FormEvent.CommandResult && e.payload.commandId === commandId
    )?.payload as CommandResultPayload | undefined;
  return { send, replyTo };
}

describe('an update whose updater fails', () => {
  it('is answered as failed, and the next tokenize still runs', async () => {
    const form = await openForm();
    cleanups.push(
      attachField(
        FORM_ID,
        'cardCvc',
        () => null,
        () => Promise.reject(new Error('updater failed'))
      )
    );

    await form.send('u1', 'update');
    await waitFor(() => expect(form.replyTo('u1')).toBeDefined());
    expect(form.replyTo('u1')).toMatchObject({
      ok: false,
      message: 'updater failed',
    });

    await form.send('t1', 'tokenize');
    await waitFor(() => expect(form.replyTo('t1')).toBeDefined());
    expect(form.replyTo('t1')).toMatchObject({
      ok: true,
      result: { status: 'success' },
    });
  });

  it('does not fail a tokenize that was waiting for it', async () => {
    const form = await openForm();
    let fail!: (error: Error) => void;
    cleanups.push(
      attachField(
        FORM_ID,
        'cardCvc',
        () => null,
        () => new Promise<void>((_resolve, reject) => (fail = reject))
      )
    );

    await form.send('u1', 'update');
    await form.send('t1', 'tokenize');
    /* The tokenize waits for the update to be on screen. */
    expect(form.replyTo('t1')).toBeUndefined();

    await act(async () => fail(new Error('updater failed')));
    await waitFor(() => expect(form.replyTo('t1')).toBeDefined());
    expect(form.replyTo('u1')).toMatchObject({ ok: false });
    expect(form.replyTo('t1')).toMatchObject({
      ok: true,
      result: { status: 'success' },
    });
  });
});
