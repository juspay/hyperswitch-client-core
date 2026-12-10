import { describe, it, expect } from '@jest/globals';
import { createFieldOwners } from '../fieldOwners';
import type { ElementType } from '../types';

/* createFieldOwners is exported (unstable_createFieldOwners), so the type can be any string a
   caller passes from JavaScript. */
describe('createFieldOwners', () => {
  it("keeps a type named '__proto__' as an ordinary key, leaving Object.prototype alone", () => {
    const owners = createFieldOwners<string>();
    const type = '__proto__' as ElementType;
    const owner = {};

    expect(owners.set(type, owner, 'value')).toBe('value');
    expect(Object.prototype).not.toHaveProperty('0');
    expect(({} as Record<string, unknown>)[0]).toBeUndefined();
    expect(owners.remove(type, owner)).toBeUndefined();
  });
});
