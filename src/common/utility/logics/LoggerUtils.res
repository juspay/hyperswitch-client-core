open LoggerTypes

let eventToStrMapper = (eventName: eventName) => {
  (eventName :> string)
}

let sdkVersionRef = ref(PACKAGE_JSON_NOT_STARTED)
let logFileToObj = logFile => {
  [
    ("timestamp", logFile.timestamp->JSON.Encode.string),
    (
      "log_type",
      switch logFile.logType {
      | DEBUG => "DEBUG"
      | INFO => "INFO"
      | ERROR => "ERROR"
      | WARNING => "WARNING"
      }->JSON.Encode.string,
    ),
    (
      "component",
      switch logFile.component {
      | MOBILE => "MOBILE"
      }->JSON.Encode.string,
    ),
    (
      "category",
      switch logFile.category {
      | API => "API"
      | USER_ERROR => "USER_ERROR"
      | USER_EVENT => "USER_EVENT"
      | MERCHANT_EVENT => "MERCHANT_EVENT"
      }->JSON.Encode.string,
    ),
    ("version", logFile.version->JSON.Encode.string), // repoversion of orca-android
    ("code_push_version", logFile.codePushVersion->JSON.Encode.string), // replace with ota version
    ("client_core_version", logFile.clientCoreVersion->JSON.Encode.string),
    ("value", logFile.value->JSON.Encode.string),
    ("internal_metadata", logFile.internalMetadata->JSON.Encode.string),
    ("session_id", logFile.sessionId->JSON.Encode.string),
    ("merchant_id", logFile.merchantId->JSON.Encode.string),
    ("payment_id", logFile.paymentId->JSON.Encode.string),
    (
      "app_id",
      logFile.appId
      ->Option.getOr(WebKit.platform->JSON.stringifyAny->Option.getOr("defaultAppId"))
      ->JSON.Encode.string,
    ),
    ("platform", logFile.platform->Utils.convertToScreamingSnakeCase->JSON.Encode.string),
    ("user_agent", logFile.userAgent->JSON.Encode.string),
    ("event_name", logFile.eventName->eventToStrMapper->JSON.Encode.string),
    ("first_event", (logFile.firstEvent ? "true" : "false")->JSON.Encode.string),
    (
      "payment_method",
      logFile.paymentMethod
      ->Option.getOr("")
      ->Utils.convertToScreamingSnakeCase
      ->JSON.Encode.string,
    ),
    (
      "payment_experience",
      switch logFile.paymentExperience {
      | None => ""
      | Some(exp) => exp
      }->JSON.Encode.string,
    ),
    ("latency", logFile.latency->Option.getOr("")->JSON.Encode.string),
    ("source", logFile.source->JSON.Encode.string),
  ]
  ->Dict.fromArray
  ->JSON.Encode.object
}
let sendLogs = (logFile, uri: option<string>, publishableKey, appId) => {
  if WebKit.platform != #next {
    switch uri {
    | Some("") | None => ()
    | Some(uri) =>
      let data = logFile->logFileToObj->JSON.stringify
      ApiLogs.send(
        ~uri,
        ~body=data,
        ~headers=Utils.getHeader(~apiKey=publishableKey, ~appId, ()),
        ~platformHeader=WebKit.platformString,
      )
    }
  }
}

let confirmTriggerSourceToString = (source: confirmTrigger) =>
  switch source {
  | SdkButton => "sdk_button"
  | Merchant => "merchant"
  | Wallet => "wallet"
  }

let getComponentTypeLogValue = (~componentType) =>
  [("componentType", componentType->JSON.Encode.string)]->CommonUtils.getJsonStringFromArrayOfJson

let getUserInteractedLogValue = (~event) =>
  [("event", event->JSON.Encode.string)]->CommonUtils.getJsonStringFromArrayOfJson

let getConfirmTriggeredLogValue = (~source, ~paymentMethodType="") =>
  [
    ("source", source->confirmTriggerSourceToString->JSON.Encode.string),
    ("paymentMethodType", paymentMethodType->JSON.Encode.string),
  ]->CommonUtils.getJsonStringFromArrayOfJson

let getConfirmNextActionLogValue = (~status, ~nextActionType) =>
  [
    ("status", status->JSON.Encode.string),
    ("nextActionType", nextActionType->JSON.Encode.string),
  ]->CommonUtils.getJsonStringFromArrayOfJson

let getPaymentMethodsRenderedLogValue = (
  ~componentType,
  ~paymentMethods,
  ~savedMethods,
  ~wallets,
  ~screen,
) =>
  [
    ("componentType", componentType->JSON.Encode.string),
    ("payment_methods", paymentMethods->Array.map(JSON.Encode.string)->JSON.Encode.array),
    ("saved_methods", savedMethods->Array.map(JSON.Encode.string)->JSON.Encode.array),
    ("wallets", wallets->Array.map(JSON.Encode.string)->JSON.Encode.array),
    ("screen", screen->JSON.Encode.string),
  ]->CommonUtils.getJsonStringFromArrayOfJson
