import { describe, it, expect } from '@jest/globals';

import {
  attemptOf,
  descriptorKey,
  readFieldDescriptor,
  readFormDescriptor,
  withoutRequests,
} from '../descriptor';
import {
  FIELD_REQUESTS,
  FORM_REQUESTS,
  PROTOCOL_VERSION,
  SURFACE_TYPE_FIELD,
  SURFACE_TYPE_FORM,
} from '../protocol';

const form = {
  type: SURFACE_TYPE_FORM,
  protocolVersion: PROTOCOL_VERSION,
  hyper: { publishableKey: 'pk_snd_1' },
  sdkAuthorization: 'auth',
};

const field = {
  type: SURFACE_TYPE_FIELD,
  protocolVersion: PROTOCOL_VERSION,
  formTag: 5,
  elementType: 'cardNumber',
};

const messageOf = (result: { ok: boolean; message?: string }) =>
  result.ok ? null : result.message;

describe('readFormDescriptor', () => {
  it('accepts a session to look up, or vault details handed over directly', () => {
    expect(readFormDescriptor(form).ok).toBe(true);

    const withoutAuth: Partial<typeof form> = { ...form };
    delete withoutAuth.sdkAuthorization;
    expect(messageOf(readFormDescriptor(withoutAuth))).toMatch(
      /sdkAuthorization or vaultDetails/
    );
    expect(
      readFormDescriptor({
        ...withoutAuth,
        vaultDetails: { vaultType: 'vgs', vaultData: {} },
      }).ok
    ).toBe(true);
  });

  it('needs a publishable key', () => {
    expect(
      messageOf(readFormDescriptor({ ...form, hyper: { publishableKey: ' ' } }))
    ).toMatch(/publishableKey/);
  });

  /* A host one version away asks for things in a way this bundle does not read. */
  it('accepts its own protocol only', () => {
    for (const protocolVersion of [
      PROTOCOL_VERSION - 1,
      PROTOCOL_VERSION + 1,
    ]) {
      expect(
        messageOf(readFormDescriptor({ ...form, protocolVersion }))
      ).toMatch(/Update the SDK and its bundle together/);
    }
    expect(
      messageOf(readFormDescriptor({ ...form, protocolVersion: '2' }))
    ).toMatch(/positive integer/);
  });
});

describe('readFieldDescriptor', () => {
  it('accepts a known field and refuses an unknown one', () => {
    expect(readFieldDescriptor(field).ok).toBe(true);
    expect(
      messageOf(readFieldDescriptor({ ...field, elementType: 'cardPin' }))
    ).toMatch(/Unknown elementType/);
    expect(messageOf(readFieldDescriptor(form))).toMatch(/Unsupported type/);
  });

  it("needs the root tag of the field's form", () => {
    for (const formTag of [undefined, '5', 5.5]) {
      expect(messageOf(readFieldDescriptor({ ...field, formTag }))).toMatch(
        /formTag/
      );
    }
  });
});

describe('descriptorKey', () => {
  it('is equal for equal props, whatever object carries them', () => {
    expect(descriptorKey({ ...form })).toBe(descriptorKey({ ...form }));
    expect(descriptorKey({ ...form, locale: 'fr' })).not.toBe(
      descriptorKey(form)
    );
  });

  /* A native map has no key order of its own. */
  it('is equal whatever order the keys come in, at every level', () => {
    const appearance = { shapes: { borderRadius: 8, inputHeight: 44 } };
    const reordered = {
      sdkAuthorization: form.sdkAuthorization,
      appearance: { shapes: { inputHeight: 44, borderRadius: 8 } },
      hyper: form.hyper,
      protocolVersion: form.protocolVersion,
      type: form.type,
    };
    expect(descriptorKey(reordered)).toBe(
      descriptorKey({ ...form, appearance })
    );
    /* A list's order is its own. */
    expect(descriptorKey({ list: [1, 2] })).not.toBe(
      descriptorKey({ list: [2, 1] })
    );
  });
});

describe('a request in the props', () => {
  it('is not part of what the form or field is', () => {
    const asked = { ...form, tokenize: { attempt: 4 } };
    expect(withoutRequests(asked, FORM_REQUESTS)).toEqual(form);
    expect(asked.tokenize).toEqual({ attempt: 4 });

    expect(
      withoutRequests(
        { ...field, focus: { attempt: 1 }, blur: { attempt: 2 } },
        FIELD_REQUESTS
      )
    ).toEqual(field);
    expect(withoutRequests('not an object', FORM_REQUESTS)).toBe(
      'not an object'
    );
  });

  it('is read by its attempt, and is none without a positive whole one', () => {
    expect(attemptOf({ tokenize: { attempt: 4 } }, 'tokenize')).toBe(4);
    for (const tokenize of [
      undefined,
      4,
      {},
      { attempt: 0 },
      { attempt: -1 },
      { attempt: 1.5 },
      { attempt: '4' },
    ]) {
      expect(attemptOf({ tokenize }, 'tokenize')).toBe(0);
    }
    expect(attemptOf(undefined, 'tokenize')).toBe(0);
  });
});

describe('withEnvironment', () => {
  const { withEnvironment } = require('../forms') as typeof import('../forms');

  /* The merchant docs: "`environment` selects the Hyperswitch API host", PROD by default. */
  it('uses the environment the app names, whatever the key', () => {
    expect(
      withEnvironment({ publishableKey: 'pk_snd_abc', environment: 'SANDBOX' })
        .environment
    ).toBe('SANDBOX');
    expect(
      withEnvironment({ publishableKey: 'pk_snd_abc', environment: 'PROD' })
        .environment
    ).toBe('PROD');
    expect(
      withEnvironment({ publishableKey: 'pk_prd_abc', environment: 'SANDBOX' })
        .environment
    ).toBe('SANDBOX');
    expect(
      withEnvironment({ publishableKey: 'pk_snd_abc', environment: 'INTEG' })
        .environment
    ).toBe('INTEG');
  });

  it('is PROD when the app names none (the iOS default), even for a sandbox key', () => {
    expect(withEnvironment({ publishableKey: 'pk_snd_abc' }).environment).toBe(
      'PROD'
    );
    expect(withEnvironment({ publishableKey: 'pk_prd_abc' }).environment).toBe(
      'PROD'
    );
  });

  it('keeps everything else the app passed', () => {
    const custom = {
      publishableKey: 'pk_snd_abc',
      profileId: 'pro_1',
      environment: 'INTEG' as const,
    };
    expect(withEnvironment(custom)).toEqual(custom);
  });
});
