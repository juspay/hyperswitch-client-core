/*
 * This bundle runs in a Hyperswitch SDK's own JavaScript engine, never in a merchant's. The
 * Hyperswitch vault's card fields read this flag: in an SDK's engine they render as plain
 * React Native fields, as here they always have, instead of looking for the vault's own native
 * engine (which exists only for merchant apps, and which an SDK's engine must never start).
 * Without it, a vault release with native-only card fields draws no field and refuses tokenize().
 *
 * Imported first by every entry point, before anything else can render a card form.
 */
globalThis.__HYPERSWITCH_SDK_ENGINE__ = true;
