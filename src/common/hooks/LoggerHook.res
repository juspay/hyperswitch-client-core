open LoggerTypes
open LoggerUtils

let useCalculateLatency = () => {
  let (events, _setEvents, _) = React.useContext(LoggerContext.loggingContext)
  eventName => {
    let currentTimestamp = Date.now()
    let isRequest = eventName->String.includes("_INIT")
    let latency = switch eventName {
    | "PAYMENT_ATTEMPT" => {
        let appRenderedTimestamp = events->Dict.get("APP_RENDERED")
        switch appRenderedTimestamp {
        | Some(float) => currentTimestamp -. float
        | _ => -1.
        }
      }
    | "RETRIEVE_CALL"
    | "CONFIRM_CALL"
    | "CLIENT_LIST_CALL"
    | "SESSIONS_CALL" => {
        let logRequestTimestamp = events->Dict.get(eventName ++ "_INIT")
        switch (logRequestTimestamp, isRequest) {
        | (Some(_), true) => 0.
        | (Some(float), _) => currentTimestamp -. float
        | _ => 0.
        }
      }
    | _ => 0.
    }
    latency > 0. ? latency->Float.toString : ""
  }
}

let inactiveScreenApiCall = (
  ~paymentId,
  ~publishableKey,
  ~appId,
  ~platform,
  ~session_id,
  ~events,
  ~setEvents,
  ~nativeProp: SdkTypes.nativeProp,
  ~uri,
) => {
  let eventName = INACTIVE_SCREEN
  let updatedEvents = events
  let firstEvent = updatedEvents->Dict.get(eventName->eventToStrMapper)->Option.isNone
  let timestamp = Date.now()
  let logFile = {
    logType: INFO,
    timestamp: timestamp->Float.toString,
    sessionId: session_id,
    version: nativeProp.sdkParams.sdkVersion,
    codePushVersion: VersionInfo.version,
    clientCoreVersion: VersionInfo.version,
    component: MOBILE,
    value: "Inactive Screen",
    internalMetadata: "",
    category: USER_EVENT,
    paymentId,
    merchantId: publishableKey,
    ?appId,
    platform,
    userAgent: nativeProp.sdkParams.userAgent->Option.getOr("userAgent"),
    eventName,
    firstEvent,
    source: nativeProp->SdkTypes.nativePropLogSource,
  }
  sendLogs(logFile, uri, nativeProp.hyperswitchConfig.publishableKey, nativeProp.sdkParams.appId)
  updatedEvents->Dict.set(eventName->eventToStrMapper, timestamp)
  setEvents(updatedEvents)
}
let snooze = (
  ~timer: React.ref<Nullable.t<timeoutId>>,
  ~paymentId,
  ~publishableKey,
  ~appId,
  ~platform,
  ~session_id,
  ~events,
  ~setEvents,
  ~nativeProp,
  ~uri,
) => {
  timer.current = Nullable.make(
    setTimeout(
      () =>
        inactiveScreenApiCall(
          ~paymentId,
          ~publishableKey,
          ~appId,
          ~platform,
          ~session_id,
          ~events,
          ~setEvents,
          ~nativeProp,
          ~uri,
        ),
      2 * 60 * 1000,
    ),
  )
}
let cancel = (timer: React.ref<Nullable.t<timeoutId>>) =>
  Nullable.forEach(timer.current, intervalId => clearTimeout(intervalId))
let useLoggerHook = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let (events, setEvents, timer) = React.useContext(LoggerContext.loggingContext)
  let calculateLatency = useCalculateLatency()
  let getLoggingEndpointHook = GlobalHooks.useGetLoggingUrl()
  (
    ~logType,
    ~value,
    ~category,
    ~paymentMethod=?,
    ~paymentExperience=?,
    ~customerPaymentExperience=?,
    ~internalMetadata=?,
    ~eventName,
    ~latency=?,
    (),
  ) => {
    cancel(timer)
    let updatedEvents = events
    let firstEvent = updatedEvents->Dict.get(eventName->eventToStrMapper)->Option.isNone
    let timestamp = Date.now()
    let latency = switch latency {
    | Some(latency) => latency->Float.toString
    | None => calculateLatency(eventName->eventToStrMapper)
    }
    let uri = getLoggingEndpointHook()
    let logFile = {
      logType,
      timestamp: timestamp->Float.toString,
      sessionId: nativeProp.sdkParams.sessionId,
      version: nativeProp.sdkParams.sdkVersion,
      codePushVersion: VersionInfo.version,
      clientCoreVersion: VersionInfo.version,
      component: MOBILE,
      value,
      internalMetadata: internalMetadata->Option.getOr(""),
      category,
      paymentId: nativeProp.paymentSessionConfig.paymentId,
      merchantId: nativeProp.hyperswitchConfig.publishableKey,
      appId: ?nativeProp.sdkParams.appId,
      platform: WebKit.platformString,
      userAgent: nativeProp.sdkParams.userAgent->Option.getOr("userAgent"),
      eventName,
      firstEvent,
      paymentMethod: paymentMethod->Option.getOr(""),
      paymentExperience: ?switch paymentExperience {
      | Some(payment_experience: array<PaymentExperienceType.paymentExperience>) =>
        payment_experience
        ->Array.get(0)
        ->Option.map(paymentExperience => paymentExperience.payment_experience_type)
      | None =>
        switch customerPaymentExperience {
        | Some(payment_experience: array<PaymentMethodType.payment_experience_type>) =>
          payment_experience
          ->Array.get(0)
          ->Option.map(payment_experience_type =>
            PaymentMethodType.getPaymentExperienceType(payment_experience_type)
          )
        | None => None
        }
      },
      latency,
      source: nativeProp->SdkTypes.nativePropLogSource,
    }
    sendLogs(logFile, uri, nativeProp.hyperswitchConfig.publishableKey, nativeProp.sdkParams.appId)
    updatedEvents->Dict.set(eventName->eventToStrMapper, timestamp)
    setEvents(updatedEvents)
    snooze(
      ~timer,
      ~paymentId=nativeProp.paymentSessionConfig.paymentId,
      ~publishableKey=nativeProp.hyperswitchConfig.publishableKey,
      ~appId=nativeProp.sdkParams.appId,
      ~platform=WebKit.platformString,
      ~session_id=nativeProp.sdkParams.sessionId,
      ~events,
      ~setEvents,
      ~nativeProp,
      ~uri,
    )
  }
}
let useApiLogWrapper = () => {
  let logger = useLoggerHook()
  (
    ~logType,
    ~eventName,
    ~url,
    ~statusCode,
    ~apiLogType,
    ~data,
    ~paymentMethod=?,
    ~paymentExperience=?,
    (),
  ) => {
    let (value, internalMetadata) = switch apiLogType {
    | Request => ([("url", url->JSON.Encode.string)], [])
    | Response => (
        [("url", url->JSON.Encode.string), ("statusCode", statusCode->JSON.Encode.string)],
        [("response", data)],
      )
    | NoResponse => (
        [
          ("url", url->JSON.Encode.string),
          ("statusCode", "504"->JSON.Encode.string),
          ("response", data),
        ],
        [("response", data)],
      )
    | Err => (
        [
          ("url", url->JSON.Encode.string),
          ("statusCode", statusCode->JSON.Encode.string),
          ("response", data),
        ],
        [("response", data)],
      )
    }
    logger(
      ~logType,
      ~value=value->Dict.fromArray->JSON.Encode.object->JSON.stringify,
      ~internalMetadata=internalMetadata->Dict.fromArray->JSON.Encode.object->JSON.stringify,
      ~category=API,
      ~eventName,
      ~paymentMethod?,
      ~paymentExperience?,
      (),
    )
  }
}

let useLogUserInteracted = () => {
  let logger = useLoggerHook()
  let hasLogged = React.useRef(false)
  () =>
    if !hasLogged.current {
      hasLogged.current = true
      logger(
        ~logType=INFO,
        ~value=getUserInteractedLogValue(~event="touchstart"),
        ~category=USER_EVENT,
        ~eventName=USER_INTERACTED,
        (),
      )
    }
}

let useSdkLoadingLog = (~isLoading) => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let logger = useLoggerHook()
  React.useEffect1(() => {
    if isLoading {
      logger(
        ~logType=INFO,
        ~value=getComponentTypeLogValue(~componentType=nativeProp->SdkTypes.nativePropComponentType),
        ~category=USER_EVENT,
        ~eventName=SDK_LOADING,
        (),
      )
    }
    None
  }, [isLoading])
}

let useSdkReadyLog = (~isReady) => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let logger = useLoggerHook()
  let hasLogged = React.useRef(false)
  React.useEffect1(() => {
    if isReady && !hasLogged.current {
      hasLogged.current = true
      logger(
        ~logType=INFO,
        ~value=getComponentTypeLogValue(~componentType=nativeProp->SdkTypes.nativePropComponentType),
        ~category=USER_EVENT,
        ~eventName=SDK_READY,
        (),
      )
    }
    None
  }, [isReady])
}
