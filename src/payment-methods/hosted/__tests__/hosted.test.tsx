import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, waitFor, act, fireEvent } from '@testing-library/react-native';

import { createMockAdapter } from '../../__fixtures__/mockAdapter';
import type { MockAdapterOptions } from '../../__fixtures__/mockAdapter';
import { registerAdapter } from '../../providers/registry';
import type { ElementType } from '../../core/types';
import type { HostBridge } from '../bridge';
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
import type { TokenizeResultPayload } from '../protocol';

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

  const bridge: HostBridge = {
    emitField: (rootTag, event, payload) =>
      void fieldEvents.push({ rootTag, event, payload }),
    emitForm: (rootTag, event, payload) =>
      void formEvents.push({ rootTag, event, payload }),
  };

  return {
    bridge,
    fieldEvents,
    formEvents,
    form: (event: string) => formEvents.filter((e) => e.event === event),
    field: (event: string) => fieldEvents.filter((e) => e.event === event),
    answerTo: (attempt: number, rootTag = FORM_TAG) =>
      formEvents.find(
        (e) =>
          e.event === FormEvent.TokenizeResult &&
          e.rootTag === rootTag &&
          e.payload.attempt === attempt
      )?.payload as TokenizeResultPayload | undefined,
  };
}

const formProps = (overrides: Record<string, unknown> = {}) => ({
  type: SURFACE_TYPE_FORM,
  protocolVersion: PROTOCOL_VERSION,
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
  formTag: FORM_TAG,
  elementType,
  ...overrides,
});

const ROOT_TAG: Record<ElementType, number> = {
  cardNumber: 11,
  cardExpiry: 21,
  cardCvc: 31,
  cardholderName: 41,
};

/* Each call is its own React root, as a native field view is. `send` is the
   host sending the root its props again. */
const mountField = (
  host: ReturnType<typeof mockHost>,
  elementType: ElementType,
  overrides: Record<string, unknown> = {},
  rootTag = ROOT_TAG[elementType]
) => {
  const surface = (props: Record<string, unknown>) => (
    <FieldSurface
      props={fieldProps(elementType, props)}
      rootTag={rootTag}
      bridge={host.bridge}
    />
  );
  const view = render(surface(overrides));
  return Object.assign(view, {
    send: (props: Record<string, unknown>) =>
      act(async () => view.rerender(surface(props))),
  });
};

const mountForm = (
  host: ReturnType<typeof mockHost>,
  overrides: Record<string, unknown> = {},
  rootTag = FORM_TAG
) => {
  const surface = (props: Record<string, unknown>) => (
    <FormSurface
      props={formProps(props)}
      rootTag={rootTag}
      bridge={host.bridge}
    />
  );
  const view = render(surface(overrides));
  return Object.assign(view, {
    send: (props: Record<string, unknown>) =>
      act(async () => view.rerender(surface(props))),
  });
};

const shows = (view: ReturnType<typeof render>, elementType: ElementType) =>
  view.queryByTestId(`mock-field-${elementType}`) !== null;

const forwardedOf = (
  view: ReturnType<typeof render>,
  elementType: ElementType
) =>
  JSON.parse(
    view.getByTestId(`mock-field-${elementType}`).props.accessibilityValue.text
  ) as Record<string, unknown>;

describe('hosted payment methods: separate roots acting as one form', () => {
  it('binds three field roots to one form and reports it once', async () => {
    const onTokenize = jest.fn();
    useMock({
      onTokenize,
      fieldState: { empty: false, valid: true, touched: true },
    });
    const host = mockHost();

    const form = mountForm(host);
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

    await form.send({ tokenize: { attempt: 1 } });
    await waitFor(() => expect(host.answerTo(1)).toBeDefined());
    expect(host.answerTo(1)!.result.status).toBe('success');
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
    expect(forwardedOf(cvc, 'cardCvc')).toMatchObject({
      placeholder: 'CVC',
      testID: 'cvc-input',
    });
  });

  it('binds each field to the form whose root tag it carries', async () => {
    useMock({ fieldState: { empty: false, valid: true, touched: true } });
    const host = mockHost();
    const OTHER_TAG = FORM_TAG + 1;

    mountForm(host);
    mountForm(host, {}, OTHER_TAG);
    mountField(host, 'cardNumber');
    mountField(host, 'cardCvc', { formTag: OTHER_TAG });

    await waitFor(() => expect(host.form(FormEvent.Change)).toHaveLength(2));
    const fieldsOf = (rootTag: number) =>
      Object.keys(
        host.form(FormEvent.Change).find((e) => e.rootTag === rootTag)!.payload
          .fields
      );
    expect(fieldsOf(FORM_TAG)).toEqual(['cardNumber']);
    expect(fieldsOf(OTHER_TAG)).toEqual(['cardCvc']);
    expect(getForm(FORM_TAG)!.instance).not.toBe(getForm(OTHER_TAG)!.instance);
  });
});

describe('hosted payment methods: what the host asks of a field', () => {
  it('runs a request on the provider field', async () => {
    const onFieldCommand = jest.fn();
    useMock({ onFieldCommand });
    const host = mockHost();
    mountForm(host);
    const cvc = mountField(host, 'cardCvc');
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));

    await cvc.send({ focus: { attempt: 1 } });
    expect(onFieldCommand.mock.calls).toEqual([['cardCvc', 'focus']]);
  });

  it('runs requests that arrive together in the order they were asked', async () => {
    const onFieldCommand = jest.fn();
    useMock({ onFieldCommand });
    const host = mockHost();
    mountForm(host);
    const cvc = mountField(host, 'cardCvc');
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));

    await cvc.send({ focus: { attempt: 2 }, clear: { attempt: 1 } });
    expect(onFieldCommand.mock.calls).toEqual([
      ['cardCvc', 'clear'],
      ['cardCvc', 'focus'],
    ]);
  });

  it('runs an attempt once, however often the props are sent', async () => {
    const onFieldCommand = jest.fn();
    useMock({ onFieldCommand });
    const host = mockHost();
    mountForm(host);
    const cvc = mountField(host, 'cardCvc');
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));

    await cvc.send({ focus: { attempt: 1 } });
    await cvc.send({ focus: { attempt: 1 } });
    /* A changed option carries the earlier request along. */
    await cvc.send({ focus: { attempt: 1 }, placeholder: 'CVC' });
    expect(onFieldCommand).toHaveBeenCalledTimes(1);

    await cvc.send({ focus: { attempt: 1 }, blur: { attempt: 2 } });
    expect(onFieldCommand.mock.calls).toEqual([
      ['cardCvc', 'focus'],
      ['cardCvc', 'blur'],
    ]);
  });

  it('runs a request asked before the field was ready, once it is', async () => {
    const onFieldCommand = jest.fn();
    useMock({ onFieldCommand });
    const host = mockHost();

    const cvc = mountField(host, 'cardCvc', { focus: { attempt: 1 } });
    expect(onFieldCommand).not.toHaveBeenCalled();

    mountForm(host);
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));
    await waitFor(() =>
      expect(onFieldCommand.mock.calls).toEqual([['cardCvc', 'focus']])
    );
  });

  it('does not make the field anew: a request leaves its options as they are', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    const cvc = mountField(host, 'cardCvc', { placeholder: 'CVC' });
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));
    const before = cvc.getByTestId('mock-field-cardCvc');

    await cvc.send({ placeholder: 'CVC', clear: { attempt: 1 } });
    expect(cvc.getByTestId('mock-field-cardCvc')).toBe(before);
    expect(forwardedOf(cvc, 'cardCvc')).toEqual({ placeholder: 'CVC' });
  });
});

describe('hosted payment methods: a tokenize', () => {
  it('asked while the form is still opening runs once there is a form', async () => {
    const onTokenize = jest.fn();
    useMock({ onTokenize });
    const host = mockHost();

    mountForm(host, { tokenize: { attempt: 1 } });
    expect(getForm(FORM_TAG)?.instance).toBeUndefined();

    await waitFor(() => expect(host.answerTo(1)).toBeDefined());
    expect(host.answerTo(1)!.result.status).toBe('success');
    expect(onTokenize).toHaveBeenCalledTimes(1);
  });

  it('answers each attempt once, and is not a new form', async () => {
    const onTokenize = jest.fn();
    useMock({ onTokenize });
    const host = mockHost();
    const form = mountForm(host);
    await waitFor(() => expect(getForm(FORM_TAG)?.instance).toBeDefined());
    const before = getForm(FORM_TAG)!.instance;

    await form.send({ tokenize: { attempt: 1 } });
    await waitFor(() => expect(host.answerTo(1)).toBeDefined());
    /* The same props again ask for nothing new. */
    await form.send({ tokenize: { attempt: 1 } });
    await form.send({ tokenize: { attempt: 2 } });
    await waitFor(() => expect(host.answerTo(2)).toBeDefined());

    expect(onTokenize).toHaveBeenCalledTimes(2);
    expect(host.form(FormEvent.TokenizeResult)).toHaveLength(2);
    expect(getForm(FORM_TAG)!.instance).toBe(before);
    expect(host.form(FormEvent.Error)).toHaveLength(0);
  });

  it("hands the vault the request's providerData", async () => {
    const seen: unknown[] = [];
    const base = createMockAdapter({ vaultType: 'vgs' });
    cleanups.push(
      registerAdapter({
        ...base,
        tokenize: (collector, providerData) => {
          seen.push(providerData);
          return base.tokenize(collector, providerData);
        },
      })
    );
    const host = mockHost();
    const form = mountForm(host);
    await waitFor(() => expect(getForm(FORM_TAG)?.instance).toBeDefined());

    await form.send({
      tokenize: { attempt: 1, providerData: { routeId: 'r1' } },
    });
    await waitFor(() => expect(host.answerTo(1)).toBeDefined());
    expect(seen).toEqual([{ routeId: 'r1' }]);
  });
});

describe('hosted payment methods: a form ends when its screen ends', () => {
  it('drops the form, blanks its fields and tells them they take no room', async () => {
    useMock();
    const host = mockHost();
    const form = mountForm(host);
    const number = mountField(host, 'cardNumber');
    await waitFor(() => expect(shows(number, 'cardNumber')).toBe(true));

    fireEvent(number.getByTestId('mock-field-cardNumber'), 'layout', {
      nativeEvent: { layout: { width: 300, height: 47.5 } },
    });
    expect(host.field(FieldEvent.Layout).at(-1)).toMatchObject({
      rootTag: 11,
      payload: { width: 300, height: 48 },
    });

    await act(async () => {
      form.unmount();
    });

    expect(getForm(FORM_TAG)).toBeUndefined();
    expect(shows(number, 'cardNumber')).toBe(false);
    expect(host.field(FieldEvent.Layout).at(-1)).toMatchObject({
      rootTag: 11,
      payload: { height: 0 },
    });
  });

  it('keeps the same form when the host re-sends equal props', async () => {
    useMock();
    const host = mockHost();
    const form = mountForm(host);
    await waitFor(() => expect(getForm(FORM_TAG)?.instance).toBeDefined());
    const before = getForm(FORM_TAG)!.instance;

    await form.send({});

    expect(getForm(FORM_TAG)!.instance).toBe(before);
    expect(host.form(FormEvent.Error)).toHaveLength(0);
  });

  /* Adding a request to the props can change the order its other keys arrive in. */
  it('keeps the same form, and what was typed, when a request reorders the props', async () => {
    const onTokenize = jest.fn();
    useMock({ onTokenize });
    const host = mockHost();
    const props = formProps();
    const view = render(
      <FormSurface props={props} rootTag={FORM_TAG} bridge={host.bridge} />
    );
    await waitFor(() => expect(getForm(FORM_TAG)?.instance).toBeDefined());
    const before = getForm(FORM_TAG)!.instance;

    const reordered = Object.fromEntries([
      ['tokenize', { attempt: 1 }],
      ...Object.entries(props).reverse(),
    ]);
    await act(async () =>
      view.rerender(
        <FormSurface
          props={reordered}
          rootTag={FORM_TAG}
          bridge={host.bridge}
        />
      )
    );
    await waitFor(() => expect(host.answerTo(1)).toBeDefined());

    expect(getForm(FORM_TAG)!.instance).toBe(before);
    expect(host.form(FormEvent.Ready)).toHaveLength(1);
    expect(onTokenize).toHaveBeenCalledTimes(1);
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
    expect(getForm(FORM_TAG)?.instance).toBeUndefined();
  });

  it.each([PROTOCOL_VERSION + 1, PROTOCOL_VERSION - 1])(
    'refuses a host that speaks protocol %d',
    async (protocolVersion) => {
      useMock();
      const host = mockHost();

      mountForm(host, { protocolVersion });
      mountField(host, 'cardNumber', { protocolVersion });

      await waitFor(() => expect(host.form(FormEvent.Error)).toHaveLength(1));
      expect(host.form(FormEvent.Error)[0]).toMatchObject({
        rootTag: FORM_TAG,
      });
      expect(host.form(FormEvent.Error)[0]!.payload.message).toMatch(
        /Update the SDK and its bundle together/
      );
      await waitFor(() => expect(host.field(FieldEvent.Error)).toHaveLength(1));
      expect(host.field(FieldEvent.Error)[0]).toMatchObject({ rootTag: 11 });
    }
  );

  it('reports a field it cannot make to that field', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);

    mountField(host, 'cardNumber', { elementType: 'cardPin' });
    mountField(host, 'cardCvc', { formTag: undefined });

    await waitFor(() => expect(host.field(FieldEvent.Error)).toHaveLength(2));
    expect(host.field(FieldEvent.Error).map((e) => e.rootTag)).toEqual([
      11, 31,
    ]);
    expect(host.form(FormEvent.Error)).toHaveLength(0);
  });
});

describe('hosted payment methods: field options sent again', () => {
  it('changes a running field', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    const number = mountField(host, 'cardNumber', {
      placeholder: 'Card number',
      label: 'Number',
      options: { cardBrandIcon: 'hidden' },
    });
    await waitFor(() => expect(shows(number, 'cardNumber')).toBe(true));

    await number.send({
      placeholder: '1234 1234 1234 1234',
      label: 'Number',
      options: { cardBrandIcon: 'hidden' },
    });
    expect(forwardedOf(number, 'cardNumber')).toMatchObject({
      placeholder: '1234 1234 1234 1234',
      label: 'Number',
      cardBrandIcon: 'hidden',
    });
  });

  it('gives a CVC field its saved card', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    const cvc = mountField(host, 'cardCvc', { cvcIcon: 'hidden' });
    await waitFor(() => expect(shows(cvc, 'cardCvc')).toBe(true));
    expect(
      cvc.getByTestId('mock-field-cardCvc').props.accessibilityLabel
    ).toBeUndefined();

    await cvc.send({
      cvcIcon: 'hidden',
      options: {
        savedCard: {
          paymentMethodToken: 'token_1',
          paymentMethodData: { card: { cardNetwork: 'Visa' } },
        },
      },
    });
    expect(cvc.getByTestId('mock-field-cardCvc').props.accessibilityLabel).toBe(
      'saved:token_1:Visa'
    );
    expect(cvc.getByTestId('mock-field-cardCvc').props.accessibilityHint).toBe(
      'hidden'
    );
  });
});

/* The docs: a type added twice makes tokenize return incomplete_field_set. When
   the app then removes one of the two, the other is the form's field again. */
describe('hosted payment methods: two fields of one type', () => {
  it.each(['newer', 'older'] as const)(
    'keeps the one that stays when the %s one goes',
    async (goes) => {
      const onFieldCommand = jest.fn();
      useMock({ onFieldCommand });
      const host = mockHost();
      mountForm(host);
      const older = mountField(host, 'cardCvc');
      const newer = mountField(host, 'cardCvc', {}, ROOT_TAG.cardCvc + 1);
      await waitFor(() => expect(shows(older, 'cardCvc')).toBe(true));
      await waitFor(() => expect(shows(newer, 'cardCvc')).toBe(true));

      await act(async () => (goes === 'newer' ? newer : older).unmount());

      expect(
        coreOf(getForm(FORM_TAG)!.instance!)!.mounted.cardCvc
      ).toBeDefined();
      /* A request goes to a field's own root, so the one that stays takes it. */
      await (goes === 'newer' ? older : newer).send({ focus: { attempt: 1 } });
      expect(onFieldCommand.mock.calls).toEqual([['cardCvc', 'focus']]);
    }
  );

  it('forgets the type once its last field goes', async () => {
    useMock();
    const host = mockHost();
    mountForm(host);
    const older = mountField(host, 'cardCvc');
    const newer = mountField(host, 'cardCvc', {}, ROOT_TAG.cardCvc + 1);
    await waitFor(() => expect(shows(newer, 'cardCvc')).toBe(true));

    await act(async () => {
      newer.unmount();
      older.unmount();
    });

    expect(
      coreOf(getForm(FORM_TAG)!.instance!)!.mounted.cardCvc
    ).toBeUndefined();
  });
});
