open SdkTypes

let updateIntentInitReturned = "UPDATE_INTENT_INIT_RETURNED"
let updateIntentCompleteReturned = "UPDATE_INTENT_COMPLETE_RETURNED"

let useUpdateIntentListener = (~isPaying: option<unit => bool>=?, ()) => {
  let (nativeProp, setNativeProp) = React.useContext(NativePropContext.nativePropContext)
  let (_, setLoading) = React.useContext(LoadingContext.loadingContext)
  let latestLoading = React.useContext(LoadingContext.latestContext)
  let (revision, setRevision) = React.useState(_ => 0)

  let nativePropRef = React.useRef(nativeProp)
  React.useEffect1(() => {
    nativePropRef.current = nativeProp
    None
  }, [nativeProp])

  let isPayingRef = React.useRef(isPaying)
  isPayingRef.current = isPaying
  let surfaceIsPaying = () =>
    switch isPayingRef.current {
    | Some(isPaying) => isPaying()
    | None =>
      switch latestLoading.current {
      | ProcessingPayments | ProcessingPaymentsWithOverlay => true
      | FillingDetails | PaymentSuccess | PaymentCancelled => false
      }
    }

  React.useEffect0(() => {
    // PMM sessions are vault-only (no PaymentIntent), so update-intent never
    // applies; their props carry `pmmState` and `sdkState` parses to NoView.
    let followsIntent = switch nativeProp.sdkState {
    | CvcWidget | NoView => false
    | _ => true
    }

    let handle = (event: SessionStore.sessionEvent) =>
      switch event {
      | IntentUpdating => setLoading(ProcessingPaymentsWithOverlay)
      | IntentUpdateEnded => setLoading(FillingDetails)
      | IntentSwitched(paymentSessionConfig) =>
        setNativeProp({...nativePropRef.current, paymentSessionConfig})
        setRevision(revision => revision + 1)
        setLoading(FillingDetails)
      }

    switch nativeProp.sdkParams.sessionTag {
    | Some(sessionTag) if followsIntent =>
      let unsubscribe = SessionStore.subscribe(~sessionTag, ~isPaying=surfaceIsPaying, handle)
      let state = SessionStore.stateOf(~sessionTag)
      let currentKey = PaymentUtils.getSessionCredentialsKey(nativeProp)
      switch state.switched {
      | Some(config)
        if PaymentUtils.getSessionCredentialsKey({...nativeProp, paymentSessionConfig: config}) !==
          currentKey =>
        handle(IntentSwitched(config))
      | _ => ()
      }
      if state.updating {
        handle(IntentUpdating)
      }
      Some(unsubscribe)
    | _ => None
    }
  })

  revision
}
