import {
  describe,
  it,
  expect,
  afterEach,
  beforeEach,
  jest,
} from '@jest/globals';
import { render, waitFor } from '@testing-library/react-native';

import { createMockAdapter } from '../../__fixtures__/mockAdapter';
import type { ProviderAdapter } from '../../core/ProviderAdapter';
import { registerAdapter } from '../../providers/registry';
import type { HostBridge } from '../bridge';
import { FieldRoot, FormRoot, SurfaceBoundary } from '../SurfaceBoundary';
import {
  FieldEvent,
  FormEvent,
  PROTOCOL_VERSION,
  SURFACE_TYPE_FIELD,
  SURFACE_TYPE_FORM,
} from '../protocol';

const FORM_ID = 'form-boundary';
/* What a broken render could quote; it must not reach the host. */
const SECRET = '4242424242424242';

const cleanups: Array<() => void> = [];
beforeEach(() => {
  /* React reports a caught render error with console.error. */
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  cleanups.push(() => spy.mockRestore());
});
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function bridgeLog() {
  const events: Array<{
    kind: 'field' | 'form';
    rootTag: number;
    event: string;
    payload: any;
  }> = [];
  const bridge: HostBridge = {
    emitField: (rootTag, event, payload) =>
      void events.push({ kind: 'field', rootTag, event, payload }),
    emitForm: (rootTag, event, payload) =>
      void events.push({ kind: 'form', rootTag, event, payload }),
    onCommand: () => () => {},
  };
  return { bridge, events };
}

const formProps = {
  type: SURFACE_TYPE_FORM,
  protocolVersion: PROTOCOL_VERSION,
  formId: FORM_ID,
  hyper: { publishableKey: 'pk_snd_1' },
  vaultDetails: { vaultType: 'vgs', vaultData: {} },
};

describe('a Payment Methods root that fails to render', () => {
  it('reports PM_FIELD_ERROR for a field, with a fixed message, and shows nothing', async () => {
    const base = createMockAdapter({ vaultType: 'vgs' });
    const adapter: ProviderAdapter = {
      ...base,
      Field: () => {
        throw new Error(`cannot draw ${SECRET}`);
      },
    };
    cleanups.push(registerAdapter(adapter));
    const { bridge, events } = bridgeLog();

    render(<FormRoot props={formProps} rootTag={3} bridge={bridge} />);
    const field = render(
      <FieldRoot
        props={{
          type: SURFACE_TYPE_FIELD,
          protocolVersion: PROTOCOL_VERSION,
          formId: FORM_ID,
          elementType: 'cardNumber',
        }}
        rootTag={9}
        bridge={bridge}
      />
    );

    await waitFor(() =>
      expect(events).toContainEqual({
        kind: 'field',
        rootTag: 9,
        event: FieldEvent.Error,
        payload: { message: 'The card field could not be shown.' },
      })
    );
    expect(field.toJSON()).toBeNull();
    expect(JSON.stringify(events)).not.toContain(SECRET);
    /* The form itself keeps running. */
    expect(events.some((e) => e.event === FormEvent.Error)).toBe(false);
  });

  it('reports PM_FORM_ERROR for a form, with a fixed message', async () => {
    const base = createMockAdapter({ vaultType: 'vgs' });
    const adapter: ProviderAdapter = {
      ...base,
      DetachedHost: () => {
        throw new Error(`cannot start ${SECRET}`);
      },
    };
    cleanups.push(registerAdapter(adapter));
    const { bridge, events } = bridgeLog();

    render(<FormRoot props={formProps} rootTag={3} bridge={bridge} />);

    await waitFor(() =>
      expect(events).toContainEqual({
        kind: 'form',
        rootTag: 3,
        event: FormEvent.Error,
        payload: { message: 'The card form could not be shown.' },
      })
    );
    expect(JSON.stringify(events)).not.toContain(SECRET);
  });

  it('does not let a report that fails become an uncaught error', () => {
    const Broken = () => {
      throw new Error(`cannot draw ${SECRET}`);
    };
    const onError = jest.fn(() => {
      throw new Error('the native owner is gone');
    });

    const root = render(
      <SurfaceBoundary onError={onError}>
        <Broken />
      </SurfaceBoundary>
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(root.toJSON()).toBeNull();
  });

  it('changes nothing for a root that renders', async () => {
    cleanups.push(registerAdapter(createMockAdapter({ vaultType: 'vgs' })));
    const { bridge, events } = bridgeLog();

    render(<FormRoot props={formProps} rootTag={3} bridge={bridge} />);
    render(
      <FieldRoot
        props={{
          type: SURFACE_TYPE_FIELD,
          protocolVersion: PROTOCOL_VERSION,
          formId: FORM_ID,
          elementType: 'cardNumber',
        }}
        rootTag={9}
        bridge={bridge}
      />
    );

    await waitFor(() =>
      expect(events.some((e) => e.event === FormEvent.Ready)).toBe(true)
    );
    expect(
      events.some(
        (e) => e.event === FieldEvent.Error || e.event === FormEvent.Error
      )
    ).toBe(false);
  });
});
