include PaymentEventData

let emitToNative = (~rootTag: int, ~eventType: string, ~payload: JSON.t) => {
  HyperModule.emitPaymentEvent(rootTag, eventType, payload)
}

// Lifecycle events (ready/focus/blur) need no subscription; they live in ElementEventsContext.
let emitIfSubscribed = (nativeProp: SdkTypes.nativeProp, eventType, buildPayload) =>
  if shouldEmitEvent(~eventType, ~subscriptionEvents=nativeProp.configuration.subscriptionEvents) {
    emitToNative(
      ~rootTag=nativeProp.rootTag,
      ~eventType=PaymentEventTypes.eventToString(eventType),
      ~payload=buildPayload(),
    )
  }

type emitterFunctions = {
  emitCardInfo: (~info: cardInfo) => unit,
  emitPaymentMethodStatus: (~event: paymentMethodStatusEvent) => unit,
  emitFormStatus: (~event: formStatusEvent) => unit,
  emitPaymentMethodInfoAddress: (~info: paymentMethodInfoAddress) => unit,
  emitCvcStatus: (~event: cvcStatusEvent) => unit,
}

let usePaymentEventEmitter = (): emitterFunctions => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  {
    emitCardInfo: (~info) =>
      emitIfSubscribed(nativeProp, CardDetailsChange, () => cardInfoToJson(info)),
    emitPaymentMethodStatus: (~event) =>
      emitIfSubscribed(nativeProp, PaymentMethodChange, () =>
        paymentMethodStatusEventToJson(
          ~paymentMethod=event.paymentMethod,
          ~paymentMethodType=event.paymentMethodType,
          ~isSavedPaymentMethod=event.isSavedPaymentMethod,
          ~isOneClickWallet=event.isOneClickWallet,
        )
      ),
    emitFormStatus: (~event) =>
      emitIfSubscribed(nativeProp, FormStatusChange, () =>
        formStatusEventToJson(~status=event.status->PaymentEventTypes.formStatusValueFromString)
      ),
    emitPaymentMethodInfoAddress: (~info) =>
      emitIfSubscribed(nativeProp, BillingDetailsChange, () =>
        paymentMethodInfoAddressToJson(
          ~country=info.country,
          ~state=info.state,
          ~postalCode=info.postalCode,
        )
      ),
    emitCvcStatus: (~event) =>
      emitIfSubscribed(nativeProp, CvcStatusChange, () => cvcStatusEventToJson(event)),
  }
}

/* Card details go out only when they differ from what this surface last sent. A hidden
   surface forgets them: another method may report card details meanwhile, so it sends its own
   again when shown. */
let useCardDetailsEmitter = (~isFocused) => {
  let {emitCardInfo} = usePaymentEventEmitter()
  let lastSent = React.useRef(None)
  React.useEffect1(() => {
    if !isFocused {
      lastSent.current = None
    }
    None
  }, [isFocused])
  (info: cardInfo) => {
    let payload = info->cardInfoToJson->JSON.stringify
    if lastSent.current !== Some(payload) {
      lastSent.current = Some(payload)
      emitCardInfo(~info)
    }
  }
}
