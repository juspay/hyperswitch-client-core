import type { ElementType } from './types';

/* A form goes by one field of each type: the newest of those still mounted.
   Two fields of a type can be on screen at once (tokenize then answers
   incomplete_field_set, as the docs say), and when one of them goes, the other
   keeps its place: its registration, its commands and its updates. Each field
   registers under its own owner, so the one that goes takes only its own entry. */
export interface FieldOwners<T> {
  /* Registers `value` for `owner`, replacing that owner's earlier value, and
     returns the value the type now goes by. */
  set(elementType: ElementType, owner: object, value: T): T;
  /* Drops `owner`'s value and returns the value the type now goes by, or
     undefined when no field of the type is left. */
  remove(elementType: ElementType, owner: object): T | undefined;
}

/* The owner of a caller that names none: one per form and type, so such a
   caller replaces and forgets as before. */
export const SOLE_OWNER: object = Object.freeze({});

export function createFieldOwners<T>(): FieldOwners<T> {
  /* A Map, not a plain object: the type comes from the caller (this is exported as
     unstable_createFieldOwners), and a name such as '__proto__' must stay an ordinary key. */
  const byType = new Map<ElementType, Array<{ owner: object; value: T }>>();

  const current = (elementType: ElementType): T | undefined => {
    const entries = byType.get(elementType);
    return entries && entries.length > 0
      ? entries[entries.length - 1]!.value
      : undefined;
  };

  return {
    set(elementType, owner, value) {
      const entries = byType.get(elementType) ?? [];
      const at = entries.findIndex((entry) => entry.owner === owner);
      if (at >= 0) entries[at] = { owner, value };
      else entries.push({ owner, value });
      byType.set(elementType, entries);
      return current(elementType)!;
    },
    remove(elementType, owner) {
      const entries = byType.get(elementType);
      if (entries) {
        const at = entries.findIndex((entry) => entry.owner === owner);
        if (at >= 0) entries.splice(at, 1);
        if (entries.length === 0) byType.delete(elementType);
      }
      return current(elementType);
    },
  };
}
