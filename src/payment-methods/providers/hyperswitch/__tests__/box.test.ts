import { describe, it, expect } from '@jest/globals';

import { spellOutBox } from '../box';

describe('a container box the vault can show', () => {
  it('writes borderWidth and borderRadius out per side and corner', () => {
    expect(
      spellOutBox({ borderWidth: 3, borderRadius: 6, borderColor: 'red' })
    ).toEqual({
      borderWidth: 3,
      borderRadius: 6,
      borderColor: 'red',
      borderTopWidth: 3,
      borderRightWidth: 3,
      borderBottomWidth: 3,
      borderLeftWidth: 3,
      borderTopLeftRadius: 6,
      borderTopRightRadius: 6,
      borderBottomRightRadius: 6,
      borderBottomLeftRadius: 6,
    });
  });

  it('keeps a side or corner the app set itself', () => {
    expect(
      spellOutBox([{ borderWidth: 2 }, { borderBottomWidth: 0 }])
    ).toMatchObject({
      borderTopWidth: 2,
      borderBottomWidth: 0,
      borderLeftWidth: 2,
      borderRightWidth: 2,
    });
  });

  it('leaves a container without either alone', () => {
    const container = { borderColor: 'red' };
    expect(spellOutBox(container)).toBe(container);
    expect(spellOutBox(undefined)).toBeUndefined();
  });
});
