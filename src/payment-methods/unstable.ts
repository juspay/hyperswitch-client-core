/*
 * For Hyperswitch's own SDKs, not for apps: the native Payment Methods SDK draws each field in a
 * React root of its own and drives the form from native code, so it needs these pieces of the
 * form. They are `unstable_`: they may change or go in any release, without notice.
 */
import type { ProviderAdapter } from './core/ProviderAdapter';

declare const require: (moduleId: string) => unknown;

export { buildChange as unstable_buildChange } from './core/CardForm';
export { coreOf as unstable_coreOf } from './core/formRegistry';
export { createFieldOwners as unstable_createFieldOwners } from './core/fieldOwners';
export type { FieldOwners as unstable_FieldOwners } from './core/fieldOwners';
export {
  errorResult as unstable_errorResult,
  messageOf as unstable_messageOf,
} from './core/results';
export { toVaultAppearance as unstable_toVaultAppearance } from './providers/hyperswitch/appearance';

/* The Hyperswitch vault's adapter, loaded when called, as the registry loads it: importing this
   package does not load the vault package. */
export function unstable_hyperswitchVaultAdapter(): ProviderAdapter {
  return (
    require('./providers/hyperswitch/adapter') as {
      hyperswitchVaultAdapter: ProviderAdapter;
    }
  ).hyperswitchVaultAdapter;
}
