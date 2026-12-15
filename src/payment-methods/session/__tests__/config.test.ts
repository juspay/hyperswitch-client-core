import { describe, it, expect } from '@jest/globals';

import { environmentOf } from '../config';

/* environmentOf picks the host of the session lookup, the logs and the vault's form. The vault
   reads a name the same way (VaultConfirm.normalizeEnvironment). */
describe('environmentOf', () => {
  it('reads a named environment in any case', () => {
    const cases: Array<[string, string]> = [
      ['SANDBOX', 'SANDBOX'],
      ['sandbox', 'SANDBOX'],
      ['Sandbox', 'SANDBOX'],
      ['PROD_EU', 'PROD_EU'],
      ['prod_eu', 'PROD_EU'],
      ['INTEG', 'INTEG'],
      ['integ', 'INTEG'],
      ['PROD', 'PROD'],
      ['prod', 'PROD'],
    ];
    for (const [given, expected] of cases) {
      expect([given, environmentOf(given)]).toEqual([given, expected]);
    }
  });

  it('is PROD for anything it cannot name', () => {
    for (const given of [
      'staging',
      'sandboxx',
      ' sandbox',
      '',
      undefined,
      null,
      42,
      {},
    ]) {
      expect([given, environmentOf(given)]).toEqual([given, 'PROD']);
    }
  });
});
