open PaymentConfirmTypes

let useHandleSuccessFailure = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let {exit} = HyperModule.useExitPaymentsheet()
  let exitCard = HyperModule.useExitCard()
  let exitWidget = HyperModule.useExitWidget()
  (~apiResStatus: error, ~closeSDK=true, ~reset=true, ()) => {
    switch nativeProp.sdkState {
    | PaymentSheet
    | TabSheet
    | ButtonSheet
    | HostedCheckout =>
      if closeSDK {
        exit(apiResStatus, reset)
      }
    | CardWidget => exitCard(apiResStatus)
    | WidgetPaymentSheet | WidgetTabSheet | WidgetButtonSheet =>
      if closeSDK {
        exit(apiResStatus, reset)
      } else {
        HyperModule.notifyWidgetPaymentResult(
          nativeProp.rootTag,
          {...apiResStatus, status: "failed"}->HyperModule.resStatusPayload,
        )
      }
    | CustomWidget(str) =>
      exitWidget(apiResStatus, str->SdkTypes.widgetToStrMapper->String.toLowerCase)
    | ExpressCheckoutWidget => exitWidget(apiResStatus, "expressCheckout")
    | _ =>
      // PMM states live on `pmmState` (their `sdkState` parses to NoView).
      switch nativeProp.pmmState {
      | Some(_) =>
        if closeSDK {
          exit(apiResStatus, reset)
        }
      | None => ()
      }
    }
  }
}
