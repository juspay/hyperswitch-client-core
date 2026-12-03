open CardWidgetFlow

/*
 * The payments level of a hosted card form. It draws nothing: the fields and the card live in the
 * payment-methods runtime, in the form this widget opens through HyperVaultRelay.
 *
 *   - Once the strategy is VaultCard, it opens the vault form; otherwise it reports why the form
 *     cannot pay (an `error` event).
 *   - On each widgetConfirm attempt it asks that form to tokenize, turns the token into a payment
 *     request, confirms it (3DS and redirects included) and reports the outcome on the widgets'
 *     result channel. One confirm runs at a time: the host refuses a second one while the first
 *     is pending, and an overlapping attempt that still arrives here is ignored.
 *   - It confirms only once the payment's data has loaded, and not while an intent update runs:
 *     it answers those attempts `widget_not_ready`, as the other widgets do.
 *   - It follows an intent update like the other widgets (UpdateIntentHook): the router loads the
 *     new payment's data, the form is reopened when the vault session changes, and the next
 *     confirm pays the new payment.
 */
@react.component
let make = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let {strategy} = React.useContext(CardStrategyContext.cardStrategyContext)
  let (clientData, _, _) = React.useContext(AllApiDataContextNew.allApiDataContext)
  let redirectHook = AllPaymentHooks.useRedirectHook()
  let retrievePayment = AllPaymentHooks.useRetrieveHook()
  let logger = LoggerHook.useLoggerHook()

  let rootTag = nativeProp.rootTag
  let cardForm = nativeProp.cardForm

  let reportError = error => HyperModule.emitPaymentEvent(rootTag, "error", error->errorJson)
  let report = result => HyperModule.notifyWidgetPaymentResult(rootTag, result)
  let notifyNotReady = UseWidgetActions.useNotifyNotReady()
  let intentUpdating = () =>
    nativeProp.sdkParams.sessionTag->Option.mapOr(false, sessionTag =>
      SessionStore.stateOf(~sessionTag).updating
    )

  /* Each descriptor is opened, and each refusal reported, once. */
  let opened = React.useRef("")
  let refused = React.useRef("")
  React.useEffect2(() => {
    switch (strategy, cardForm) {
    | (Pending, _) => ()
    | (VaultCard(vaultDetails), Some(form)) =>
      if HyperVaultRelay.isAvailable() {
        let descriptor =
          descriptorOf(
            ~formId=form.formId,
            ~publishableKey=nativeProp.hyperswitchConfig.publishableKey,
            ~profileId=nativeProp.hyperswitchConfig.profileId,
            ~environment=nativeProp.hyperswitchConfig.environment,
            ~vaultDetails,
            ~appearance=form.appearance,
            ~locale=form.locale,
            ~customEndpoints=?nativeProp.hyperswitchConfig.customEndpoints->Option.map(
              vaultEndpointsOf,
            ),
          )->JSON.stringify
        if opened.current !== descriptor {
          opened.current = descriptor
          rootTag->HyperVaultRelay.openVaultForm(descriptor)
        }
      } else if refused.current !== "relay" {
        refused.current = "relay"
        reportError(sdkNotReady("This host cannot show hosted card fields."))
      }
    | (_, None) =>
      if refused.current !== "form" {
        refused.current = "form"
        reportError(sdkNotReady("No card form is attached to this widget."))
      }
    | (strategy, Some(_)) =>
      refusalOf(strategy)->Option.forEach(error =>
        if refused.current !== error.code {
          refused.current = error.code
          reportError(error)
        }
      )
    }
    None
  }, (strategy, cardForm))

  let inFlight = React.useRef(false)
  /* What a tokenize's continuation checks just before it confirms (P: the token may arrive late). */
  let mounted = React.useRef(true)
  React.useEffect0(() => {
    mounted.current = true
    Some(() => mounted.current = false)
  })
  let latestProp = React.useRef(nativeProp)
  latestProp.current = nativeProp
  /* The session store records an intent switch at once; the widget's props follow on a later
     render. A token arriving in between must not pay the payment that was replaced. */
  /* SessionStore's switch count: it moves at once on every intent switch, including an update
     that keeps the same payment (whose /client data the router then reloads). */
  let intentRevision = () =>
    nativeProp.sdkParams.sessionTag->Option.mapOr(0, sessionTag =>
      SessionStore.stateOf(~sessionTag).revision
    )
  let switchedAway = (~credentials) =>
    nativeProp.sdkParams.sessionTag->Option.mapOr(false, sessionTag =>
      switch SessionStore.stateOf(~sessionTag).switched {
      | Some(config) =>
        PaymentUtils.getSessionCredentialsKey({...latestProp.current, paymentSessionConfig: config}) !==
          credentials
      | None => false
      }
    )

  let confirmWith = (tokenized: tokenized, ~data: ClientResponseType.clientResponse, ~attempt) => {
    /*
     * Each attempt is settled once, with its attempt number. A second report for the same attempt
     * (a 3DS path that reports twice) is dropped here, and the host drops a result that names an
     * earlier attempt, so a late reply never settles the merchant's next confirm.
     */
    let settled = ref(false)
    let finish = (result: HyperModule.exitResultPayload) =>
      if !settled.contents {
        settled := true
        inFlight.current = false
        report({...result, attempt})
      }
    /*
     * The outcome is reported only once it is known (CardWidgetFlow.standingOf). A status that
     * settles nothing is reconciled first: the payment is retrieved, synced with the processor
     * (force_sync), and its own status decides. That covers a browser cancel (the bank may have
     * approved before the payer closed the tab), a browser return that carries no status, a
     * confirm whose response was lost (the server may have taken the payment), and any status a
     * host would not know. What the backend cannot settle is an unknown outcome, never a failure
     * a merchant would retry, and never a success.
     */
    /* [apiError]: the error a confirm's response carried without a payment status (IR_16, a
       server error, a validation error). Reported only once the backend says nothing was paid. */
    let reconcile = (~afterCancel, ~apiError: option<PaymentConfirmTypes.error>=?) => {
      let apiFailure = () =>
        apiError
        ->Option.filter(error => error.code->Option.getOr("") !== "")
        ->Option.map(error => paymentOutcomeOf({...error, status: "failed"}))
      retrievePayment(
        Types.Payment,
        nativeProp.paymentSessionConfig.clientSecret,
        nativeProp.hyperswitchConfig.publishableKey,
        ~isForceSync=true,
      )
      ->Promise.thenResolve(res => {
        let status = res->Utils.getDictFromJson->Utils.getString("status", "")
        switch standingOf(status) {
        | Done => finish(succeeded(~status))
        | Cancelled => finish(cancelledOutcome())
        | Failed =>
          finish(
            apiFailure()->Option.getOr(
              paymentOutcomeOf({status: "failed", code: "", message: "", type_: ""}),
            ),
          )
        | NotPaid =>
          finish(
            afterCancel ? cancelledOutcome() : apiFailure()->Option.getOr(notPaidOutcome()),
          )
        | Unclear => finish(unknownOutcome)
        }
      })
      ->Promise.catch(_ => {
        finish(unknownOutcome)
        Promise.resolve()
      })
      ->ignore
    }
    let byStanding = (status: string, ~onFailed) =>
      switch standingOf(status) {
      | Done => finish(succeeded(~status))
      | Failed => finish(onFailed())
      | Cancelled => reconcile(~afterCancel=true)
      | NotPaid | Unclear => reconcile(~afterCancel=false)
      }
    let errorCallback = (~errorMessage: PaymentConfirmTypes.error, ~closeSDK as _, ()) =>
      if errorMessage.code === PaymentConfirmTypes.defaultConfirmError.code {
        /* The SDK's own "something went wrong" (an exception, or a retrieve that answered
           nothing): the payment itself may have gone through. */
        reconcile(~afterCancel=false)
      } else {
        byStanding(errorMessage.status->Option.getOr(""), ~onFailed=() =>
          paymentOutcomeOf(errorMessage)
        )
      }
    let responseCallback = (~paymentStatus as _, ~status: PaymentConfirmTypes.error) =>
      byStanding(status.status->Option.getOr(""), ~onFailed=() => paymentOutcomeOf(status))

    let paymentTypeStr = data.intent_data.payment_type_str
    let screen = ReactNative.Dimensions.get(#screen)
    let body = switch tokenized.savedCardToken {
    | Some(paymentToken) =>
      PaymentUtils.generateSavedCardConfirmBody(
        ~nativeProp,
        ~payment_method="card",
        ~payment_token=paymentToken,
        ~savedCardCvv=None,
        ~payment_type_str=paymentTypeStr,
        ~screen_height=screen.height,
        ~screen_width=screen.width,
        ~vaultPaymentMethodData=?tokenized.fragment->Dict.get("payment_method_data"),
      )->Utils.getStringFromRecord
    | None =>
      PaymentUtils.generateCardConfirmBody(
        ~nativeProp,
        ~payment_method_str="card",
        ~payment_method_type="debit",
        ~payment_token=?tokenized.fragment
        ->Dict.get("payment_token")
        ->Option.flatMap(JSON.Decode.string),
        ~payment_method_data=?tokenized.fragment->Dict.get("payment_method_data"),
        ~isVaultedNewCard=true,
        ~payment_type=data.intent_data.payment_type,
        ~payment_type_str=?paymentTypeStr,
        ~appURL=data.intent_data.return_url,
        ~isSaveCardCheckboxVisible=false,
        ~isGuestCustomer=data.intent_data.is_guest_customer,
        ~screen_height=screen.height,
        ~screen_width=screen.width,
        (),
      )
      ->JSON.stringifyAny
      ->Option.getOr("")
    }

    redirectHook(
      ~body,
      ~publishableKey=nativeProp.hyperswitchConfig.publishableKey,
      ~clientSecret=nativeProp.paymentSessionConfig.clientSecret,
      ~errorCallback,
      ~responseCallback,
      ~paymentMethod="card",
      ~isCardPayment=true,
      ~onUnsettled=apiError => reconcile(~afterCancel=false, ~apiError),
      (),
    )->ignore
  }

  let attempt = nativeProp.widgetConfirm->Option.map(confirm => confirm.attempt)->Option.getOr(-1)
  let confirmSavedCardToken =
    nativeProp.widgetConfirm->Option.flatMap(confirm => confirm.savedCardToken)
  let handled = React.useRef(-1)
  React.useEffect1(() => {
    /* A refusal of this attempt carries its number too (confirmWith explains why). */
    let failAttempt = error => report({...failed(error), attempt})
    if attempt >= 0 && handled.current !== attempt {
      handled.current = attempt
      if inFlight.current {
        logger(
          ~logType=WARNING,
          ~value="Card form confirm ignored: one is already running",
          ~category=USER_EVENT,
          ~eventName=VAULT_TOKENIZE,
          (),
        )
      } else {
        switch (strategy, cardForm, clientData) {
        | (_, None, _) => failAttempt(sdkNotReady("No card form is attached to this widget."))
        | _ if intentUpdating() => notifyNotReady()
        | (Pending, _, _) | (VaultCard(_), _, None) => notifyNotReady()
        | (VaultCard(_), Some(form), Some(data)) =>
          inFlight.current = true
          let credentials = PaymentUtils.getSessionCredentialsKey(nativeProp)
          let revision = intentRevision()
          rootTag
          ->HyperVaultRelay.tokenizeVaultForm(form.formId)
          ->Promise.thenResolve(reply =>
            switch outcomeOfReply(reply, ~savedCardToken=?confirmSavedCardToken) {
            | Tokenized(tokenized) =>
              /* The token can arrive after the session closed (the form's surface is gone) or
                 after an intent switch: confirming then would pay with the credentials read
                 before it. Nothing has been sent yet, so the attempt is refused instead. */
              if (
                !mounted.current ||
                PaymentUtils.getSessionCredentialsKey(latestProp.current) !== credentials ||
                intentUpdating() ||
                switchedAway(~credentials) ||
                intentRevision() !== revision
              ) {
                inFlight.current = false
                failAttempt(paymentChanged)
              } else {
                confirmWith(tokenized, ~data, ~attempt)
              }
            | NeedsInput =>
              inFlight.current = false
              failAttempt(validationError)
            | Failed(error) =>
              logger(
                ~logType=ERROR,
                ~value=`Card form tokenize refused: ${error.code}`,
                ~category=USER_ERROR,
                ~eventName=VAULT_TOKENIZE,
                (),
              )
              inFlight.current = false
              failAttempt(error)
            }
          )
          ->Promise.catch(_ => {
            inFlight.current = false
            failAttempt(sdkNotReady("The card form could not be reached."))
            Promise.resolve()
          })
          ->ignore
        | (strategy, Some(_), _) =>
          switch refusalOf(strategy) {
          | Some(error) => failAttempt(error)
          | None => notifyNotReady()
          }
        }
      }
    }
    None
  }, [attempt])

  React.null
}
