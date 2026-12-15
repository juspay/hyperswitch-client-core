import { describe, it, expect, jest, beforeEach } from '@jest/globals';

import { hostBridge } from '../bridge';
import { FieldEvent, FormEvent } from '../protocol';

const mockEmitFieldEvent = jest.fn();
const mockEmitFormEvent = jest.fn();

jest.mock('../NativeHyperPaymentMethods', () => ({
  __esModule: true,
  default: {
    emitFieldEvent: (...args: unknown[]) => mockEmitFieldEvent(...args),
    emitFormEvent: (...args: unknown[]) => mockEmitFormEvent(...args),
  },
}));

beforeEach(() => {
  mockEmitFieldEvent.mockClear();
  mockEmitFormEvent.mockClear();
});

describe('hostBridge', () => {
  it('sends events through its own module, filtered by the wire rules', () => {
    hostBridge.emitField(7, FieldEvent.Change, {
      elementType: 'cardCvc',
      empty: false,
      complete: true,
      valid: true,
      touched: true,
      value: '737',
    });
    expect(mockEmitFieldEvent).toHaveBeenCalledWith(7, 'PM_FIELD_CHANGE', {
      elementType: 'cardCvc',
      empty: false,
      complete: true,
      valid: true,
      touched: true,
    });

    hostBridge.emitForm(5, FormEvent.Error, {
      message: 'nope',
      cause: { number: '4242424242424242' },
    });
    expect(mockEmitFormEvent).toHaveBeenCalledWith(5, 'PM_FORM_ERROR', {
      message: 'nope',
    });
  });

  it("answers a tokenize to the form's own root, naming the attempt", () => {
    const result = {
      status: 'success',
      vaultType: 'vgs',
      data: { tokens: { card_number: 'tok_1' } },
    };
    hostBridge.emitForm(5, FormEvent.TokenizeResult, { attempt: 3, result });
    expect(mockEmitFormEvent).toHaveBeenCalledWith(5, 'PM_TOKENIZE_RESULT', {
      attempt: 3,
      result,
    });
  });
});
