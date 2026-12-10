import { createDeferred } from './deferred';
import type { ProviderAdapter } from './ProviderAdapter';
import { errorResult, messageOf } from './results';
import type { FormStatus, TokenizeResult } from './types';

export const DEFAULT_READY_TIMEOUT_MS = 10_000;

/* How long a tokenize may take before it is answered. Every later call joins
   the one under way (here, in formCore and in the hosted commands), so one
   that never settled would hold the form for good. Past it the call is
   answered unknown_outcome, since the request may still have reached the
   vault. This is the backstop: the vault's request may still be running then,
   and a vault that joins its own request (the Hyperswitch vault does) gives
   the next call that same request. The Hyperswitch vault ends its request
   sooner, at its own time limit, and a call after that starts a new one. */
export const TOKENIZE_TIMEOUT_MS = 60_000;

export interface CreateFormSessionOptions {
  readyTimeoutMs?: number;
}

export interface FormSession {
  readonly status: FormStatus;

  attachCollector(collector: unknown): void;

  fail(error: unknown): void;
  tokenize(providerData?: unknown): Promise<TokenizeResult>;
}

export function createFormSession(
  adapter: ProviderAdapter | null,
  options: CreateFormSessionOptions = {}
): FormSession {
  const readyTimeoutMs = options.readyTimeoutMs ?? DEFAULT_READY_TIMEOUT_MS;
  const ready = createDeferred<void>();
  const vaultType = adapter?.vaultType;

  let collector: unknown | undefined;
  let failure: { error: unknown } | undefined;
  let status: FormStatus = 'initializing';
  let inFlight: Promise<TokenizeResult> | undefined;

  async function waitForReady(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, readyTimeoutMs);
    });
    try {
      await Promise.race([ready.promise, timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function run(providerData?: unknown): Promise<TokenizeResult> {
    if (!adapter) {
      return errorResult(
        undefined,
        'unsupported_configuration',
        'No vault configuration. Pass options.vaultDetails or options.sdkAuthorization on ' +
          '<HyperPaymentMethodSession>, or vaultDetails directly on <CardForm>.'
      );
    }

    if (collector === undefined && !failure) {
      await waitForReady();
    }

    if (failure) {
      return errorResult(
        vaultType,
        'tokenization_failed',
        messageOf(failure.error)
      );
    }

    if (collector === undefined) {
      return errorResult(
        vaultType,
        'sdk_not_ready',
        `The ${vaultType} card fields are not ready yet. Try again once the form has finished initializing.`
      );
    }

    status = 'tokenizing';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<TokenizeResult>((resolve) => {
      timer = setTimeout(
        () =>
          resolve(
            errorResult(
              vaultType,
              'unknown_outcome',
              'The vault did not answer in time. The card may or may not have been saved.'
            )
          ),
        TOKENIZE_TIMEOUT_MS
      );
    });
    try {
      const result = await Promise.race([
        adapter.tokenize(collector, providerData),
        late,
      ]);
      status = 'ready';
      return result;
    } catch (error) {
      status = 'ready';
      return errorResult(vaultType, 'tokenization_failed', messageOf(error));
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    get status() {
      return status;
    },

    attachCollector(next: unknown) {
      if (failure) return;
      collector = next;
      status = 'ready';
      ready.resolve();
    },

    fail(error: unknown) {
      failure = { error };
      status = 'error';
      ready.resolve();
    },

    tokenize(providerData?: unknown): Promise<TokenizeResult> {
      if (inFlight) return inFlight;
      const pending = run(providerData).finally(() => {
        if (inFlight === pending) inFlight = undefined;
      });
      inFlight = pending;
      return pending;
    },
  };
}
