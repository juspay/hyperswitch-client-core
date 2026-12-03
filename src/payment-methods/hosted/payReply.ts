/*
 * What a paying form sends back for a tokenize: only what a confirm needs.
 *
 * A form opened with purpose "pay" (client-core's CardWidget) answers into the payments runtime,
 * another engine, which turns the token into a confirm (VaultTokenNormalizer). A provider's
 * result can carry more than that: a merchant's VGS route can return any field it likes. Those
 * stay in this engine. A saving form answers the merchant's own code and keeps the whole result.
 */

import type { TokenizeResult } from '../core/types';

type Record_ = Record<string, unknown>;

const isRecord = (value: unknown): value is Record_ =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const stringsOf = (source: Record_, keys: readonly string[]): Record_ => {
  const out: Record_ = {};
  for (const key of keys) {
    if (typeof source[key] === 'string') out[key] = source[key];
  }
  return out;
};

/* The token fields VaultTokenNormalizer reads, per vault. */
const TOKEN_KEYS: Record<string, readonly string[]> = {
  hyperswitch: ['payment_method_token'],
  vgs: ['card_number', 'card_cvc', 'expiration_date', 'card_holder'],
};

export function payReplyOf(result: TokenizeResult): TokenizeResult {
  /* Read as plain data: a provider can put anything in it, which is the point of this filter. */
  const source: unknown = result;
  if (!isRecord(source)) return result;
  const reply: Record_ = stringsOf(source, ['status', 'vaultType']);
  if (isRecord(source.error)) {
    reply.error = stringsOf(source.error, ['code', 'message', 'type']);
  }
  if (isRecord(source.data)) {
    const data: Record_ = {};
    const { tokens, savedCard } = source.data;
    if (isRecord(tokens)) {
      const keys =
        TOKEN_KEYS[typeof source.vaultType === 'string' ? source.vaultType : ''] ??
        TOKEN_KEYS.hyperswitch!;
      /* VGS can nest its aliases under `json` (VaultTokenNormalizer.vgsFields). */
      data.tokens = isRecord(tokens.json)
        ? { json: stringsOf(tokens.json, keys) }
        : stringsOf(tokens, keys);
    }
    if (isRecord(savedCard)) {
      data.savedCard = stringsOf(savedCard, ['paymentMethodToken']);
    }
    reply.data = data;
  }
  /* A subset of the same shape: every key kept has the type it had. */
  return reply as unknown as TokenizeResult;
}
