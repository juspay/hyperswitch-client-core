open SdkTypes

let sendLogs = async (logFile, customLogUrl) => {
  switch customLogUrl {
  | Some(uri) =>
    if WebKit.platform != #next {
      let data = logFile->LoggerUtils.logFileToObj->JSON.stringify
      ApiLogs.send(~uri, ~body=data, ~headers=Dict.make(), ~platformHeader=WebKit.platformString)
    }
  | None => ()
  }
}

let logWrapper = (
  ~logType: LoggerTypes.logType,
  ~eventName: LoggerTypes.eventName,
  ~url: string,
  ~statusCode: string,
  ~apiLogType: option<LoggerTypes.apiLogType>,
  ~category,
  ~data: JSON.t,
  ~paymentMethod: option<string>,
  ~paymentExperience: option<string>,
  ~publishableKey: string,
  ~paymentId: string,
  ~timestamp,
  ~latency,
  ~customLogUrl,
  ~version,
  ~sessionId="",
  ~value as eventValue=?,
  (),
) => {
  let (value, internalMetadata) = switch apiLogType {
  | None => ([], [])
  | Some(Request) => ([("url", url->JSON.Encode.string)], [])
  | Some(Response) => (
      [("url", url->JSON.Encode.string), ("statusCode", statusCode->JSON.Encode.string)],
      [("response", data)],
    )
  | Some(NoResponse) => (
      [
        ("url", url->JSON.Encode.string),
        ("statusCode", "504"->JSON.Encode.string),
        ("response", data),
      ],
      [("response", data)],
    )
  | Some(Err) => (
      [
        ("url", url->JSON.Encode.string),
        ("statusCode", statusCode->JSON.Encode.string),
        ("response", data),
      ],
      [("response", data)],
    )
  }
  let logFile: LoggerTypes.logFile = {
    logType,
    timestamp: timestamp->Float.toString,
    sessionId,
    version,
    codePushVersion: VersionInfo.version,
    clientCoreVersion: VersionInfo.version,
    component: MOBILE,
    value: switch eventValue {
    | Some(eventValue) => eventValue
    | None => value->Dict.fromArray->JSON.Encode.object->JSON.stringify
    },
    internalMetadata: internalMetadata->Dict.fromArray->JSON.Encode.object->JSON.stringify,
    category,
    paymentId,
    merchantId: publishableKey,
    platform: ReactNative.Platform.os->JSON.stringifyAny->Option.getOr("headless"),
    userAgent: "userAgent",
    eventName,
    firstEvent: true,
    source: Headless->sdkStateToStrMapper,
    paymentMethod: paymentMethod->Option.getOr(""),
    ?paymentExperience,
    latency: latency->Float.toString,
  }
  sendLogs(logFile, customLogUrl)->ignore
}

let apiLogWrapper = (
  ~nativeProp,
  ~uri,
  ~paymentId,
  ~eventName,
  ~data=JSON.Encode.null,
  ~logType: LoggerTypes.logType=INFO,
  ~statusCode="",
  ~apiLogType=Some(LoggerTypes.Request),
) => {
  let initTimestamp = Date.now()
  logWrapper(
    ~logType,
    ~eventName,
    ~url=uri,
    ~customLogUrl=GlobalHooks.getLoggingUrl(
      ~customEndpoints=nativeProp.hyperswitchConfig.customEndpoints->Option.getOr(
        SdkTypes.defaultCustomEndpointsConfig,
      ),
      ~environment=nativeProp.hyperswitchConfig.environment,
    ),
    ~category=API,
    ~statusCode,
    ~apiLogType,
    ~data,
    ~publishableKey=nativeProp.hyperswitchConfig.publishableKey,
    ~paymentId,
    ~paymentMethod=None,
    ~paymentExperience=None,
    ~timestamp=initTimestamp,
    ~latency=0.,
    ~version=nativeProp.sdkParams.sdkVersion,
    ~sessionId=nativeProp.sdkParams.sessionId,
    (),
  )
}

let eventLogWrapper = (~nativeProp, ~eventName, ~value, ~paymentMethod=None) =>
  logWrapper(
    ~logType=INFO,
    ~eventName,
    ~url="",
    ~customLogUrl=GlobalHooks.getLoggingUrl(
      ~customEndpoints=nativeProp.hyperswitchConfig.customEndpoints->Option.getOr(
        SdkTypes.defaultCustomEndpointsConfig,
      ),
      ~environment=nativeProp.hyperswitchConfig.environment,
    ),
    ~category=USER_EVENT,
    ~statusCode="",
    ~apiLogType=None,
    ~data=JSON.Encode.null,
    ~publishableKey=nativeProp.hyperswitchConfig.publishableKey,
    ~paymentId=nativeProp.paymentSessionConfig.paymentId,
    ~paymentMethod,
    ~paymentExperience=None,
    ~timestamp=Date.now(),
    ~latency=0.,
    ~version=nativeProp.sdkParams.sdkVersion,
    ~sessionId=nativeProp.sdkParams.sessionId,
    ~value,
    (),
  )

let getBaseUrl = nativeProp => {
  GlobalHooks.getUrl(
    ~customEndpoints=nativeProp.hyperswitchConfig.customEndpoints,
    ~urlType=#backend,
    ~environment=nativeProp.hyperswitchConfig.environment,
  )
}

let apiConfig = (nativeProp: SdkTypes.nativeProp, ~sdkAuthorization=?): ApiClient.config => {
  let paymentId = nativeProp.paymentSessionConfig.paymentId
  {
    baseUrl: getBaseUrl(nativeProp),
    publishableKey: nativeProp.hyperswitchConfig.publishableKey,
    sdkAuthorization: sdkAuthorization->Option.orElse(
      nativeProp.paymentSessionConfig.sdkAuthorization,
    ),
    appId: nativeProp.sdkParams.appId,
    platformHeader: WebKit.platformString,
    logger: Some(
      (event, ~url, phase) =>
        switch ApiConfigHook.loggerEventName(event) {
        | None => ()
        | Some(eventName) =>
          switch phase {
          | ApiClient.Request =>
            switch LoggerTypes.getApiInitEvent(eventName) {
            | Some(CONFIRM_CALL_INIT) =>
              apiLogWrapper(~eventName=PAYMENT_ATTEMPT, ~uri=url, ~paymentId, ~nativeProp)
            | Some(initEventName) =>
              apiLogWrapper(~eventName=initEventName, ~uri=url, ~paymentId, ~nativeProp)
            | None => ()
            }
          | ApiClient.Response(_) =>
            apiLogWrapper(~eventName, ~uri=url, ~paymentId, ~nativeProp, ~logType=INFO)
          | ApiClient.Err({statusCode}) =>
            apiLogWrapper(
              ~eventName,
              ~uri=url,
              ~paymentId,
              ~nativeProp,
              ~logType=ERROR,
              ~statusCode,
            )
          | ApiClient.NoResponse({error}) =>
            apiLogWrapper(
              ~eventName,
              ~uri=url,
              ~paymentId,
              ~nativeProp,
              ~logType=ERROR,
              ~statusCode="504",
              ~data=error,
              ~apiLogType=Some(NoResponse),
            )
          }
        },
    ),
  }
}

let fetchClientData = (nativeProp: SdkTypes.nativeProp) =>
  ApiPayments.clientList(
    apiConfig(nativeProp),
    ~paymentId=nativeProp.paymentSessionConfig.paymentId,
    ~clientSecret=nativeProp.paymentSessionConfig.clientSecret,
  )

let sessionAPICall = (nativeProp: SdkTypes.nativeProp) =>
  ApiPayments.sessionTokens(
    apiConfig(nativeProp),
    ~paymentId=nativeProp.paymentSessionConfig.paymentId,
    ~clientSecret=nativeProp.paymentSessionConfig.clientSecret,
  )

let sdkConfigAPICall = (nativeProp: SdkTypes.nativeProp) => {
  let clientSecret = switch nativeProp.paymentSessionConfig.sdkAuthorization {
  | Some(auth) =>
    Utils.getSdkAuthorizationData(auth).clientSecret->Option.getOr(
      nativeProp.paymentSessionConfig.clientSecret,
    )
  | None => nativeProp.paymentSessionConfig.clientSecret
  }
  /* Same mapping the sheet and updateIntent use, so prefetch and live paths request the
   same resource. */
  ApiPayments.sdkConfig(apiConfig(nativeProp), ~platformGroup=WebKit.platformGroup, ~clientSecret)
}

let confirmAPICall = (nativeProp: SdkTypes.nativeProp, body, sdkAuthorization) => {
  let paymentId =
    sdkAuthorization
    ->Option.map(auth => Utils.getSdkAuthorizationData(auth).paymentId)
    ->Option.getOr(None)
    ->Option.getOr(nativeProp.paymentSessionConfig.paymentId)
  ApiPayments.confirm(apiConfig(nativeProp, ~sdkAuthorization?), ~paymentId, ~body)
}

let retrieveAPICall = (nativeProp: SdkTypes.nativeProp) =>
  ApiPayments.retrieve(
    apiConfig(nativeProp),
    ~paymentId=nativeProp.paymentSessionConfig.paymentId,
    ~clientSecret=nativeProp.paymentSessionConfig.clientSecret,
    ~forceSync=true,
  )

let errorOnApiCalls = (inputKey: ErrorUtils.errorKey, ~dynamicStr="") => {
  let (type_, str) = switch inputKey {
  | INVALID_PK(var) => var
  | DEPRECATED_LOADSTRIPE(var) => var
  | REQUIRED_PARAMETER(var) => var
  | UNKNOWN_KEY(var) => var
  | UNKNOWN_VALUE(var) => var
  | TYPE_BOOL_ERROR(var) => var
  | TYPE_STRING_ERROR(var) => var
  | INVALID_FORMAT(var) => var
  | USED_CL(var) => var
  | INVALID_CL(var) => var
  | NO_DATA(var) => var
  | NO_PML_DATA(var) => var
  }
  switch (type_, str) {
  | (Error, Static(string)) =>
    let error: PaymentConfirmTypes.error = {
      message: string,
      code: "no_data",
      type_: "no_data",
      status: "failed",
    }
    error
  | (Warning, Static(string)) => {
      message: string,
      code: "no_data",
      type_: "no_data",
      status: "failed",
    }
  | (Error, Dynamic(fn)) => {
      message: fn(dynamicStr),
      code: "no_data",
      type_: "no_data",
      status: "failed",
    }
  | (Warning, Dynamic(fn)) => {
      message: fn(dynamicStr),
      code: "no_data",
      type_: "no_data",
      status: "failed",
    }
  }
}

let getDefaultError = errorOnApiCalls(ErrorUtils.errorWarning.noData)

let getErrorFromResponse = data => {
  switch data {
  | Some(data) =>
    let dict = data->Utils.getDictFromJson
    let errorDict =
      Dict.get(dict, "error")
      ->Option.getOr(JSON.Encode.null)
      ->JSON.Decode.object
      ->Option.getOr(Dict.make())
    let error: PaymentConfirmTypes.error = {
      message: Utils.getString(
        errorDict,
        "message",
        Utils.getString(
          dict,
          "error_message",
          Utils.getString(dict, "error", getDefaultError.message->Option.getOr("")),
        ),
      ),
      code: Utils.getString(
        errorDict,
        "code",
        Utils.getString(dict, "error_code", getDefaultError.code->Option.getOr("")),
      ),
      type_: Utils.getString(
        errorDict,
        "type",
        Utils.getString(dict, "type", getDefaultError.type_->Option.getOr("")),
      ),
      status: Utils.getString(dict, "status", getDefaultError.status->Option.getOr("")),
    }
    error
  | None => getDefaultError
  }
}

let getBrowserInfo = (nativeProp: SdkTypes.nativeProp) => {
  let browserInfo: PaymentConfirmTypes.online = {
    user_agent: Utils.resolveUserAgent(~userAgent=nativeProp.sdkParams.userAgent),
    accept_header: "text\/html,application\/xhtml+xml,application\/xml;q=0.9,image\/webp,image\/apng,*\/*;q=0.8",
    language: LocaleDataType.localeTypeToString(nativeProp.configuration.locale),
    color_depth: 32,
    time_zone: Date.make()->Date.getTimezoneOffset,
    java_enabled: true,
    java_script_enabled: true,
    device_model: ?nativeProp.sdkParams.device_model,
    os_type: ?nativeProp.sdkParams.os_type,
    os_version: ?nativeProp.sdkParams.os_version,
  }
  browserInfo->Utils.getJsonObjectFromRecord
}

let generateWalletConfirmBody = (
  ~nativeProp,
  ~data: ClientResponseType.customerPaymentMethod,
  ~payment_method_data,
  ~payment_type_str=?,
) => {
  let baseArr = [
    ("payment_method", "wallet"->JSON.Encode.string),
    ("payment_method_type", data.payment_method_type->JSON.Encode.string),
    ("payment_method_data", payment_method_data),
    ("setup_future_usage", "off_session"->JSON.Encode.string),
    ("payment_type", payment_type_str->Option.map(JSON.Encode.string)->Option.getOr(JSON.Null)),
    (
      "customer_acceptance",
      [
        ("acceptance_type", "online"->JSON.Encode.string),
        ("accepted_at", Date.now()->Date.fromTime->Date.toISOString->JSON.Encode.string),
        (
          "online",
          [("user_agent", nativeProp.sdkParams.userAgent->Option.getOr("")->JSON.Encode.string)]
          ->Dict.fromArray
          ->JSON.Encode.object,
        ),
      ]
      ->Dict.fromArray
      ->JSON.Encode.object,
    ),
    ("browser_info", getBrowserInfo(nativeProp)),
  ]
  Utils.getCustomReturnAppUrl(~appId=nativeProp.sdkParams.appId)
  ->Option.map(url => baseArr->Array.push(("return_url", url->JSON.Encode.string)))
  ->Option.getOr()
  let bodyArr = switch nativeProp.paymentSessionConfig.sdkAuthorization->Utils.getNonEmptyOption {
  | Some(_) => baseArr
  | None =>
    baseArr->Array.concat([
      ("client_secret", nativeProp.paymentSessionConfig.clientSecret->JSON.Encode.string),
    ])
  }
  bodyArr
  ->Dict.fromArray
  ->JSON.Encode.object
  ->JSON.stringify
}
