/* What client-core's src/utility/config/sdkEngineFlag.js does first in every entry point: this
   engine is a Hyperswitch SDK's own, so the vault draws its plain card fields here. For tests that
   run the real vault as the native Payment Methods SDK's bundle does. */
(
  globalThis as { __HYPERSWITCH_SDK_ENGINE__?: boolean }
).__HYPERSWITCH_SDK_ENGINE__ = true;

export {};
