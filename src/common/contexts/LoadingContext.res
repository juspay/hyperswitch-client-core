type processingPayments = {showOverlay: bool}
type sdkPaymentState =
  | FillingDetails
  | ProcessingPayments
  | ProcessingPaymentsWithOverlay
  | PaymentSuccess
  | PaymentCancelled

let defaultSetter = (_: sdkPaymentState) => ()
let loadingContext = React.createContext((FillingDetails, defaultSetter))

let latestContext: React.Context.t<React.ref<sdkPaymentState>> = React.createContext({
  React.current: FillingDetails,
})

module Provider = {
  let make = React.Context.provider(loadingContext)
}
module LatestProvider = {
  let make = React.Context.provider(latestContext)
}
@react.component
let make = (~children) => {
  let (state, setState) = React.useState(_ => FillingDetails)
  let latest = React.useRef(FillingDetails)
  let setState = React.useCallback1(val => {
    latest.current = val
    setState(_ => val)
  }, [setState])

  <LatestProvider value=latest>
    <Provider value=(state, setState)> children </Provider>
  </LatestProvider>
}
