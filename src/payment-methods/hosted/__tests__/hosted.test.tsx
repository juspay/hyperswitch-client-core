import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, waitFor, act } from '@testing-library/react-native';

import { createMockAdapter } from '../../__fixtures__/mockAdapter';
import type { MockAdapterOptions } from '../../__fixtures__/mockAdapter';
import { registerAdapter } from '../../providers/registry';
import type { ElementType } from '../../core/types';
import type { HostBridge, RawCommand } from '../bridge';
import { startCommands } from '../commands';
import { readFieldUpdate } from '../descriptor';
import { FieldSurface } from '../FieldSurface';
import { FormSurface } from '../FormSurface';
import { getForm } from '../forms';
import { coreOf } from '../../core/formRegistry';
import {
  FieldEvent,
  FormEvent,
  PROTOCOL_VERSION,
  SURFACE_TYPE_FIELD,
  SURFACE_TYPE_FORM,
} from '../protocol';
import type { CommandResultPayload } from '../protocol';

const FORM_ID = 'form-1';
const FORM_TAG = 5;

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function useMock(options: MockAdapterOptions = {}) {
  cleanups.push(
    registerAdapter(createMockAdapter({ vaultType: 'vgs', ...options }))
  );
}

function mockHost() {
  const fieldEvents: Array<{ rootTag: number; event: string; payload: any }> =
    [];
  const formEvents: Array<{ rootTag: number; event: string; payload: any }> =
    [];
  let listener: ((command: RawCommand) => void) | null = null;

  const bridge: HostBridge = {
    emitField: (rootTag, event, payload) =>
      void fieldEvents.push({ rootTag, event, payload }),
    emitForm: (rootTag, event, payload) =>
      void formEvents.push({ rootTag, event, payload }),
    onCommand: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
  };
  cleanups.push(startCommands(bridge));

  return {
    bridge,
    fieldEvents,
    formEvents,
    form: (event: string) => formEvents.filter((e) => e.event === event),
    field: (event: string) => fieldEvents.filter((e) => e.event === event),
    send: (command: RawCommand) => listener?.(command),
    replyTo: (commandId: string) =>
      formEvents.find(
        (e) =>
          e.event === FormEvent.CommandResult &&
          e.payload.commandId === commandId
      )?.payload as CommandResultPayload | undefined,
  };
}

const formProps = (overrides: Record<string, unknown> = {}) => ({
  type: SURFACE_TYPE_FORM,
  protocolVersion: PROTOCOL_VERSION,
  formId: FORM_ID,
  hyper: { publishableKey: 'pk_snd_1' },
  vaultDetails: { vaultType: 'vgs', vaultData: {} },
  ...overrides,
});

const fieldProps = (
  elementType: ElementType,
  overrides: Record<string, unknown> = {}
) => ({
  type: SURFACE_TYPE_FIELD,
  protocolVersion: PROTOCOL_VERSION,
  formId: FORM_ID,
  elementType,
  ...overrides,
});

const ROOT_TAG: Record<ElementType, number> = {
  cardNumber: 11,
  cardExpiry: 21,
  cardCvc: 31,
  cardholderName: 41,
};

/* Each call is its own React root, which is what a native field view is. */
const mountField = (
  host: ReturnType<typeof mockHost>,
  elementType: ElementType,
  overrides: Record<string, unknown> = {}
) =>
  render(
    <FieldSurface
      props={fieldProps(elementType, overrides)}
      rootTag={ROOT_TAG[elementType]}
      bridge={host.bridge}
    />
  );

const mountForm = (
  host: ReturnType<typeof mockHost>,
  overrides: Record<string, unknown> = {},
  rootTag = FORM_TAG
) =>
  render(
    <FormSurface
      props={formProps(overrides)}
      rootTag={rootTag}
      bridge={host.bridge}
    />
  );

const shows = (view: ReturnType<typeof render>, elementType: ElementType) =>
  view.queryByTestId(`mock-field-${elementType}`) !== null;

describe('hosted payment methods: separate roots acting as one form', () => {
  it('binds three field roots to one form and reports it once', async () => {
    const onTokenize = jest.fn();
    useMock({
      onTokenize,
      fieldState: { empty: false, valid: true, touched: true },
    });
    const host = mockHost();

    mountForm(host);
    const number = mountField(host, 'cardNumber');
    const expiry = mountField(host, 'cardExpiry');
    const cvc = mountField(host, 'cardCvc');

    await waitFor(() => expect(shows(number, 'cardNumber')).toBe(true));
    await waitFor(() => expect(shows(expiry, 'cardExpiry')).toBe(true));
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));

    await waitFor(() => expect(host.form(FormEvent.Ready)).toHaveLength(1));
    await waitFor(() =>
      expect(host.form(FormEvent.Change).length).toBeGreaterThan(0)
    );

    const latest = host.form(FormEvent.Change).at(-1)!.payload;
    expect(Object.keys(latest.fields).sort()).toEqual([
      'cardCvc',
      'cardExpiry',
      'cardNumber',
    ]);
    expect(latest.valid).toBe(true);

    /* Each field reported to its own view, the form to its own screen. */
    expect(
      host
        .field(FieldEvent.Change)
        .map((e) => e.rootTag)
        .sort()
    ).toEqual([11, 21, 31]);
    expect(host.formEvents.every((e) => e.rootTag === FORM_TAG)).toBe(true);

    await act(async () => {
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'c1',
        name: 'tokenize',
      });
    });
    await waitFor(() => expect(host.replyTo('c1')).toBeDefined());
    expect(host.replyTo('c1')).toMatchObject({ ok: true });
    expect(host.replyTo('c1')!.result?.status).toBe('success');
    expect(onTokenize).toHaveBeenCalledTimes(1);
  });

  it('sends one form change per field report, never one per field view', async () => {
    useMock({ fieldState: { empty: false, valid: true, touched: true } });
    const host = mockHost();

    mountForm(host);
    mountField(host, 'cardNumber');
    mountField(host, 'cardExpiry');
    mountField(host, 'cardCvc');

    await waitFor(() => expect(host.field(FieldEvent.Change)).toHaveLength(3));
    expect(host.form(FormEvent.Change)).toHaveLength(3);

    /* Each one is the whole form as it stood at that report. */
    const seen = host
      .form(FormEvent.Change)
      .map((e) => Object.keys(e.payload.fields).length);
    expect(seen).toEqual([1, 2, 3]);
  });

  it('lets a field start before its form and draws it once the form opens', async () => {
    useMock();
    const host = mockHost();

    const number = mountField(host, 'cardNumber');
    expect(shows(number, 'cardNumber')).toBe(false);

    mountForm(host);
    await waitFor(() => expect(shows(number, 'cardNumber')).toBe(true));
  });

  it('forwards field options, including testID, to the provider field', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    const cvc = mountField(host, 'cardCvc', {
      placeholder: 'CVC',
      testID: 'cvc-input',
    });

    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));
    const forwarded = JSON.parse(
      cvc.getByTestId('mock-field-cardCvc').props.accessibilityValue.text
    ) as { placeholder?: string; testID?: string };
    expect(forwarded).toMatchObject({
      placeholder: 'CVC',
      testID: 'cvc-input',
    });
  });
});

describe('hosted payment methods: commands', () => {
  it('drives a field command through to the provider field', async () => {
    const onFieldCommand = jest.fn();
    useMock({ onFieldCommand });
    const host = mockHost();
    mountForm(host);
    const cvc = mountField(host, 'cardCvc');
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));

    await act(async () => {
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'c1',
        name: 'focus',
        elementType: 'cardCvc',
      });
    });
    await waitFor(() => expect(host.replyTo('c1')).toBeDefined());
    expect(onFieldCommand).toHaveBeenCalledWith('cardCvc', 'focus');
    expect(host.replyTo('c1')).toMatchObject({ ok: true });
  });

  it('answers every command it cannot run, and says why', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    await waitFor(() => expect(getForm(FORM_ID)?.instance).toBeDefined());

    await act(async () => {
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'c1',
        name: 'clear',
        elementType: 'cardholderName',
      });
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'c2',
        name: 'explode',
      });
      host.send({
        rootTag: 99,
        formId: 'nobody',
        commandId: 'c3',
        name: 'tokenize',
      });
    });

    await waitFor(() => expect(host.replyTo('c3')).toBeDefined());
    expect(host.replyTo('c1')).toMatchObject({ ok: false });
    expect(host.replyTo('c1')!.message).toMatch(/no "cardholderName" field/);
    expect(host.replyTo('c2')!.message).toMatch(/Unknown command "explode"/);
    expect(host.replyTo('c3')!.result).toMatchObject({
      status: 'error',
      error: { code: 'sdk_not_ready', type: 'api_error' },
    });

    /* An answer goes to the screen the command named, known form or not. */
    const answeredTo = (commandId: string) =>
      host.formEvents.find((e) => e.payload.commandId === commandId)?.rootTag;
    expect(answeredTo('c1')).toBe(FORM_TAG);
    expect(answeredTo('c3')).toBe(99);
  });
});

describe('hosted payment methods: a tokenize before the form is ready', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    (globalThis as { fetch?: unknown }).fetch = originalFetch;
  });

  it('answers sdk_not_ready while the form is still starting', async () => {
    const onTokenize = jest.fn();
    useMock({ onTokenize });
    /* The vault lookup never answers: the form is open, its session not made yet. */
    (globalThis as { fetch?: unknown }).fetch = () => new Promise(() => {});
    const host = mockHost();
    mountForm(host, {
      vaultDetails: undefined,
      sdkAuthorization: Buffer.from(
        'payment_method_session_id=0a_pms_0192,profile_id=pro_456',
        'utf8'
      ).toString('base64'),
    });
    expect(getForm(FORM_ID)).toBeDefined();
    expect(getForm(FORM_ID)?.instance).toBeUndefined();

    await act(async () => {
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'c1',
        name: 'tokenize',
      });
    });
    await waitFor(() => expect(host.replyTo('c1')).toBeDefined());
    expect(host.replyTo('c1')!.result).toMatchObject({
      status: 'error',
      error: {
        code: 'sdk_not_ready',
        type: 'api_error',
        message: `Form "${FORM_ID}" is not ready yet.`,
      },
    });
    expect(onTokenize).not.toHaveBeenCalled();
  });
});

describe('hosted payment methods: a form ends when its screen ends', () => {
  it('drops the form, blanks its fields and refuses to tokenize afterwards', async () => {
    const onTokenize = jest.fn();
    useMock({ onTokenize });
    const host = mockHost();
    const form = mountForm(host);
    const number = mountField(host, 'cardNumber');
    await waitFor(() => expect(shows(number, 'cardNumber')).toBe(true));

    await act(async () => {
      form.unmount();
    });

    expect(getForm(FORM_ID)).toBeUndefined();
    expect(shows(number, 'cardNumber')).toBe(false);

    await act(async () => {
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'c1',
        name: 'tokenize',
      });
    });
    await waitFor(() => expect(host.replyTo('c1')).toBeDefined());
    expect(host.replyTo('c1')!.result).toMatchObject({
      status: 'error',
      error: {
        code: 'sdk_not_ready',
        message: `No form "${FORM_ID}" is open.`,
      },
    });
    expect(onTokenize).not.toHaveBeenCalled();
  });

  it('keeps the same form when the host re-sends equal props', async () => {
    useMock();
    const host = mockHost();
    const form = mountForm(host);
    await waitFor(() => expect(getForm(FORM_ID)?.instance).toBeDefined());
    const before = getForm(FORM_ID)!.instance;

    await act(async () => {
      form.rerender(
        <FormSurface
          props={formProps()}
          rootTag={FORM_TAG}
          bridge={host.bridge}
        />
      );
    });

    expect(getForm(FORM_ID)!.instance).toBe(before);
    expect(host.form(FormEvent.Error)).toHaveLength(0);
  });

  it('refuses a second screen for a form that is already open', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    await waitFor(() => expect(getForm(FORM_ID)?.instance).toBeDefined());
    const before = getForm(FORM_ID)!.instance;

    const second = mountForm(host, {}, FORM_TAG + 1);
    await waitFor(() => expect(host.form(FormEvent.Error)).toHaveLength(1));
    expect(host.form(FormEvent.Error)[0]!.payload.message).toMatch(
      /already open/
    );
    /* The refusal goes to the screen that was refused, not to the real form. */
    expect(host.form(FormEvent.Error)[0]!.rootTag).toBe(FORM_TAG + 1);

    /* Ending the refused screen must not end the real form. */
    await act(async () => {
      second.unmount();
    });
    expect(getForm(FORM_ID)!.instance).toBe(before);
  });
});

describe('hosted payment methods: what it refuses', () => {
  it('says so when the vault cannot show fields as separate views', async () => {
    const contextOnly = createMockAdapter({ vaultType: 'vgs' });
    delete contextOnly.createCollector;
    cleanups.push(registerAdapter(contextOnly));
    const host = mockHost();

    mountForm(host);
    await waitFor(() => expect(host.form(FormEvent.Error)).toHaveLength(1));
    expect(host.form(FormEvent.Error)[0]!.payload.message).toMatch(
      /cannot be mounted detached/
    );
    expect(getForm(FORM_ID)?.instance).toBeUndefined();
  });

  it('reports unusable props to the right place', async () => {
    useMock();
    const host = mockHost();

    mountForm(host, { protocolVersion: PROTOCOL_VERSION + 1, formId: '' });
    mountField(host, 'cardNumber', { elementType: 'cardPin' });

    /* Even props too broken to name a form reach the form screen's owner. */
    await waitFor(() => expect(host.form(FormEvent.Error)).toHaveLength(1));
    expect(host.form(FormEvent.Error)[0]).toMatchObject({ rootTag: FORM_TAG });
    expect(host.form(FormEvent.Error)[0]!.payload.message).toMatch(
      /Update the SDK bundle/
    );
    await waitFor(() => expect(host.field(FieldEvent.Error)).toHaveLength(1));
    expect(host.field(FieldEvent.Error)[0]).toMatchObject({ rootTag: 11 });
  });
});

describe('hosted payment methods: field update', () => {
  const forwardedOf = (
    view: ReturnType<typeof render>,
    elementType: ElementType
  ) =>
    JSON.parse(
      view.getByTestId(`mock-field-${elementType}`).props.accessibilityValue
        .text
    ) as Record<string, unknown>;

  it('changes a running field, keeping what the update leaves out', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    const number = mountField(host, 'cardNumber', {
      placeholder: 'Card number',
      label: 'Number',
      options: { cardBrandIcon: 'hidden' },
    });
    await waitFor(() => expect(shows(number, 'cardNumber')).toBe(true));

    await act(async () => {
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'u1',
        name: 'update',
        elementType: 'cardNumber',
        options: {
          placeholder: '1234 1234 1234 1234',
          options: { savedCard: undefined },
        },
      });
    });
    await waitFor(() => expect(host.replyTo('u1')).toMatchObject({ ok: true }));
    expect(forwardedOf(number, 'cardNumber')).toMatchObject({
      placeholder: '1234 1234 1234 1234',
      label: 'Number',
      cardBrandIcon: 'hidden',
    });
  });

  it('gives a CVC field its saved card without new screen props', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    const cvc = mountField(host, 'cardCvc', { cvcIcon: 'hidden' });
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));
    expect(
      cvc.getByTestId('mock-field-cardCvc').props.accessibilityLabel
    ).toBeUndefined();

    await act(async () => {
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'u2',
        name: 'update',
        elementType: 'cardCvc',
        options: {
          options: {
            savedCard: {
              paymentMethodToken: 'token_1',
              paymentMethodData: { card: { cardNetwork: 'Visa' } },
            },
          },
        },
      });
    });
    await waitFor(() =>
      expect(
        cvc.getByTestId('mock-field-cardCvc').props.accessibilityLabel
      ).toBe('saved:token_1:Visa')
    );
    expect(cvc.getByTestId('mock-field-cardCvc').props.accessibilityHint).toBe(
      'hidden'
    );
  });

  it('cannot move a field to another form or make it another kind of field', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    const cvc = mountField(host, 'cardCvc');
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));

    await act(async () => {
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'u3',
        name: 'update',
        elementType: 'cardCvc',
        /* As the bridge delivers it: read from what the host sent. */
        options: readFieldUpdate({
          formId: 'other',
          elementType: 'cardNumber',
          type: 'x',
          placeholder: 'CVV',
        }),
      });
    });
    await waitFor(() => expect(host.replyTo('u3')).toMatchObject({ ok: true }));
    expect(shows(cvc, 'cardCvc')).toBe(true);
    expect(forwardedOf(cvc, 'cardCvc')).toMatchObject({ placeholder: 'CVV' });
  });

  it('answers an update it cannot run, and says why', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    const cvc = mountField(host, 'cardCvc');
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));

    await act(async () => {
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'u4',
        name: 'update',
        elementType: 'cardNumber',
        options: { placeholder: 'x' },
      });
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: 'u5',
        name: 'update',
        elementType: 'cardCvc',
        options: readFieldUpdate('not an object'),
      });
    });
    await waitFor(() => expect(host.replyTo('u5')).toBeDefined());
    expect(host.replyTo('u4')!.message).toMatch(/no "cardNumber" field/);
    expect(host.replyTo('u5')).toMatchObject({ ok: false });
    expect(host.replyTo('u5')!.message).toMatch(/options object/);
  });
});

/* The docs: a type added twice makes tokenize return incomplete_field_set. When
   the app then removes one of the two, the other is the form's field again. */
describe('hosted payment methods: two fields of one type', () => {
  const mountSecond = (host: ReturnType<typeof mockHost>) =>
    render(
      <FieldSurface
        props={fieldProps('cardCvc')}
        rootTag={ROOT_TAG.cardCvc + 1}
        bridge={host.bridge}
      />
    );
  const focusCvc = async (host: ReturnType<typeof mockHost>, id: string) => {
    await act(async () => {
      host.send({
        rootTag: FORM_TAG,
        formId: FORM_ID,
        commandId: id,
        name: 'focus',
        elementType: 'cardCvc',
      });
    });
    await waitFor(() => expect(host.replyTo(id)).toBeDefined());
    return host.replyTo(id)!;
  };

  it.each(['newer', 'older'] as const)(
    'keeps the one that stays when the %s one goes',
    async (goes) => {
      const onFieldCommand = jest.fn();
      useMock({ onFieldCommand });
      const host = mockHost();
      mountForm(host);
      const older = mountField(host, 'cardCvc');
      const newer = mountSecond(host);
      await waitFor(() => expect(shows(older, 'cardCvc')).toBe(true));
      await waitFor(() => expect(shows(newer, 'cardCvc')).toBe(true));

      await act(async () => (goes === 'newer' ? newer : older).unmount());

      expect(
        coreOf(getForm(FORM_ID)!.instance!)!.mounted.cardCvc
      ).toBeDefined();
      expect(await focusCvc(host, 'c1')).toMatchObject({ ok: true });
      expect(onFieldCommand).toHaveBeenCalledWith('cardCvc', 'focus');
    }
  );

  it('forgets the type once its last field goes', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    const older = mountField(host, 'cardCvc');
    const newer = mountSecond(host);
    await waitFor(() => expect(shows(newer, 'cardCvc')).toBe(true));

    await act(async () => {
      newer.unmount();
      older.unmount();
    });

    expect(
      coreOf(getForm(FORM_ID)!.instance!)!.mounted.cardCvc
    ).toBeUndefined();
    expect(await focusCvc(host, 'c2')).toMatchObject({ ok: false });
  });
});
