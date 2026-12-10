import { describe, it, expect, jest } from '@jest/globals';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

/*
 * Every client-core bundle runs in an SDK's own engine. A Hyperswitch vault with native card fields
 * draws its fields there only when the engine says so (src/utility/config/sdkEngineFlag.js). The
 * vault decides once, on first use, so the flag must be set before anything can render a card
 * form: each entry point imports it first.
 */
const ROOT = join(__dirname, '../../../..');
const ENTRIES = [
  'index.js',
  'index.payment-methods.js',
  'index.payment-method-management.js',
];

/* The entry points are client-core's. This folder is also the payment-methods package's own source,
   where they do not exist: there the entry checks are skipped. */
const inClientCore = ENTRIES.every((entry) => existsSync(join(ROOT, entry)));
const itInClientCore = inClientCore ? it : it.skip;

/*
 * Whether the installed vault has native card fields: its package.json then carries codegenConfig,
 * which is what makes React Native build them. A vault without them, the detached form included,
 * draws the plain fields in every engine, never reads the flag and has nothing to refuse, so the
 * refusal test is skipped for it.
 */
function vaultHasNativeFields(): boolean {
  try {
    return (
      require('@juspay-tech/react-native-hyperswitch-vault/package.json')
        ?.codegenConfig != null
    );
  } catch {
    return false;
  }
}
const itWithNativeFields = vaultHasNativeFields() ? it : it.skip;

describe('the SDK engine flag', () => {
  itInClientCore.each(ENTRIES)(
    '%s imports it before anything else',
    (entry) => {
      const source = readFileSync(join(ROOT, entry), 'utf8');
      const firstImport = source.match(/^\s*import\s+[^;]+;/m)?.[0].trim();
      expect(firstImport).toBe("import './src/utility/config/sdkEngineFlag';");
    }
  );

  itWithNativeFields(
    'without it, a vault with native card fields refuses the hosted form: every tokenize is unsupported_configuration',
    async () => {
      delete (globalThis as any).__HYPERSWITCH_SDK_ENGINE__;
      const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
      let vault: any;
      jest.isolateModules(() => {
        vault = require('@juspay-tech/react-native-hyperswitch-vault');
      });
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
    }
  );
});
