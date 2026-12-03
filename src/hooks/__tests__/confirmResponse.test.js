import { describe, it, expect, jest, beforeEach } from '@jest/globals';

/*
 * The confirm helper (AllPaymentHelperHooks.RedirectionHooks) decides from the /confirm response
 * whether the payment's outcome is settled. Run through its real decoder, with the network
 * answered here.
 */
jest.mock('../../utility/logics/APIUtils.bs.js', () => ({ fetchApiWrapper: jest.fn() }));
jest.mock('../LoggerHook.bs.js', () => ({ useApiLogWrapper: () => () => {} }));

const APIUtils = require('../../utility/logics/APIUtils.bs.js');
const { RedirectionHooks } = require('../AllPaymentHelperHooks.bs.js');

const confirmWith = async (response, { reconcile = true } = {}) => {
  APIUtils.fetchApiWrapper.mockResolvedValue(response);
  const handleApiRes = jest.fn();
  const onUnsettled = jest.fn();
  const errorCallback = jest.fn();
  await RedirectionHooks.useRedirectionHelperHook()(
    '{}',
    errorCallback,
    handleApiRes,
    {},
    'https://example.test/payments/pay_1/confirm',
    reconcile ? onUnsettled : undefined
  );
  return { handleApiRes, onUnsettled, errorCallback };
};

beforeEach(() => jest.clearAllMocks());

describe('the /confirm response, for a caller that reconciles', () => {
  it.each([
    ['no response at all', null],
    ["a proxy's error body", { message: 'upstream timeout' }],
    ['an empty 200', {}],
    [
      'IR_16, a repeat confirm of a payment that already succeeded',
      { error: { type: 'invalid_request', code: 'IR_16', message: 'This payment has already been succeeded' } },
    ],
    ['a coded server error', { error: { type: 'api', code: 'HE_00', message: 'Something went wrong' } }],
    ['a coded validation error', { error: { type: 'invalid_request', code: 'IR_05', message: 'Bad card' } }],
  ])('reconciles %s: it carries no payment status', async (_, response) => {
    const { handleApiRes, onUnsettled } = await confirmWith(response);
    expect(onUnsettled).toHaveBeenCalledTimes(1);
    expect(handleApiRes).not.toHaveBeenCalled();
  });

  it('hands the error it carried to the reconciliation', async () => {
    const { onUnsettled } = await confirmWith({
      error: { type: 'invalid_request', code: 'IR_16', message: 'Already succeeded' },
    });
    expect(onUnsettled.mock.calls[0][0]).toMatchObject({ code: 'IR_16', message: 'Already succeeded' });
  });

  it.each([
    ['a decline', { status: 'failed', error_code: 'IR_19', error_message: 'Declined' }],
    ['a success', { status: 'succeeded' }],
    ['a 3DS step', { status: 'requires_customer_action', next_action: { type: 'redirect_to_url' } }],
  ])('handles %s, which carries the payment status, as before', async (_, response) => {
    const { handleApiRes, onUnsettled } = await confirmWith(response);
    expect(onUnsettled).not.toHaveBeenCalled();
    expect(handleApiRes).toHaveBeenCalledTimes(1);
  });
});

describe('the /confirm response, for a caller that does not reconcile (the sheets)', () => {
  it('handles a response without a payment status as before', async () => {
    const { handleApiRes } = await confirmWith({ message: 'upstream timeout' }, { reconcile: false });
    expect(handleApiRes).toHaveBeenCalledTimes(1);
  });
});
