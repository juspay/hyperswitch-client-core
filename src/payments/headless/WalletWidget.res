open SdkTypes

type wallet = {walletType: payment_method_type_wallet, name: string}

let platformWallet = switch ReactNative.Platform.os {
| #ios => Some({walletType: APPLE_PAY, name: "apple_pay"})
| #android => Some({walletType: GOOGLE_PAY, name: "google_pay"})
| _ => None
}

let isSupported = (
  wallet,
  ~clientData: option<ClientResponseType.clientResponse>,
  ~sessions: option<array<SessionsType.sessions>>,
) => {
  let invokesSdk =
    clientData
    ->Option.flatMap(data =>
      data.payment_methods_enabled->Array.find(item =>
        item.payment_method_type_wallet == wallet.walletType
      )
    )
    ->Option.flatMap(pm =>
      pm.payment_experience->Array.find(x => x.payment_experience_type_decode === INVOKE_SDK_CLIENT)
    )
    ->Option.isSome
  switch sessions->Option.flatMap(arr =>
    arr->Array.find(item => item.wallet_name == wallet.walletType)
  ) {
  | Some(session) =>
    invokesSdk && !(wallet.walletType == GOOGLE_PAY && session.connector === "trustpay")
  | None => false
  }
}

let load = async (wallet, nativeProp: nativeProp, entry: SessionStore.entry) =>
  try {
    let (configResponse, clientResponse, sessionResponse) = await Promise.all3((
      entry.sdkConfig,
      entry.client,
      entry.sessions,
    ))
    let (configResponse, clientResponse, sessionResponse) = (
      configResponse->ApiClient.toJson,
      clientResponse->ApiClient.toJson,
      sessionResponse->ApiClient.toJson,
    )
    let usable = json => json != JSON.Encode.null && !(json->ErrorUtils.isError)

    let sessions = usable(sessionResponse)
      ? sessionResponse->Utils.getDictFromJson->SessionsType.itemToObjMapper
      : None

    let clientData =
      usable(clientResponse) && usable(configResponse)
        ? Some(
            ClientResponseType.parseClientResponse(
              clientResponse,
              configResponse->SdkConfigParser.itemToObjMapper,
              nativeProp.configuration.paymentMethodOrder,
              nativeProp.configuration.paymentMethodLayout.savedMethodCustomization.hiddenPaymentMethods,
              ~platform=WebKit.platform,
            ),
          )
        : None

    (isSupported(wallet, ~clientData, ~sessions), sessions)
  } catch {
  | _ => (false, None)
  }

let entryFor = (nativeProp: nativeProp): SessionStore.entry =>
  switch SessionStore.peek(~key=PaymentUtils.getSessionCredentialsKey(nativeProp)) {
  | Some(entry) => entry
  | None => {
      client: HeadlessUtils.fetchClientData(nativeProp),
      sessions: HeadlessUtils.sessionAPICall(nativeProp),
      sdkConfig: HeadlessUtils.sdkConfigAPICall(nativeProp),
    }
  }

let paymentMethod = (wallet): ClientResponseType.customerPaymentMethod => {
  payment_token: "",
  payment_method_id: "",
  customer_id: "",
  payment_method: WALLET,
  payment_method_str: "wallet",
  payment_method_type: wallet.name,
  payment_method_type_wallet: wallet.walletType,
  payment_method_issuer: "",
  payment_method_issuer_code: None,
  recurring_enabled: false,
  installment_payment_enabled: false,
  payment_experience: [],
  card: None,
  metadata: None,
  created: "",
  bank: None,
  bank_redirect: None,
  surcharge_details: None,
  requires_cvv: false,
  last_used_at: "",
  default_payment_method_set: false,
  billing: None,
}

let notSupportedError = (wallet): PaymentConfirmTypes.error => {
  type_: "wallet_error",
  status: "failed",
  code: "wallet_not_supported",
  message: `${wallet.name} is not supported for this payment`,
}

let confirm = (wallet, nativeProp: nativeProp, ~paying: React.ref<bool>) => {
  let native = HeadlessCommon.makeHeadlessModule()
  let answered = ref(false)
  let answer = result =>
    if !answered.contents {
      answered := true
      paying.current = false
      native.exitHeadless(nativeProp.rootTag, result)
    }
  paying.current = true
  if !PaymentUtils.isIntentCurrent(nativeProp) {
    answer(PaymentConfirmTypes.updateInProgressError->HyperModule.resStatusPayload)
  } else {
    load(wallet, nativeProp, entryFor(nativeProp))
    ->Promise.then(((supported, sessions)) =>
      if supported {
        HeadlessCommon.processRequest(
          {...native, exitHeadless: (_, result) => answer(result)},
          nativeProp,
          paymentMethod(wallet),
          JSON.Encode.null,
          sessions,
          ~getCvc=_ => JSON.Encode.null,
        )
      } else {
        answer(notSupportedError(wallet)->HyperModule.resStatusPayload)
        Promise.resolve()
      }
    )
    ->Promise.catch(_ => {
      answer(
        PaymentConfirmTypes.walletFailedError(
          `${wallet.name} payment could not be started`,
        )->HyperModule.resStatusPayload,
      )
      Promise.resolve()
    })
    ->ignore
  }
}

module Runner = {
  @react.component
  let make = (~wallet) => {
    let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
    let key = SessionDataHook.useSessionCredentialsKey()
    let fetchers = SessionDataHook.useSessionFetchers()

    let paying = React.useRef(false)
    UpdateIntentHook.useUpdateIntentListener(~isPaying=() => paying.current, ())->ignore

    React.useEffect1(() => {
      let entry = SessionStore.getOrStart(~key, ~fetchers)
      SessionStore.retain(~key)

      let superseded = ref(false)
      load(wallet, nativeProp, entry)
      ->Promise.thenResolve(((supported, _)) =>
        if !superseded.contents {
          HyperHeadless.updateWalletSupport(nativeProp.rootTag, supported)
        }
      )
      ->ignore
      Some(
        () => {
          superseded := true
          SessionStore.release(~key)
        },
      )
    }, [key])

    let attempt = nativeProp.widgetConfirm->Option.map(c => c.attempt)->Option.getOr(-1)
    React.useEffect1(() => {
      if attempt >= 0 {
        confirm(wallet, nativeProp, ~paying)
      }
      None
    }, [attempt])

    React.null
  }
}

@react.component
let make = (~props, ~rootTag) => {
  let nativeProp = nativeJsonToRecord(props, rootTag)
  <NativePropContext nativeProp>
    {switch platformWallet {
    | Some(wallet) => <Runner wallet />
    | None => React.null
    }}
  </NativePropContext>
}
