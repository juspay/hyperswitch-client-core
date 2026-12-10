import { describe, it, expect, jest } from '@jest/globals';
import { createFormSession, TOKENIZE_TIMEOUT_MS } from '../formSession';
import type { ProviderAdapter } from '../ProviderAdapter';
import { errorResult } from '../results';
import type { TokenizeResult, VaultType } from '../types';

const success: TokenizeResult = {
  status: 'success',
  vaultType: 'vgs',
  data: { tokens: { card_number: 'tok_123' } },
};

const errorOf = (result: TokenizeResult) =>
  result.status === 'success' ? undefined : result.error;

function fakeAdapter(
  tokenize: ProviderAdapter['tokenize'] = async () => success,
  vaultType: VaultType = 'vgs'
): ProviderAdapter {
  return {
    vaultType,
    validateVaultData: (raw) => raw,
    Host: () => null,
    Field: () => null,
    tokenize,
  };
}

describe('createFormSession', () => {
  it('starts in the initializing state', () => {
    const session = createFormSession(fakeAdapter());
    expect(session.status).toBe('initializing');
  });

  it('becomes ready once a collector attaches', () => {
    const session = createFormSession(fakeAdapter());
    session.attachCollector({});
    expect(session.status).toBe('ready');
  });

  it('delegates tokenize to the adapter once ready, passing providerData', async () => {
    const tokenize = jest.fn(async () => success);
    const collector = { id: 'collector' };
    const session = createFormSession(fakeAdapter(tokenize));
    session.attachCollector(collector);

    const result = await session.tokenize({ extra: 1 });

    expect(result).toEqual(success);
    expect(tokenize).toHaveBeenCalledWith(collector, { extra: 1 });
    expect(session.status).toBe('ready');
  });

  it('awaits a collector that attaches after tokenize is called', async () => {
    const session = createFormSession(fakeAdapter(), { readyTimeoutMs: 1000 });
    const pending = session.tokenize();
    setTimeout(() => session.attachCollector({}), 5);
    await expect(pending).resolves.toEqual(success);
  });

  it('answers sdk_not_ready if no collector attaches before the timeout', async () => {
    const session = createFormSession(fakeAdapter(), { readyTimeoutMs: 10 });
    const result = await session.tokenize();
    expect(result.status).toBe('error');
    expect(result.vaultType).toBe('vgs');
    expect(errorOf(result)?.code).toBe('sdk_not_ready');
    expect(errorOf(result)?.type).toBe('api_error');
  });

  it('answers tokenization_failed when the host has failed', async () => {
    const session = createFormSession(fakeAdapter(), { readyTimeoutMs: 1000 });
    session.fail(new Error('init blew up'));
    const result = await session.tokenize();
    expect(result.status).toBe('error');
    expect(errorOf(result)?.code).toBe('tokenization_failed');
    expect(errorOf(result)?.message).toMatch(/init blew up/);
  });

  it('maps an adapter rejection to tokenization_failed and recovers status', async () => {
    const session = createFormSession(
      fakeAdapter(async () => {
        throw new Error('tokenization failed');
      })
    );
    session.attachCollector({});
    const result = await session.tokenize();
    expect(result.status).toBe('error');
    expect(errorOf(result)?.code).toBe('tokenization_failed');
    expect(errorOf(result)?.message).toMatch(/tokenization failed/);
    expect(session.status).toBe('ready');
  });

  it('reports tokenizing while the adapter call is in flight, and shares that call', async () => {
    let resolveTokenize!: (r: TokenizeResult) => void;
    const tokenize = jest.fn(
      () => new Promise<TokenizeResult>((r) => (resolveTokenize = r))
    );
    const session = createFormSession(fakeAdapter(tokenize));
    session.attachCollector({});
    const first = session.tokenize();
    const second = session.tokenize();
    expect(session.status).toBe('tokenizing');
    expect(second).toBe(first);
    resolveTokenize(success);
    await first;
    expect(tokenize).toHaveBeenCalledTimes(1);
    expect(session.status).toBe('ready');
  });

  it('answers every Hyperswitch vault call in time, even when the vault gives each one its same stuck request', async () => {
    jest.useFakeTimers();
    try {
      const vault = joiningVault(() => new Promise<TokenizeResult>(() => {}));
      const tokenize = jest.fn(vault.tokenize);
      const session = createFormSession(fakeAdapter(tokenize, 'hyperswitch'));
      session.attachCollector({});

      for (let attempt = 0; attempt < 2; attempt += 1) {
        const call = session.tokenize();
        jest.advanceTimersByTime(TOKENIZE_TIMEOUT_MS);
        expect(errorOf(await call)).toMatchObject({
          code: 'unknown_outcome',
          type: 'api_error',
        });
        expect(session.status).toBe('ready');
      }
      expect(tokenize).toHaveBeenCalledTimes(2);
      expect(vault.requests()).toBe(1);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it('starts a new request once the vault has ended its own at its time limit', async () => {
    jest.useFakeTimers();
    try {
      const vaultTimeoutMs = TOKENIZE_TIMEOUT_MS - 15_000;
      const vaultTimedOut = errorResult(
        'hyperswitch',
        'unknown_outcome',
        'The vault did not respond in time; the outcome is unknown.'
      );
      const vault = joiningVault((request) =>
        request === 1
          ? new Promise<TokenizeResult>((resolve) =>
              setTimeout(() => resolve(vaultTimedOut), vaultTimeoutMs)
            )
          : Promise.resolve(success)
      );
      const session = createFormSession(
        fakeAdapter(vault.tokenize, 'hyperswitch')
      );
      session.attachCollector({});

      const first = session.tokenize();
      jest.advanceTimersByTime(vaultTimeoutMs);
      expect(await first).toBe(vaultTimedOut);

      await expect(session.tokenize()).resolves.toEqual(success);
      expect(vault.requests()).toBe(2);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each(['vgs', 'skyflow', 'basis_theory', 'evervault'] as const)(
    "leaves the %s vault's tokenize to answer in its own time, past the Hyperswitch limit",
    async (vaultType) => {
      jest.useFakeTimers();
      try {
        const slowMs = TOKENIZE_TIMEOUT_MS + 30_000;
        const answer: TokenizeResult = { ...success, vaultType };
        const session = createFormSession(
          fakeAdapter(
            () =>
              new Promise<TokenizeResult>((resolve) =>
                setTimeout(() => resolve(answer), slowMs)
              ),
            vaultType
          )
        );
        session.attachCollector({});

        let settled = false;
        const call = session.tokenize().then((result) => {
          settled = true;
          return result;
        });
        jest.advanceTimersByTime(TOKENIZE_TIMEOUT_MS);
        for (let tick = 0; tick < 10; tick += 1) await Promise.resolve();
        expect(settled).toBe(false);
        expect(session.status).toBe('tokenizing');

        jest.advanceTimersByTime(slowMs - TOKENIZE_TIMEOUT_MS);
        expect(await call).toBe(answer);
        expect(session.status).toBe('ready');
        expect(jest.getTimerCount()).toBe(0);
      } finally {
        jest.useRealTimers();
      }
    }
  );
});

/* Like the Hyperswitch vault: a tokenize made while its request runs gets
   that same request, and only a call after it has ended starts a new one. */
function joiningVault(request: (number: number) => Promise<TokenizeResult>) {
  let inFlight: Promise<TokenizeResult> | undefined;
  let requests = 0;
  const tokenize: ProviderAdapter['tokenize'] = () => {
    if (!inFlight) {
      requests += 1;
      inFlight = request(requests).finally(() => {
        inFlight = undefined;
      });
    }
    return inFlight;
  };
  return { tokenize, requests: () => requests };
}
