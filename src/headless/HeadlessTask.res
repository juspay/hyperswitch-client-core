open SdkTypes

type surface = Prefetch | WalletWidget | SavedPaymentMethods

let surfaceOf = (props): surface =>
  switch props->Utils.getDictFromJson->Dict.get("type")->Option.flatMap(JSON.Decode.string) {
  | Some("prefetch") => Prefetch
  | Some("walletWidget") => WalletWidget
  | _ => SavedPaymentMethods
  }

module SavedPaymentMethods = {
  module Runner = {
    @react.component
    let make = () => {
      let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
      let key = SessionDataHook.useSessionCredentialsKey()
      let fetchers = SessionDataHook.useSessionFetchers()

      let paying = React.useRef(false)
      UpdateIntentHook.useUpdateIntentListener(~isPaying=() => paying.current, ())->ignore

      let knownMethods: React.ref<ClientResponseType.customerPaymentMethods> = React.useRef([])

      React.useEffect1(() => {
        let entry = SessionStore.getOrStart(~key, ~fetchers)
        SessionStore.retain(~key)

        let superseded = ref(false)
        let native = HeadlessCommon.makeHeadlessModule()
        let headlessModule: HeadlessCommon.headlessModule = {
          getPaymentSession: (rootTag, defaultMethod, lastUsedMethod, allMethods, callback) =>
            if !superseded.contents {
              native.getPaymentSession(
                rootTag,
                defaultMethod,
                lastUsedMethod,
                allMethods,
                request => {
                  paying.current = true
                  callback(request)
                },
              )
            },
          exitHeadless: (rootTag, result) => {
            paying.current = false
            native.exitHeadless(rootTag, result)
          },
        }
        let reRegisterCallback = ref(() => ())

        let getCvc = (response: JSON.t) =>
          switch response->Utils.getDictFromJson->Dict.get("cvc") {
          | Some(cvc) => cvc
          | None => JSON.Encode.null
          }

        HeadlessCommon.runHeadlessFlow(
          headlessModule,
          reRegisterCallback,
          nativeProp,
          ~getCvc,
          ~prefetched=entry,
          ~knownMethods,
        )
        Some(
          () => {
            superseded := true
            SessionStore.release(~key)
          },
        )
      }, [key])

      React.null
    }
  }

  @react.component
  let make = (~props, ~rootTag) => {
    let nativeProp = nativeJsonToRecord(props, rootTag)
    <NativePropContext nativeProp>
      <LoggerContext>
        <Runner />
      </LoggerContext>
    </NativePropContext>
  }
}

module Fallback = {
  @react.component
  let make = (~rootTag, ~isPrefetch) => {
    React.useEffect0(() => {
      let crashed: HyperModule.exitResultPayload = {
        status: "failed",
        code: "headless_task_crashed",
        message: "The headless task crashed before it could respond.",
      }
      if isPrefetch {
        HyperModule.onUpdateIntentEvent(
          rootTag,
          UpdateIntentHook.updateIntentCompleteReturned,
          crashed,
        )
      } else {
        HeadlessCommon.makeHeadlessModule().exitHeadless(rootTag, crashed)
      }
      None
    })
    React.null
  }
}

@react.component
let make = (~props, ~rootTag) => {
  let surface = surfaceOf(props)
  let isPrefetch = surface == Prefetch
  <ErrorBoundary
    rootTag
    level=FallBackScreen.Top
    renderFallback={(_error, _level, tag) => <Fallback rootTag=tag isPrefetch />}>
    {switch surface {
    | Prefetch => <PrefetchTask props rootTag />
    | WalletWidget => <WalletWidget props rootTag />
    | SavedPaymentMethods => <SavedPaymentMethods props rootTag />
    }}
  </ErrorBoundary>
}
