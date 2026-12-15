import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { newSessionId } from '../logger';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/* The logs' session_id: from crypto.getRandomValues where the app has it, from Math.random where
   it has none (React Native on its own). */
describe('newSessionId', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');

  const setCrypto = (value: unknown) =>
    Object.defineProperty(globalThis, 'crypto', {
      value,
      configurable: true,
      writable: true,
    });

  afterEach(() => {
    jest.restoreAllMocks();
    if (descriptor) Object.defineProperty(globalThis, 'crypto', descriptor);
    else delete (globalThis as { crypto?: unknown }).crypto;
  });

  it('takes its bytes from crypto.getRandomValues, and keeps the version and variant', () => {
    const random = jest.spyOn(Math, 'random');
    const getRandomValues = jest.fn((bytes: Uint8Array) => bytes.fill(0xff));
    setCrypto({ getRandomValues });

    expect(newSessionId()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(getRandomValues).toHaveBeenCalledTimes(1);
    expect(random).not.toHaveBeenCalled();
  });

  it('falls back to Math.random where there is no crypto, as in React Native', () => {
    setCrypto(undefined);
    const random = jest.spyOn(Math, 'random').mockReturnValue(0);

    expect(newSessionId()).toBe('00000000-0000-4000-8000-000000000000');
    expect(random).toHaveBeenCalledTimes(16);
  });

  it('falls back to Math.random when getRandomValues throws, as a polyfill without its native module does', () => {
    setCrypto({
      getRandomValues: () => {
        throw new Error('native module missing');
      },
    });

    expect(newSessionId()).toMatch(UUID_V4);
  });

  it('gives a new id each time', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newSessionId()));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(UUID_V4);
  });
});
