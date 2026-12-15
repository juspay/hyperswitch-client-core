import { describe, it, expect, jest } from '@jest/globals';

/* The root's unstable_ exports, for Hyperswitch's own SDKs (unstable.ts). */
describe('the unstable_ exports', () => {
  it('are on the package root', () => {
    const root = require('../index') as Record<string, unknown>;
    for (const name of [
      'unstable_buildChange',
      'unstable_coreOf',
      'unstable_createFieldOwners',
      'unstable_errorResult',
      'unstable_hyperswitchVaultAdapter',
      'unstable_messageOf',
      'unstable_toVaultAppearance',
    ]) {
      expect([name, typeof root[name]]).toEqual([name, 'function']);
    }
  });

  it('load the Hyperswitch vault adapter only when it is asked for, not with the package', () => {
    let loaded = 0;
    const adapter = { vaultType: 'hyperswitch' };
    jest.isolateModules(() => {
      jest.doMock('../providers/hyperswitch/adapter', () => {
        loaded += 1;
        return { hyperswitchVaultAdapter: adapter };
      });
      const root = require('../index') as {
        unstable_hyperswitchVaultAdapter: () => unknown;
      };
      expect(loaded).toBe(0);
      expect(root.unstable_hyperswitchVaultAdapter()).toBe(adapter);
      expect(loaded).toBe(1);
    });
  });

  it('give the real Hyperswitch adapter', () => {
    const root = require('../index') as {
      unstable_hyperswitchVaultAdapter: () => { vaultType: string };
    };
    expect(root.unstable_hyperswitchVaultAdapter().vaultType).toBe(
      'hyperswitch'
    );
  });
});
