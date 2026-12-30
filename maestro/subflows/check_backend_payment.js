// Checks the backend state of the latest intent the mock server created for the active scenario.
// runScript runs on the host, so the server is localhost on both platforms.
//   EXPECT_STATUS   payment status regex, e.g. succeeded, requires_capture, failed
//   EXPECT_LAST4    optional: last 4 digits of the card that must have been charged
//   EXPECT_NETWORK  optional: card network regex, case-insensitive, e.g. visa, mastercard
//   EXPECT_AUTH     authentication type, e.g. three_ds, no_three_ds; default: whatever the active
//                   scenario requested (so a profile default forcing 3DS fails every no-3DS flow);
//                   'any' skips the check. Scenarios that leave it unset (default) are not checked.
//   EXPECT_EXPIRY   optional: card expiry as MM/YY, e.g. 12/30
//   EXPECT_PM_TYPE  optional: payment method type, e.g. credit, klarna
//   EXPECT_AMOUNT   amount in minor units; default 100 (every scenario charges $1.00), 'any' skips the check
//   EXPECT_CURRENCY currency code; default USD, 'any' skips the check
//   EXPECT_ATTEMPTS optional: number of payment attempts the backend recorded, e.g. 1 (no duplicate confirm)
//   EXPECT_BILLING_FIRST_NAME, _LAST_NAME, _LINE1, _CITY, _STATE, _ZIP, _COUNTRY, _EMAIL
//                   optional: the billing detail the payment went with (what the SDK sent at confirm,
//                   else what the intent was created with), compared exactly; email ignoring case
const port = typeof MOCK_PORT === 'undefined' ? '5252' : MOCK_PORT
const res = http.get('http://localhost:' + port + '/scenario/last-payment')
if (res.status !== 200) {
  throw new Error('No backend payment for the active scenario (' + res.status + '): ' + res.body)
}
const payment = json(res.body)
const problems = []
if (typeof EXPECT_STATUS !== 'undefined' && !new RegExp('^(' + EXPECT_STATUS + ')$').test(payment.status)) {
  problems.push('status ' + payment.status + ' does not match ' + EXPECT_STATUS)
}
if (typeof EXPECT_LAST4 !== 'undefined' && payment.cardLast4 !== EXPECT_LAST4) {
  problems.push('card last4 ' + payment.cardLast4 + ' is not ' + EXPECT_LAST4)
}
if (typeof EXPECT_NETWORK !== 'undefined' && !new RegExp('^(' + EXPECT_NETWORK + ')$', 'i').test(String(payment.cardNetwork))) {
  problems.push('card network ' + payment.cardNetwork + ' does not match ' + EXPECT_NETWORK)
}
const expectAuth =
  typeof EXPECT_AUTH === 'undefined' ? payment.requestedAuthenticationType : String(EXPECT_AUTH)
if (expectAuth && expectAuth !== 'any' && payment.authenticationType !== expectAuth) {
  problems.push(
    'authentication type ' + payment.authenticationType + ' is not ' + expectAuth +
      (typeof EXPECT_AUTH === 'undefined' ? ' (requested by the scenario)' : ''),
  )
}
if (typeof EXPECT_EXPIRY !== 'undefined') {
  const month = String(payment.cardExpMonth || '').padStart(2, '0')
  const year = String(payment.cardExpYear || '').slice(-2)
  if (month + '/' + year !== EXPECT_EXPIRY) {
    problems.push('card expiry ' + month + '/' + year + ' is not ' + EXPECT_EXPIRY)
  }
}
if (typeof EXPECT_PM_TYPE !== 'undefined' && payment.paymentMethodType !== EXPECT_PM_TYPE) {
  problems.push('payment method type ' + payment.paymentMethodType + ' is not ' + EXPECT_PM_TYPE)
}
const expectAmount = typeof EXPECT_AMOUNT === 'undefined' ? '100' : String(EXPECT_AMOUNT)
if (expectAmount !== 'any' && String(payment.amount) !== expectAmount) {
  problems.push('amount ' + payment.amount + ' is not ' + expectAmount)
}
const expectCurrency = typeof EXPECT_CURRENCY === 'undefined' ? 'USD' : String(EXPECT_CURRENCY)
if (expectCurrency !== 'any' && payment.currency !== expectCurrency) {
  problems.push('currency ' + payment.currency + ' is not ' + expectCurrency)
}
if (typeof EXPECT_ATTEMPTS !== 'undefined' && String(payment.attemptCount) !== String(EXPECT_ATTEMPTS)) {
  problems.push('attempt count ' + payment.attemptCount + ' is not ' + EXPECT_ATTEMPTS)
}
const billing = payment.billing || {}
const expectBilling = [
  ['firstName', typeof EXPECT_BILLING_FIRST_NAME === 'undefined' ? undefined : EXPECT_BILLING_FIRST_NAME],
  ['lastName', typeof EXPECT_BILLING_LAST_NAME === 'undefined' ? undefined : EXPECT_BILLING_LAST_NAME],
  ['line1', typeof EXPECT_BILLING_LINE1 === 'undefined' ? undefined : EXPECT_BILLING_LINE1],
  ['city', typeof EXPECT_BILLING_CITY === 'undefined' ? undefined : EXPECT_BILLING_CITY],
  ['state', typeof EXPECT_BILLING_STATE === 'undefined' ? undefined : EXPECT_BILLING_STATE],
  ['zip', typeof EXPECT_BILLING_ZIP === 'undefined' ? undefined : EXPECT_BILLING_ZIP],
  ['country', typeof EXPECT_BILLING_COUNTRY === 'undefined' ? undefined : EXPECT_BILLING_COUNTRY],
  ['email', typeof EXPECT_BILLING_EMAIL === 'undefined' ? undefined : EXPECT_BILLING_EMAIL],
]
for (let k = 0; k < expectBilling.length; k++) {
  const field = expectBilling[k][0]
  const expected = expectBilling[k][1]
  // Email is compared ignoring case: on Android the keyboard can capitalise its first letter when the
  // shopper comes from the name field, and email providers treat addresses case-insensitively.
  const actual = field === 'email' && billing[field] != null ? String(billing[field]).toLowerCase() : String(billing[field])
  const wanted = field === 'email' ? String(expected).toLowerCase() : String(expected)
  if (typeof expected !== 'undefined' && actual !== wanted) {
    problems.push('billing ' + field + ' ' + billing[field] + ' is not ' + expected)
  }
}
if (problems.length > 0) {
  throw new Error('Backend payment ' + payment.paymentId + ': ' + problems.join('; ') + ' :: ' + res.body)
}
// Evidence for the CI report: ci-report.js reads this one line from maestro.log (the log itself is never
// uploaded). Only these fields, no ids or keys.
console.log('E2E_PROOF ' + JSON.stringify({
  status: payment.status,
  connector: payment.connector,
  cardNetwork: payment.cardNetwork,
  cardLast4: payment.cardLast4,
  authenticationType: payment.authenticationType,
  amount: payment.amount,
  currency: payment.currency,
}))
output.backendPayment = payment
