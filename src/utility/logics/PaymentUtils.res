let checkIfMandate = (paymentType: PaymentMethodType.mandateType) => {
  paymentType == NEW_MANDATE || paymentType == SETUP_MANDATE
}

let showUseExisitingSavedCardsBtn = (
  ~isGuestCustomer,
  ~pmList,
  ~mandateType,
  ~displaySavedPaymentMethods,
) => {
  !isGuestCustomer &&
  pmList->Option.getOr([])->Array.length > 0 &&
  (mandateType == PaymentMethodType.NEW_MANDATE || mandateType == NORMAL) &&
  displaySavedPaymentMethods
}

// "Save payment details" checkbox for NON-card PMs (card keeps its own nickname
// checkbox in DynamicFields). Shown only when the backend marks the PM type as
// saveable, the global checkbox config is on, acceptance is not auto-sent, the
// customer is not a guest, and the intent is a plain (non-mandate) payment —
// mandate flows already send customer_acceptance regardless of any checkbox.
// Used by both DynamicFields (render) and PaymentMethod.processRequest (body)
// so the UI and the confirm payload can never disagree.
let shouldShowSaveDetailsCheckbox = (
  ~nativeProp: SdkTypes.nativeProp,
  ~isCardPayment: bool,
  ~customerAcceptanceSupport: option<PaymentMethodType.customerAcceptanceSupport>,
  ~isGuestCustomer: bool,
  ~paymentType: PaymentMethodType.mandateType,
) =>
  switch (isCardPayment, customerAcceptanceSupport, paymentType) {
  | (false, Some(Supported) | Some(PartiallySupported), NORMAL) =>
    nativeProp.configuration.displaySavedPaymentMethodsCheckbox &&
    !nativeProp.configuration.alwaysSendCustomerAcceptance &&
    !isGuestCustomer
  | _ => false
  }

type vaultingAction = SkipVaulting | TokenizeVaulting | UnreadableVaulting

let readVaultingAction = (sdkConfigResponse: JSON.t): vaultingAction =>
  sdkConfigResponse
  ->JSON.Decode.object
  ->Option.flatMap(root => root->Dict.get("account_config"))
  ->Option.flatMap(JSON.Decode.object)
  ->Option.flatMap(accountConfig => accountConfig->Dict.get("profile"))
  ->Option.flatMap(JSON.Decode.object)
  ->Option.flatMap(profile => profile->Dict.get("vaulting_action"))
  ->Option.flatMap(JSON.Decode.string)
  ->Option.mapOr(UnreadableVaulting, raw =>
    switch raw->String.trim->String.toLowerCase {
    | "skip" => SkipVaulting
    | "tokenize" => TokenizeVaulting
    | _ => UnreadableVaulting
    }
  )

let hasExternalVaultCard = (tabDict: Dict.t<JSON.t>) =>
  tabDict
  ->Dict.get("payment_method_data")
  ->Option.flatMap(JSON.Decode.object)
  ->Option.flatMap(pmd => pmd->Dict.get("vault_card"))
  ->Option.isSome

let hasVaultPaymentToken = (tabDict: Dict.t<JSON.t>) =>
  tabDict
  ->Dict.get("payment_token")
  ->Option.flatMap(JSON.Decode.string)
  ->Utils.getNonEmptyOption
  ->Option.isSome

let isVaultedNewCard = (tabDict: Dict.t<JSON.t>) =>
  hasVaultPaymentToken(tabDict) || hasExternalVaultCard(tabDict)

let nicknamePaymentMethodData = (
  ~tabDict: Dict.t<JSON.t>,
  ~paymentMethodStr: string,
  ~nickname: option<string>,
): Dict.t<JSON.t> => {
  let key = if hasExternalVaultCard(tabDict) {
    Some("vault_card")
  } else if hasVaultPaymentToken(tabDict) {
    None
  } else {
    Some(paymentMethodStr)
  }
  switch (nickname, key) {
  | (Some(name), Some(key)) =>
    [
      (
        "payment_method_data",
        [(key, [("nick_name", name->JSON.Encode.string)]->Dict.fromArray->JSON.Encode.object)]
        ->Dict.fromArray
        ->JSON.Encode.object,
      ),
    ]->Dict.fromArray
  | _ => Dict.make()
  }
}

let generateCardConfirmBody = (
  ~nativeProp: SdkTypes.nativeProp,
  ~payment_method_str: string,
  ~payment_method_type: string,
  ~payment_method_data=?,
  ~payment_type: PaymentMethodType.mandateType,
  ~payment_type_str=?,
  ~appURL: option<string>=?,
  ~isNicknameSelected=false,
  ~payment_token=?,
  ~isSaveCardCheckboxVisible=?,
  ~isSaveDetailsSelected=false,
  ~isGuestCustomer,
  ~email=?,
  ~screen_height=?,
  ~screen_width=?,
  ~isVaultedNewCard=false,
  (),
): PaymentConfirmTypes.redirectType => {
  let isMandate = payment_type !== NORMAL
  {
    client_secret: ?switch nativeProp.paymentSessionConfig.sdkAuthorization->Utils.getNonEmptyOption {
    | Some(_) => None
    | None => Some(nativeProp.paymentSessionConfig.clientSecret)
    },
    return_url: ?Utils.getReturnUrl(~appId=nativeProp.sdkParams.appId, ~appURL),
    payment_method: payment_method_str,
    payment_method_type,
    ?payment_method_data,
    ?payment_token,
    ?email,
    payment_type: ?payment_type_str,
    customer_acceptance: ?(
      (payment_token->Option.isNone || isVaultedNewCard) &&
      (nativeProp.configuration.alwaysSendCustomerAcceptance ||
      isNicknameSelected && isMandate ||
      isMandate && !isNicknameSelected && !(isSaveCardCheckboxVisible->Option.getOr(false)) ||
      payment_type === NORMAL && (isNicknameSelected || isSaveDetailsSelected) ||
      payment_type === SETUP_MANDATE) &&
      !isGuestCustomer
        ? Some({
            {
              acceptance_type: "online",
              accepted_at: Date.now()->Date.fromTime->Date.toISOString,
              online: {
                user_agent: Utils.resolveUserAgent(~userAgent=nativeProp.sdkParams.userAgent),
              },
            }
          })
        : None
    ),
    browser_info: {
      user_agent: Utils.resolveUserAgent(~userAgent=nativeProp.sdkParams.userAgent),
      accept_header: "text\/html,application\/xhtml+xml,application\/xml;q=0.9,image\/webp,image\/apng,*\/*;q=0.8",
      language: LocaleDataType.localeTypeToString(nativeProp.configuration.locale),
      color_depth: 32,
      screen_height: ?screen_height->Option.map(Int.fromFloat),
      screen_width: ?screen_width->Option.map(Int.fromFloat),
      time_zone: Date.make()->Date.getTimezoneOffset,
      java_enabled: true,
      java_script_enabled: true,
      device_model: ?nativeProp.sdkParams.device_model,
      os_type: ?nativeProp.sdkParams.os_type,
      os_version: ?nativeProp.sdkParams.os_version,
    },
  }
}

let generateSessionsTokenBody = (~clientSecret, ~paymentId, ~sdkAuthorization=?, ~wallet) => {
  let baseArr = [
    ("payment_id", paymentId->JSON.Encode.string),
    ("wallets", wallet->JSON.Encode.array),
  ]
  let bodyArr = switch sdkAuthorization->Utils.getNonEmptyOption {
  | Some(_) => baseArr
  | None => baseArr->Array.concat([("client_secret", clientSecret->JSON.Encode.string)])
  }
  bodyArr
  ->Dict.fromArray
  ->JSON.Encode.object
  ->JSON.stringify
}

let generateSavedCardConfirmBody = (
  ~nativeProp: SdkTypes.nativeProp,
  ~payment_method,
  ~payment_token,
  ~savedCardCvv,
  ~payment_type_str,
  ~screen_height=?,
  ~screen_width=?,
  ~billing=?,
  ~payment_method_type=?,
  ~vaultPaymentMethodData: option<JSON.t>=?,
): PaymentConfirmTypes.redirectType => {
  client_secret: ?switch nativeProp.paymentSessionConfig.sdkAuthorization->Utils.getNonEmptyOption {
  | Some(_) => None
  | None => Some(nativeProp.paymentSessionConfig.clientSecret)
  },
  payment_method,
  ?payment_method_type,
  payment_token,
  card_cvc: ?(
    vaultPaymentMethodData->Option.isNone && savedCardCvv->Option.isSome
      ? Some(savedCardCvv->Option.getOr(""))
      : None
  ),
  return_url: ?Utils.getCustomReturnAppUrl(~appId=nativeProp.sdkParams.appId),
  payment_method_data: ?{
    let billingDict =
      billing->Option.mapOr(Dict.make(), address =>
        [("billing", address->Utils.getJsonObjectFromRecord)]->Dict.fromArray
      )
    let vaultDict =
      vaultPaymentMethodData->Option.flatMap(JSON.Decode.object)->Option.getOr(Dict.make())
    let merged = CommonUtils.mergeDict(billingDict, vaultDict)
    merged->Dict.toArray->Array.length > 0 ? Some(merged->JSON.Encode.object) : None
  },
  payment_type: ?payment_type_str,
  browser_info: {
    user_agent: Utils.resolveUserAgent(~userAgent=nativeProp.sdkParams.userAgent),
    accept_header: "text\/html,application\/xhtml+xml,application\/xml;q=0.9,image\/webp,image\/apng,*\/*;q=0.8",
    language: LocaleDataType.localeTypeToString(nativeProp.configuration.locale),
    color_depth: 32,
    screen_height: ?screen_height->Option.map(Int.fromFloat),
    screen_width: ?screen_width->Option.map(Int.fromFloat),
    time_zone: Date.make()->Date.getTimezoneOffset,
    java_enabled: true,
    java_script_enabled: true,
    device_model: ?nativeProp.sdkParams.device_model,
    os_type: ?nativeProp.sdkParams.os_type,
    os_version: ?nativeProp.sdkParams.os_version,
  },
}
let generateWalletConfirmBody = (
  ~nativeProp: SdkTypes.nativeProp,
  ~payment_token,
  ~payment_method_type,
  ~payment_type_str,
): PaymentConfirmTypes.redirectType => {
  client_secret: ?switch nativeProp.paymentSessionConfig.sdkAuthorization->Utils.getNonEmptyOption {
  | Some(_) => None
  | None => Some(nativeProp.paymentSessionConfig.clientSecret)
  },
  payment_token,
  payment_method: "wallet",
  payment_method_type,
  payment_type: ?payment_type_str,
}

let generatePostSessionTokensBody = (
  ~nativeProp: SdkTypes.nativeProp,
  ~paymentMethodData: ClientResponseType.paymentMethodEnabled,
  ~sessionObject: SessionsType.sessions,
  ~payment_type_str: option<string>=?,
  (),
): JSON.t => {
  let sdkData = [("token", JSON.Encode.string(""))]->Dict.fromArray->JSON.Encode.object

  let walletInner =
    [(paymentMethodData.payment_method_type ++ "_sdk", sdkData)]
    ->Dict.fromArray
    ->JSON.Encode.object

  let paymentMethodDataBody =
    [("wallet", walletInner)]
    ->Dict.fromArray
    ->JSON.Encode.object

  let connector = switch sessionObject.connector {
  | "" =>
    paymentMethodData.payment_experience
    ->Array.get(0)
    ->Option.map(_ => [paymentMethodData.payment_method_type])
    ->Option.getOr([paymentMethodData.payment_method_type])
  | c => [c]
  }

  [
    ("payment_id", nativeProp.paymentSessionConfig.paymentId->JSON.Encode.string),
    ("payment_method_type", JSON.Encode.string(paymentMethodData.payment_method_type)),
    ("payment_method", JSON.Encode.string(paymentMethodData.payment_method_str)),
    ("client_secret", JSON.Encode.string(nativeProp.paymentSessionConfig.clientSecret)),
    ("payment_experience", JSON.Encode.string("invoke_sdk_client")),
    ("connector", connector->Array.map(JSON.Encode.string)->JSON.Encode.array),
    ("payment_method_data", paymentMethodDataBody),
    ("payment_type", JSON.Encode.string(payment_type_str->Option.getOr("normal"))),
  ]
  ->Dict.fromArray
  ->JSON.Encode.object
}

let getActionType = (nextActionObj: option<PaymentConfirmTypes.nextAction>) => {
  let actionType = nextActionObj->Option.getOr({type_: "", redirectToUrl: ""})
  actionType.type_
}

let getCardNetworks = cardNetworks => {
  switch cardNetworks {
  | Some(cardNetworks) =>
    cardNetworks->Array.map((item: ClientResponseType.cardNetwork) => item.card_network)
  | None => []
  }
}

let isValidSdkConfig = (value: SdkConfigTypes.sdkConfigValue) =>
  switch value.raw_configs->Option.flatMap(JSON.Decode.object) {
  | Some(dict) =>
    dict->Dict.get("default_configs")->Option.isSome || dict->Dict.get("contexts")->Option.isSome
  | None => false
  }

let getSessionCredentialsKey = (nativeProp: SdkTypes.nativeProp) =>
  `${nativeProp.hyperswitchConfig.publishableKey}|${nativeProp.paymentSessionConfig.paymentId}|${nativeProp.paymentSessionConfig.clientSecret}|${nativeProp.paymentSessionConfig.sdkAuthorization->Option.getOr(
      "",
    )}`

let isIntentCurrent = (nativeProp: SdkTypes.nativeProp) =>
  switch nativeProp.sdkParams.sessionTag {
  | None => true
  | Some(sessionTag) =>
    let state = SessionStore.stateOf(~sessionTag)
    !state.updating &&
    switch state.switched {
    | Some(config) =>
      getSessionCredentialsKey({...nativeProp, paymentSessionConfig: config}) ===
        getSessionCredentialsKey(nativeProp)
    | None => true
    }
  }

// sdkAuthorization claims are unsigned: never let them contradict the merchant-supplied key.
let hasConflictingPublishableKey = (nativeProp: SdkTypes.nativeProp, sdkAuthorization) =>
  SecurityUtils.hasConflictingPublishableKey(
    ~merchantPublishableKey=nativeProp.hyperswitchConfig.publishableKey,
    ~sdkAuthorizationPublishableKey=Utils.getSdkAuthorizationData(sdkAuthorization).publishableKey,
  )

// The sdkAuthorization a confirm request carries: the one supplied for that confirm, else the
// session's own. Either can name another publishable key, so this is what gets checked.
let confirmSdkAuthorization = (nativeProp: SdkTypes.nativeProp, ~supplied: option<string>) =>
  switch supplied {
  | Some(sdkAuthorization) => sdkAuthorization
  | None => nativeProp.paymentSessionConfig.sdkAuthorization->Option.getOr("")
  }

// Checked right before a confirm request is sent: on a mismatch no request goes out.
let hasConflictingConfirmAuthorization = (
  nativeProp: SdkTypes.nativeProp,
  ~supplied: option<string>,
) => nativeProp->hasConflictingPublishableKey(nativeProp->confirmSdkAuthorization(~supplied))

// Returned to the merchant instead of confirming when hasConflictingPublishableKey holds.
let conflictingPublishableKeyError: PaymentConfirmTypes.error = {
  type_: "validation_error",
  status: "failed",
  code: "publishable_key_mismatch",
  message: "The sdkAuthorization belongs to a different publishable key than the one the SDK was set up with.",
}

// The session a confirm that brings its own sdkAuthorization runs in. Error when that
// authorization names another publishable key: the caller refuses, never confirming with the
// previous session instead.
let withSdkAuthorization = (nativeProp: SdkTypes.nativeProp, sdkAuthorization: string): result<
  SdkTypes.nativeProp,
  PaymentConfirmTypes.error,
> =>
  if hasConflictingPublishableKey(nativeProp, sdkAuthorization) {
    Error(conflictingPublishableKeyError)
  } else if (
    sdkAuthorization === "" ||
      nativeProp.paymentSessionConfig.sdkAuthorization->Option.getOr("") === sdkAuthorization
  ) {
    Ok(nativeProp)
  } else {
    let data = Utils.getSdkAuthorizationData(sdkAuthorization)
    // Never the previous intent's secret or id next to the new authorization.
    let clientSecret = data.clientSecret->Option.getOr("")
    let paymentId = switch data.paymentId {
    | Some(paymentId) => paymentId
    | None => clientSecret->String.split("_secret_")->Array.get(0)->Option.getOr("")
    }
    let publishableKey = switch nativeProp.hyperswitchConfig.publishableKey {
    | "" => data.publishableKey->Option.getOr("")
    | publishableKey => publishableKey
    }
    Ok({
      ...nativeProp,
      hyperswitchConfig: {
        ...nativeProp.hyperswitchConfig,
        publishableKey,
        profileId: switch data.profileId {
        | Some(_) as profileId => profileId
        | None => nativeProp.hyperswitchConfig.profileId
        },
        environment: GlobalVars.checkEnv(publishableKey),
      },
      paymentSessionConfig: {
        clientSecret,
        sdkAuthorization: Some(sdkAuthorization),
        paymentId,
        pmSessionId: data.pmSessionId->Option.isSome
          ? data.pmSessionId
          : nativeProp.paymentSessionConfig.pmSessionId,
      },
    })
  }
