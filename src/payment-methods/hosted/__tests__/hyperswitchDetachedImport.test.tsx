import { describe, it, expect, jest } from '@jest/globals';

/*
 * Where the hosted adapter finds createDetachedCardForm: the vault's package
 * root. A wrong path (for example a "./detached" subpath the vault does not
 * export) does not throw under Metro's allowOptionalDependencies; it silently
 * leaves the adapter without the vault, and every hosted card form fails. The
 * vault itself is a stand-in here, so this runs whatever vault is installed.
 */
const created: Record<string, unknown>[] = [];
jest.mock(
  '@juspay-tech/react-native-hyperswitch-vault',
  () => ({
    createDetachedCardForm: (config: Record<string, unknown>) => {
      created.push(config);
      return {
        Host: () => null,
        Field: () => null,
        tokenize: async () => ({}),
      };
    },
  }),
  require('../../__fixtures__/vaultMockOptions').vaultMockOptions()
);

import {
  hyperswitchDetachedAdapter,
  hyperswitchDetachedAvailable,
} from '../hyperswitchDetached';

describe('hosted Hyperswitch adapter: the vault import', () => {
  it('takes createDetachedCardForm from the package root', async () => {
    expect(hyperswitchDetachedAvailable).toBe(true);
    const form = await hyperswitchDetachedAdapter.createCollector!(
      { sdkAuthorization: 'auth', environment: 'SANDBOX' } as any,
      { onCardDetails: () => {} } as any
    );
    expect(form).toBeDefined();
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ environment: 'SANDBOX' });
  });
});
