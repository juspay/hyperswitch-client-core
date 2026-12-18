open SdkTypes

let useNotifyWidgetResult = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)

  (error: PaymentConfirmTypes.error) => {
    switch nativeProp.sdkState {
    | PaymentSheet
    | ButtonSheet
    | TabSheet
    | WidgetPaymentSheet
    | WidgetButtonSheet
    | WidgetTabSheet
    | HostedCheckout
    | CardWidget
    | ExpressCheckoutWidget =>
      HyperModule.notifyWidgetPaymentResult(nativeProp.rootTag, error->HyperModule.resStatusPayload)
    | _ => ()
    }
  }
}

let useNotifyValidationFailure = () => {
  let notify = useNotifyWidgetResult()
  () => notify(PaymentConfirmTypes.formValidationError)
}

let useNotifyNotReady = () => {
  let notify = useNotifyWidgetResult()
  () => notify(PaymentConfirmTypes.widgetNotReadyError)
}

let useWidgetActions = (~confirmButtonData: GlobalConfirmButton.confirmButtonData) => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let notifyNotReady = useNotifyNotReady()
  let notify = useNotifyWidgetResult()
  let logger = LoggerHook.useLoggerHook()
  let logConfirmTriggered = () =>
    logger(
      ~logType=INFO,
      ~value=LoggerUtils.getConfirmTriggeredLogValue(
        ~source=Merchant,
        ~paymentMethodType=confirmButtonData.payment_method_type,
      ),
      ~category=USER_EVENT,
      ~eventName=PAYMENT_CONFIRM_TRIGGERED,
      ~paymentMethod=confirmButtonData.payment_method_type,
      (),
    )

  let attempt = nativeProp.widgetConfirm->Option.map(c => c.attempt)->Option.getOr(-1)
  let credentialsKey = PaymentUtils.getSessionCredentialsKey(nativeProp)
  let handled = React.useRef(-1)
  // The attempt that was held back for a render, and the state that brings that render about.
  let held = React.useRef(-1)
  let (heldRender, setHeldRender) = React.useState(_ => 0)
  React.useEffect4(() => {
    if attempt >= 0 && handled.current !== attempt {
      switch nativeProp.sdkState {
      | WidgetPaymentSheet | WidgetTabSheet | WidgetButtonSheet =>
        switch confirmButtonData.credentialsKey {
        | Some(key) if key === credentialsKey =>
          handled.current = attempt
          logConfirmTriggered()
          PaymentUtils.isIntentCurrent(nativeProp)
            ? confirmButtonData.handlePress()
            : notify(PaymentConfirmTypes.updateInProgressError)
        | Some(_) if held.current !== attempt =>
          held.current = attempt
          setHeldRender(render => render + 1)
        | Some(_) | None =>
          handled.current = attempt
          logConfirmTriggered()
          notifyNotReady()
        }
      | _ => handled.current = attempt
      }
    }
    None
  }, (attempt, credentialsKey, confirmButtonData, heldRender))
}
