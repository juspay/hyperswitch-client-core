import { describe, it, expect } from '@jest/globals';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

/* hosted/NativeHyperPaymentMethods.ts is a copy of client-core's codegen spec. In client-core this
   folder is src/payment-methods/hosted, and the spec is src/specs/NativeHyperPaymentMethods.ts: the
   two must declare the same module. Skipped in the payment-methods package, which has no spec. */
const CLIENT_CORE_SPEC = join(
  __dirname,
  '../../../specs/NativeHyperPaymentMethods.ts'
);
const COPY = join(__dirname, '../NativeHyperPaymentMethods.ts');

/* The code, without comments or blank lines, so only a real difference fails. */
const codeOf = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join('\n');

const itInClientCore = existsSync(CLIENT_CORE_SPEC) ? it : it.skip;

describe('the native module spec', () => {
  itInClientCore("matches client-core's codegen spec", () => {
    expect(codeOf(COPY)).toBe(codeOf(CLIENT_CORE_SPEC));
  });
});
