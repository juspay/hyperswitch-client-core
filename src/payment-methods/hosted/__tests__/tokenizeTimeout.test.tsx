import { describe, it, expect, afterEach, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';

import { createMockAdapter } from '../../__fixtures__/mockAdapter';
import type { ProviderAdapter } from '../../core/ProviderAdapter';
import { errorResult } from '../../core/results';
import type { TokenizeResult, VaultType } from '../../core/types';
import { registerAdapter } from '../../providers/registry';
import type { HostBridge } from '../bridge';
import { TOKENIZE_TIMEOUT_MS } from '../../core/formSession';
import { FieldSurface } from '../FieldSurface';
import { FormSurface } from '../FormSurface';
import {
  FormEvent,
  PROTOCOL_VERSION,
  SURFACE_TYPE_FIELD,
  SURFACE_TYPE_FORM,
} from '../protocol';
import type { TokenizeResultPayload } from '../protocol';

const FORM_TAG = 7;
const success: TokenizeResult = {
  status: 'success',
  vaultType: 'hyperswitch',
  data: { tokens: { card: 'tok_second' } },
};

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
  jest.useRealTimers();
});

/* The Hyperswitch vault ends a request at its own time limit, under ours. */
const VAULT_LIMIT_MS = TOKENIZE_TIMEOUT_MS - 15_000;
const vaultTimedOut = errorResult(
  'hyperswitch',
  'unknown_outcome',
  'The vault did not respond in time; the outcome is unknown.'
);

/* Like the Hyperswitch vault, a tokenize made while the vault's request runs
   gets that same request. The first request hangs, as one on a connection
   that stalls: with vaultLimitMs the vault ends it then, as the Hyperswitch
   vault does at its own limit; without it, it never ends. Later requests
   answer at once. The vault is the Hyperswitch one unless vaultType says
   otherwise. */
function start({
  vaultLimitMs,
  vaultType = 'hyperswitch',
}: { vaultLimitMs?: number; vaultType?: VaultType } = {}) {
  jest.useFakeTimers();
  const vault = { requests: 0 };
  let inFlight: Promise<TokenizeResult> | undefined;
  const request = () =>
    vault.requests > 1
      ? Promise.resolve(success)
      : new Promise<TokenizeResult>((resolve) => {
          if (vaultLimitMs !== undefined) {
            setTimeout(() => resolve(vaultTimedOut), vaultLimitMs);
          }
        });
  const base = createMockAdapter({ vaultType });
  const adapter: ProviderAdapter = {
    ...base,
    tokenize: () => {
      if (!inFlight) {
        vault.requests += 1;
        inFlight = request().finally(() => {
          inFlight = undefined;
        });
      }
      return inFlight;
    },
  };
  cleanups.push(registerAdapter(adapter));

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
        vaultDetails: { vaultType, vaultData: {} },
        ...(attempt === undefined ? {} : { tokenize: { attempt } }),
      }}
      rootTag={FORM_TAG}
      bridge={bridge}
    />
  );
  const fieldSurface = (placeholder?: string) => (
    <FieldSurface
      props={{
        type: SURFACE_TYPE_FIELD,
        protocolVersion: PROTOCOL_VERSION,
        formTag: FORM_TAG,
        elementType: 'cardNumber',
        placeholder,
      }}
      rootTag={41}
      bridge={bridge}
    />
  );
  const formView = render(formSurface());
  const fieldView = render(fieldSurface());

  const answers = (attempt: number) =>
    formEvents.filter(
      (e) =>
        e.event === FormEvent.TokenizeResult && e.payload.attempt === attempt
    );

  return {
    vault,
    /* The host names a new attempt in the form's props. */
    tokenize: async (attempt: number) => {
      await act(async () => formView.rerender(formSurface(attempt)));
      await act(async () => {
        jest.advanceTimersByTime(0);
      });
    },
    /* The host sends the field's props again. */
    setPlaceholder: async (placeholder: string) => {
      await act(async () => fieldView.rerender(fieldSurface(placeholder)));
    },
    placeholder: () =>
      JSON.parse(
        fieldView.getByTestId('mock-field-cardNumber').props.accessibilityValue
          .text
      ).placeholder as string | undefined,
    answersTo: (attempt: number) => answers(attempt).length,
    answerTo: (attempt: number) =>
      answers(attempt)[0]?.payload as TokenizeResultPayload | undefined,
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

describe('a Hyperswitch vault tokenize the vault never answers', () => {
  it('is answered unknown_outcome in time, with the attempt that joined it', async () => {
    const form = start();
    await form.ready();
    await form.tokenize(1);
    await form.tokenize(2);

    await form.wait(TOKENIZE_TIMEOUT_MS - 1);
    expect(form.answerTo(1)).toBeUndefined();

    await form.wait(1);
    for (const attempt of [1, 2]) {
      expect(form.answerTo(attempt)).toMatchObject({
        result: {
          status: 'error',
          error: { code: 'unknown_outcome', type: 'api_error' },
        },
      });
    }
    expect(form.vault.requests).toBe(1);
  });

  it('answers a later attempt in time too, while the vault still gives it its stuck request', async () => {
    const form = start();
    await form.ready();
    await form.tokenize(1);
    await form.wait(TOKENIZE_TIMEOUT_MS);
    expect(form.answerTo(1)?.result).toMatchObject({
      error: { code: 'unknown_outcome' },
    });

    await form.tokenize(2);
    await form.wait(TOKENIZE_TIMEOUT_MS - 1);
    expect(form.answerTo(2)).toBeUndefined();
    await form.wait(1);
    expect(form.answerTo(2)?.result).toMatchObject({
      error: { code: 'unknown_outcome' },
    });
    expect(form.vault.requests).toBe(1);

    /* Answered, so the form's fields change again. */
    await form.setPlaceholder('Card');
    expect(form.placeholder()).toBe('Card');
  });

  it('once the vault ends its request at its own limit, the next tokenize and field change run', async () => {
    const form = start({ vaultLimitMs: VAULT_LIMIT_MS });
    await form.ready();
    await form.tokenize(1);
    await form.wait(VAULT_LIMIT_MS);
    expect(form.answerTo(1)?.result).toMatchObject({
      error: {
        code: 'unknown_outcome',
        message: expect.stringMatching(/did not respond in time/),
      },
    });

    await form.tokenize(2);
    expect(form.vault.requests).toBe(2);
    expect(form.answerTo(2)?.result).toMatchObject({ status: 'success' });

    await form.setPlaceholder('Card');
    expect(form.placeholder()).toBe('Card');
  });

  it('does not answer a tokenize the vault answered a second time when the limit passes', async () => {
    const form = start({ vaultLimitMs: VAULT_LIMIT_MS });
    await form.ready();
    await form.tokenize(1);
    await form.wait(VAULT_LIMIT_MS);
    await form.tokenize(2);
    expect(form.answerTo(2)?.result).toMatchObject({ status: 'success' });

    await form.wait(TOKENIZE_TIMEOUT_MS);
    expect(form.answersTo(2)).toBe(1);
    expect(form.answerTo(2)?.result).toMatchObject({ status: 'success' });
  });
});

describe('another vault, whose SDK may take longer', () => {
  it('is not answered at the Hyperswitch limit, only when its own vault answers', async () => {
    const vaultAnswersMs = TOKENIZE_TIMEOUT_MS + 30_000;
    const form = start({ vaultType: 'vgs', vaultLimitMs: vaultAnswersMs });
    await form.ready();
    await form.tokenize(1);

    await form.wait(TOKENIZE_TIMEOUT_MS);
    expect(form.answerTo(1)).toBeUndefined();

    await form.wait(vaultAnswersMs - TOKENIZE_TIMEOUT_MS);
    expect(form.answersTo(1)).toBe(1);
    expect(form.answerTo(1)?.result).toMatchObject({
      error: { message: expect.stringMatching(/did not respond in time/) },
    });
    expect(form.vault.requests).toBe(1);
  });
});
