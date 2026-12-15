open PaymentConfirmTypes
module BrowserRedirectionHooks = {
  let useBrowserRedirectionSuccessHook = () => {
    (~s: ApiClient.response<PaymentConfirmTypes.intent>, ~errorCallback, ~responseCallback) => {
      switch s->ApiPayments.statusOf {
      | None =>
        errorCallback(~errorMessage=PaymentConfirmTypes.defaultConfirmError, ~closeSDK=true, ())
      | Some(status) =>
        switch status {
        | "succeeded" =>
          responseCallback(
            ~paymentStatus=LoadingContext.PaymentSuccess,
            ~status={status, message: "", code: "", type_: ""},
          )
        | "processing"
        | "requires_capture"
        | "requires_confirmation"
        | "cancelled"
        | "requires_merchant_action" =>
          responseCallback(
            ~paymentStatus=LoadingContext.ProcessingPayments,
            ~status={status, message: "", code: "", type_: ""},
          )
        | _ =>
          errorCallback(
            ~errorMessage={status, message: "", type_: "", code: ""},
            ~closeSDK={true},
            (),
          )
        }
      }
    }
  }

  let useBrowserRedirectionCancelHook = () => {
    (~errorCallback, ~responseCallback, ~paymentMethod: option<string>) => {
      if paymentMethod->Option.getOr("") == "ach" {
        responseCallback(
          ~paymentStatus=LoadingContext.ProcessingPayments,
          ~status={
            message: "",
            code: "",
            type_: "",
            status: "Pending",
          },
        )
      } else {
        errorCallback(
          ~errorMessage={status: "cancelled", message: "", type_: "", code: ""},
          ~closeSDK={true},
          (),
        )
      }
    }
  }

  let useBrowserRedirectionFailedHook = () => {
    (~errorCallback) => {
      errorCallback(
        ~errorMessage={status: "failed", message: "", type_: "", code: ""},
        ~closeSDK={true},
        (),
      )
    }
  }
}

module RedirectionHooks = {
  let useRedirectionHelperHook = () => {
    let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
    let config = ApiConfigHook.useApiConfig()
    async (
      ~body,
      ~errorCallback,
      ~handleApiRes: (
        ~status: string,
        ~reUri: string,
        ~error: PaymentConfirmTypes.error,
        ~nextAction: PaymentConfirmTypes.nextAction=?,
      ) => unit,
      ~publishableKey,
    ) => {
      try {
        let response = await ApiPayments.confirm(
          {...config, publishableKey},
          ~paymentId=nativeProp.paymentSessionConfig.paymentId,
          ~body,
        )
        let {nextAction, status, error} = response->ApiPayments.toIntent
        handleApiRes(~status, ~reUri=nextAction.redirectToUrl, ~error, ~nextAction)
      } catch {
      | _ => errorCallback(~errorMessage=defaultConfirmError, ~closeSDK=false, ())
      }
    }
  }
}
