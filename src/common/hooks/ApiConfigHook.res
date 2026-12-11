let loggerEventName = (event: ApiEvent.t): option<LoggerTypes.eventName> =>
  switch event {
  | Retrieve => Some(RETRIEVE_CALL)
  | ClientList => Some(CLIENT_LIST_CALL)
  | Sessions => Some(SESSIONS_CALL)
  | SdkConfig => Some(CONFIG_CALL)
  | PostSessionTokens => Some(POST_SESSION_TOKENS_CALL)
  | Confirm => Some(CONFIRM_CALL)
  | PaymentMethodSessionList => Some(SESSIONS_CALL)
  | DeletePaymentMethod => Some(DELETE_PAYMENT_METHODS_CALL)
  | UpdatePaymentMethod => Some(UPDATE_PAYMENT_METHOD_CALL)
  | PollStatus => Some(POLL_STATUS_CALL)
  | Authentication => Some(AUTHENTICATION_CALL)
  | Authorize => Some(AUTHORIZE_CALL)
  | Eligibility => None
  }

let useApiLogger = (): ApiClient.logger => {
  let apiLogWrapper = LoggerHook.useApiLogWrapper()
  (event, ~url, phase) =>
    switch loggerEventName(event) {
    | None => ()
    | Some(eventName) =>
      switch phase {
      | ApiClient.Request =>
        switch LoggerTypes.getApiInitEvent(eventName) {
        | Some(initEventName) =>
          apiLogWrapper(
            ~logType=INFO,
            ~eventName=initEventName,
            ~url,
            ~statusCode="",
            ~apiLogType=LoggerTypes.Request,
            ~data=JSON.Encode.null,
            (),
          )
        | None => ()
        }
      | ApiClient.Response({statusCode, _}) =>
        apiLogWrapper(
          ~logType=INFO,
          ~eventName,
          ~url,
          ~statusCode,
          ~apiLogType=LoggerTypes.Response,
          ~data=JSON.Encode.null,
          (),
        )
      | ApiClient.Err({statusCode, body}) =>
        apiLogWrapper(
          ~logType=ERROR,
          ~eventName,
          ~url,
          ~statusCode,
          ~apiLogType=LoggerTypes.Err,
          ~data=[
            ("url", url->JSON.Encode.string),
            ("statusCode", statusCode->JSON.Encode.string),
            ("response", body),
          ]
          ->Dict.fromArray
          ->JSON.Encode.object,
          (),
        )
      | ApiClient.NoResponse({error}) =>
        apiLogWrapper(
          ~logType=ERROR,
          ~eventName,
          ~url,
          ~statusCode="504",
          ~apiLogType=LoggerTypes.NoResponse,
          ~data=error,
          (),
        )
      }
    }
}

let useApiConfig = (): ApiClient.config => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let logger = useApiLogger()
  let baseUrl = GlobalHooks.useGetBaseUrl()()
  {
    baseUrl,
    publishableKey: nativeProp.hyperswitchConfig.publishableKey,
    sdkAuthorization: nativeProp.paymentSessionConfig.sdkAuthorization,
    appId: nativeProp.sdkParams.appId,
    platformHeader: WebKit.platformString,
    logger: Some(logger),
  }
}
