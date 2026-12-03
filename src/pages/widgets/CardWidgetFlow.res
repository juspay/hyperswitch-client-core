/*
 * What a CardWidget decides, apart from React: the hosted form's descriptor, what a tokenize reply
 * means for the payment, and the results and events it reports to the host. Pure, so the decisions
 * are tested directly (__tests__/CardWidgetFlow.test.js).
 */

let protocolVersion = 1
let formSurfaceType = "paymentMethodsForm"

type error = {code: string, message: string}

let unsupportedConfiguration = message => {code: "unsupported_configuration", message}
let sdkNotReady = message => {code: "sdk_not_ready", message}
let validationError = {
  code: "validation_error",
  message: "The card details are incomplete or invalid.",
}

/* Why the card form cannot pay, if it cannot. `Pending` is not a refusal: the data is on its way. */
let refusalOf = (strategy: CardStrategyContext.strategy): option<error> =>
  switch strategy {
  | Pending | VaultCard(_) => None
  | DirectCard =>
    Some(
      unsupportedConfiguration(
        "This profile does not tokenize cards (vaulting_action: skip); card fields need a vault.",
      ),
    )
  | Refused(VaultUnavailable) =>
    Some(unsupportedConfiguration("No card vault is available for this payment."))
  | Refused(UnreadableVaultingAction) =>
    Some(unsupportedConfiguration("The profile's vaulting_action could not be read."))
  }

/* The payment-methods FormDescriptor (hosted protocol v1) that opens the vault form. */
/* SdkTypes.customEndpointsConfig as the payment-methods session reads it: `{commonEndpoint}` or
   `{overrideEndpoints: {customBackendEndpoint, customLoggingEndpoint, customAssetEndpoint}}`. */
let customEndpointsJson = (config: SdkTypes.customEndpointsConfig): option<JSON.t> =>
  switch (config.commonEndpoint->Utils.getNonEmptyOption, config.overrideEndpoints) {
  | (Some(common), _) =>
    Some([("commonEndpoint", common->JSON.Encode.string)]->Dict.fromArray->JSON.Encode.object)
  | (None, Some(override)) =>
    let endpoints = Dict.make()
    let put = (key, value) =>
      value
      ->Utils.getNonEmptyOption
      ->Option.forEach(url => endpoints->Dict.set(key, url->JSON.Encode.string))
    put("customBackendEndpoint", override.customBackendEndpoint)
    put("customLoggingEndpoint", override.customLoggingEndpoint)
    put("customAssetEndpoint", override.customAssetEndpoint)
    endpoints->Dict.keysToArray->Array.length > 0
      ? Some([("overrideEndpoints", endpoints->JSON.Encode.object)]->Dict.fromArray->JSON.Encode.object)
      : None
  | (None, None) => None
  }

let descriptorOf = (
  ~formId: string,
  ~publishableKey: string,
  ~profileId: option<string>,
  ~environment: GlobalVars.envType,
  ~vaultDetails: VaultDetailsType.vaultDetails,
  ~appearance: option<JSON.t>,
  ~locale: option<string>,
  ~customEndpoints: option<SdkTypes.customEndpointsConfig>=?,
): JSON.t => {
  let hyper =
    [
      ("publishableKey", publishableKey->JSON.Encode.string),
      ("environment", environment->VaultDetailsType.environmentName->JSON.Encode.string),
    ]->Dict.fromArray
  profileId->Option.forEach(id => hyper->Dict.set("profileId", id->JSON.Encode.string))
  /* The merchant's own endpoints (a self-hosted backend or a proxy), as a saving form gets them:
     without them a paying form would tokenize against the environment's default vault host. */
  customEndpoints
  ->Option.flatMap(customEndpointsJson)
  ->Option.forEach(value => hyper->Dict.set("customEndpoints", value))

  let descriptor =
    [
      ("protocolVersion", protocolVersion->Int.toFloat->JSON.Encode.float),
      ("type", formSurfaceType->JSON.Encode.string),
      ("formId", formId->JSON.Encode.string),
      /* A paying form: its tokenize replies carry only what a confirm needs (hosted/payReply.ts). */
      ("purpose", "pay"->JSON.Encode.string),
      ("hyper", hyper->JSON.Encode.object),
      ("vaultDetails", vaultDetails->VaultDetailsType.toCardFormProp(~environment)),
    ]->Dict.fromArray
  appearance->Option.forEach(value => descriptor->Dict.set("appearance", value))
  locale->Option.forEach(value => descriptor->Dict.set("locale", value->JSON.Encode.string))
  descriptor->JSON.Encode.object
}

type tokenized = {
  fragment: Dict.t<JSON.t>,
  /* Set when the form tokenized a saved card's CVC: the saved card's own token. */
  savedCardToken: option<string>,
}

type tokenizeOutcome =
  | Tokenized(tokenized)
  | NeedsInput
  | Failed(error)

/* The payment-methods SDK's tokenize error codes, passed through as they are. */
let vaultCodes = [
  "sdk_not_ready",
  "unsupported_configuration",
  "session_expired",
  "session_consumed",
  "invalid_session",
  "unknown_outcome",
  "tokenization_failed",
]

let tokenizeResultOf = (result: Dict.t<JSON.t>): VaultBindings.tokenizeResult => {
  status: result->Utils.getOptionString("status")->Option.getOr(""),
  vaultType: ?result->Utils.getOptionString("vaultType"),
  data: ?(
    result
    ->Utils.getOptionalObj("data")
    ->Option.map((data): VaultBindings.tokenizeData => {
      tokens: ?data->Utils.getOptionalObj("tokens"),
    })
  ),
  error: ?(
    result
    ->Utils.getOptionalObj("error")
    ->Option.map((error): VaultBindings.tokenizeError => {
      code: error->Utils.getOptionString("code")->Option.getOr(""),
      message: error->Utils.getOptionString("message")->Option.getOr(""),
      type_: error->Utils.getOptionString("type")->Option.getOr(""),
    })
  ),
}

/* The form's echo of a saved card: present (even empty) when it tokenized a saved card's CVC. */
let savedCardEchoOf = (result: Dict.t<JSON.t>) =>
  result
  ->Utils.getOptionalObj("data")
  ->Option.flatMap(data => data->Utils.getOptionalObj("savedCard"))

let savedCardTokenOf = (savedCard: Dict.t<JSON.t>) =>
  savedCard
  ->Utils.getOptionString("paymentMethodToken")
  ->Option.filter(token => token->String.trim !== "")

let newCardNamedSavedCard = {
  code: "tokenization_failed",
  message: "The confirm names a saved card, but the card form tokenized a new card.",
}
let savedCardNotNamed = {
  code: "tokenization_failed",
  message: "The card form tokenized a saved card's CVC, but no saved card was named to pay with.",
}

/* One tokenize result (the payment-methods TokenizeResult) as the payment sees it.
   The form says what it tokenized: a saved card's CVC when its reply carries `data.savedCard`,
   otherwise a whole new card. A saved card is paid with the token the confirm names, which wins
   over the form's echo (on the payments surface the saved card's payment_token is not the
   vault's to know). When the two disagree (the confirm names a saved card while the form holds
   a new card, or the form tokenized a CVC with no saved card to pay with) nothing is sent. */
let outcomeOfTokenizeResult = (
  result: Dict.t<JSON.t>,
  ~savedCardToken: option<string>=?,
): tokenizeOutcome => {
  let tokenizeResult = result->tokenizeResultOf
  let echo = result->savedCardEchoOf
  let normalized = switch echo {
  | Some(_) => tokenizeResult->VaultTokenNormalizer.normalizeSavedCardTokenizeResult
  | None => tokenizeResult->VaultTokenNormalizer.normalizeNewCardTokenizeResult
  }
  switch normalized {
  | Tokenized(fragment) =>
    switch (echo, savedCardToken) {
    | (Some(savedCard), _) =>
      let token = switch savedCardToken {
      | Some(_) => savedCardToken
      | None => savedCard->savedCardTokenOf
      }
      switch token {
      | Some(_) => Tokenized({fragment, savedCardToken: token})
      | None => Failed(savedCardNotNamed)
      }
    | (None, Some(_)) => Failed(newCardNamedSavedCard)
    | (None, None) => Tokenized({fragment, savedCardToken: None})
    }
  | NeedsInput => NeedsInput
  | Failed({message, reason}) =>
    Failed({code: vaultCodes->Array.includes(reason) ? reason : "tokenization_failed", message})
  }
}

/* The relay's reply: the hosted form's PM_COMMAND_RESULT payload, as JSON. */
let outcomeOfReply = (reply: string, ~savedCardToken: option<string>=?): tokenizeOutcome => {
  let payload = try Some(reply->JSON.parseExn) catch {
  | _ => None
  }
  switch payload->Option.flatMap(JSON.Decode.object) {
  | None => Failed(sdkNotReady("The card form sent an unreadable reply."))
  | Some(payload) =>
    switch (
      payload->Dict.get("ok")->Option.flatMap(JSON.Decode.bool),
      payload->Utils.getOptionalObj("result"),
    ) {
    | (Some(true), Some(result)) => outcomeOfTokenizeResult(result, ~savedCardToken?)
    | (Some(true), None) =>
      Failed({code: "tokenization_failed", message: "The card form returned no tokenize result."})
    | _ =>
      Failed(
        sdkNotReady(
          payload
          ->Utils.getOptionString("message")
          ->Option.getOr("The card form could not tokenize."),
        ),
      )
    }
  }
}

/* A failed confirm, as the merchant sees it. */
let paymentErrorOf = (error: PaymentConfirmTypes.error): error => {
  code: error.code->Utils.getNonEmptyOption->Option.getOr("payment_failed"),
  message: error.message
  ->Utils.getNonEmptyOption
  ->Option.getOr(VaultTokenNormalizer.fallbackMessage),
}

/* A confirm's outcome, on the widgets' existing result channel (notifyWidgetPaymentResult). The
 host turns it into the merchant's result shape. */
let succeeded = (~status: string): HyperModule.exitResultPayload => {status: status}

/* A confirm that failed or was cancelled. The API's status is kept, so a cancelled 3DS stays
   `cancelled` as in the other widgets (HyperModule.resStatusPayload); a code and a message are
   always set. */
let paymentOutcomeOf = (error: PaymentConfirmTypes.error): HyperModule.exitResultPayload => {
  let status = error.status->Utils.getNonEmptyOption->Option.getOr("failed")
  let cancelled = status === "cancelled"
  {
    status,
    type_: ?error.type_->Utils.getNonEmptyOption,
    code: error.code
    ->Utils.getNonEmptyOption
    ->Option.getOr(cancelled ? "payment_cancelled" : "payment_failed"),
    message: error.message
    ->Utils.getNonEmptyOption
    ->Option.getOr(cancelled ? "The payment was cancelled." : VaultTokenNormalizer.fallbackMessage),
  }
}

/* A confirm whose answer carried no status. The payment may have been charged, so this is never
 reported as a success or as a certain failure. */
/*
 * What a payment status says about the money, for a card form's result. The hosts (Android,
 * iOS) treat any status they do not know as completed, so only these statuses are ever reported
 * as they are; anything else is first reconciled with the backend (CardWidget).
 *   Done      the payment went through or is settling: reported with its own status.
 *   Cancelled the payer cancelled and nothing was taken.
 *   Failed    the payment failed.
 *   NotPaid   the payment is still waiting for the payer or a payment method: nothing taken.
 *   Unclear   anything else, including an empty or unknown status.
 */
type standing = Done | Cancelled | Failed | NotPaid | Unclear

let standingOf = (status: string) =>
  /* Every IntentStatus of the backend (juspay/hyperswitch, common_enums IntentStatus). */
  switch status {
  | "succeeded"
  | "processing"
  | "requires_capture"
  | "partially_captured"
  | "partially_captured_and_capturable"
  | "partially_authorized_and_requires_capture"
  | "partially_captured_and_processing"
  | "requires_merchant_action" =>
    Done
  | "cancelled" => Cancelled
  | "failed" => Failed
  | "requires_customer_action" | "requires_payment_method" | "requires_confirmation" | "expired" =>
    NotPaid
  /* conflicted, review, cancelled_post_capture, an empty or unknown status: the merchant must
     check the payment, so these are never reported as they are. */
  | _ => Unclear
  }

/* A confirm refused before anything was sent, because the payment changed (an intent switch, or
   a closed session) while the card was being tokenized: safe to confirm again. */
let paymentChanged = {
  code: "widget_not_ready",
  message: "The payment changed while the card was being read. Nothing was charged; confirm again.",
}

let cancelledOutcome = (): HyperModule.exitResultPayload => {
  status: "cancelled",
  code: "payment_cancelled",
  message: "The payment was cancelled.",
}

let notPaidOutcome = (): HyperModule.exitResultPayload => {
  status: "failed",
  code: "payment_failed",
  message: "The payment was not completed. Nothing was charged.",
}

/*
 * The merchant's endpoints as the payment-methods runtime and the vault read them. In the
 * payments SDK a `commonEndpoint` is a host: its backend is host/api and its logs host/api/logs/sdk
 * (GlobalHooks.getUrlFromNativeProp), as for every other call this SDK makes. The vault and the
 * payment-methods session take an endpoint as the backend itself, so the resolved URLs are passed
 * as overrides. The vault keeps its own asset host. Explicit overrides pass through unchanged.
 */
let vaultEndpointsOf = (custom: SdkTypes.customEndpointsConfig): SdkTypes.customEndpointsConfig => {
  let backend = GlobalHooks.getUrlFromNativeProp(~urlType=#backend, ~customEndpoints=custom)
  let logs = GlobalHooks.getUrlFromNativeProp(~urlType=#logs, ~customEndpoints=custom)
  {
    commonEndpoint: None,
    overrideEndpoints: Some({
      customBackendEndpoint: backend,
      customLoggingEndpoint: logs,
      customAssetEndpoint: custom.overrideEndpoints->Option.flatMap(over => over.customAssetEndpoint),
    }),
  }
}

let unknownOutcome: HyperModule.exitResultPayload = {
  status: "failed",
  type_: "unknown_outcome",
  code: "unknown_outcome",
  message: "The payment's outcome is not known. Check its status before trying again.",
}

let failed = (error: error): HyperModule.exitResultPayload => {
  status: "failed",
  code: error.code,
  message: error.message,
}

/* The payload of the form's `error` event (emitPaymentEvent). */
let errorJson = (error: error) =>
  [("code", error.code->JSON.Encode.string), ("message", error.message->JSON.Encode.string)]
  ->Dict.fromArray
  ->JSON.Encode.object
