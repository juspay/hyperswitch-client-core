import { describe, it, expect, jest } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';

/*
 * Every client-core bundle runs in an SDK's own engine, and the Hyperswitch vault (2.0 on) draws
 * its card fields there only when the engine says so (src/utility/config/sdkEngineFlag.js). The
 * vault decides once, on first use, so the flag must be set before anything can render a card
 * form: each entry point imports it first.
 */
const ROOT = join(__dirname, '../../../..');
const ENTRIES = [
  'index.js',
  'index.payment-methods.js',
  'index.payment-method-management.js',
];

describe('the SDK engine flag', () => {
  it.each(ENTRIES)('%s imports it before anything else', (entry) => {
    const source = readFileSync(join(ROOT, entry), 'utf8');
    const firstImport = source.match(/^\s*import\s+[^;]+;/m)?.[0].trim();
    expect(firstImport).toBe("import './src/utility/config/sdkEngineFlag';");
  });

  it('without it, the vault refuses the hosted form: every tokenize is unsupported_configuration', async () => {
    delete (globalThis as any).__HYPERSWITCH_SDK_ENGINE__;
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
    let vault: any;
    jest.isolateModules(() => {
      vault = require('@juspay-tech/react-native-hyperswitch-vault');
    });
    /* A vault before 2.0 has no createDetachedCardForm and nothing to refuse. */
    if (typeof vault?.createDetachedCardForm !== 'function') {
      quiet.mockRestore();
      return;
    }
    const form = vault.createDetachedCardForm({
      vaultDetails: {
        vaultType: 'hyperswitch',
        vaultData: { sdkAuthorization: 'not-used' },
      },
    });
    const result = await form.tokenize();
    quiet.mockRestore();
    expect(result.status).toBe('error');
    expect(result.error.code).toBe('unsupported_configuration');
  });
});
