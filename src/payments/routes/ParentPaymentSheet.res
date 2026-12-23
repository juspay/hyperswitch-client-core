// Wallet buttons reach this component as rendered elements, keyed by payment method type.
let getElementKey = (element: React.element): option<string> => {
  let keyed: {"key": Nullable.t<string>} = element->Obj.magic
  keyed["key"]->Nullable.toOption
}

@react.component
let make = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let (clientData, _, _) = React.useContext(AllApiDataContextNew.allApiDataContext)
  let {sheetType} = React.useContext(DynamicFieldsContext.dynamicFieldsContext)
  let logger = LoggerHook.useLoggerHook()

  let (tabArr, elementArr, giftCardArr) = AllApiDataModifier.usePaymentMethodModifier()

  let localeObject = GetLocale.useGetLocalObj()

  let displayInSeparateScreen = nativeProp.configuration.paymentMethodLayout.savedMethodCustomization.groupingBehavior.displayInSeparateScreen

  let (isSavedPaymentScreen, setIsSavedPaymentScreen) = React.useState(_ => displayInSeparateScreen)
  let setIsSavedPaymentScreen = React.useCallback1(isSaved => {
    setIsSavedPaymentScreen(_ => isSaved)
  }, [setIsSavedPaymentScreen])

  let (confirmButtonData, setConfirmButtonData) = React.useState(_ =>
    GlobalConfirmButton.defaultConfirmButtonData
  )
  let setConfirmButtonData = React.useCallback1(confirmButtonData => {
    setConfirmButtonData(_ => confirmButtonData)
  }, [setConfirmButtonData])

  UseWidgetActions.useWidgetActions(~confirmButtonData)

  React.useEffect1(() => {
    let hasNoSavedMethods = switch clientData {
    | Some(data) => data.customer_payment_methods->Array.length === 0
    | None => false
    }
    if hasNoSavedMethods {
      setIsSavedPaymentScreen(false)
    }
    None
  }, [clientData])

  let isLoading = React.useMemo2(() => {
    if nativeProp.configuration.allowsDelayedPaymentMethods {
      !(clientData->Option.isSome)
    } else {
      confirmButtonData.loading
    }
  }, (clientData, confirmButtonData))

  LoggerHook.useSdkLoadingLog(~isLoading)
  LoggerHook.useSdkReadyLog(~isReady=!isLoading && clientData->Option.isSome)

  // Log the SDK's method lists initially and when they change, independently of ready.
  let lastLoggedMethods = React.useRef(None)
  React.useEffect5(() => {
    switch clientData {
    | Some(data) if !isLoading =>
      let isSavedScreenShown =
        isSavedPaymentScreen &&
        displayInSeparateScreen &&
        nativeProp.configuration.displaySavedPaymentMethods &&
        sheetType === ButtonSheet &&
        nativeProp.sdkState !== ButtonSheet &&
        nativeProp.sdkState !== WidgetButtonSheet &&
        data.customer_payment_methods->Array.length > 0 &&
        data.intent_data.payment_type !== SETUP_MANDATE
      let methodsLog = LoggerUtils.getPaymentMethodsRenderedLogValue(
        ~componentType=nativeProp->SdkTypes.nativePropComponentType,
        ~paymentMethods=tabArr->Array.map(tab => tab.paymentMethodType),
        ~savedMethods=data.customer_payment_methods->Array.map(savedMethod =>
          savedMethod.payment_method_type
        ),
        ~wallets=elementArr->Array.filterMap(getElementKey),
        ~screen=isSavedScreenShown ? "saved_methods" : "payment_methods",
      )
      if lastLoggedMethods.current !== Some(methodsLog) {
        lastLoggedMethods.current = Some(methodsLog)
        logger(
          ~logType=INFO,
          ~value=methodsLog,
          ~category=USER_EVENT,
          ~eventName=PAYMENT_METHODS_RENDERED,
          (),
        )
      }
    | _ => ()
    }
    None
  }, (clientData, isLoading, tabArr, elementArr, isSavedPaymentScreen))

  <FullScreenSheetWrapper
    isSavedPaymentScreen
    isLoading
    renderScrollView={!(isSavedPaymentScreen && displayInSeparateScreen)}>
    {switch sheetType {
    | ButtonSheet =>
      switch (
        nativeProp.sdkState,
        !nativeProp.configuration.displaySavedPaymentMethods || !displayInSeparateScreen,
      ) {
      | (PaymentSheet, true)
      | (WidgetPaymentSheet, true)
      | (HostedCheckout, true)
      | (TabSheet, true)
      | (WidgetTabSheet, true)
      | (ButtonSheet, _)
      | (WidgetButtonSheet, _) =>
        <PaymentSheet
          setConfirmButtonData
          isLoading={confirmButtonData.loading && clientData->Option.isNone}
          tabArr
          elementArr
          giftCardArr
        />
      | (PaymentSheet, false)
      | (WidgetPaymentSheet, false)
      | (HostedCheckout, false)
      | (WidgetTabSheet, false)
      | (TabSheet, false) =>
        switch clientData->Option.map(data => data.customer_payment_methods) {
        | Some(customerPaymentMethods) =>
          let showSavedScreen =
            customerPaymentMethods->Array.length > 0 &&
              clientData
              ->Option.map(data => data.intent_data.payment_type)
              ->Option.getOr(NORMAL) !== SETUP_MANDATE
          <>
            {isSavedPaymentScreen && showSavedScreen
              ? <SavedPaymentSheet
                  customerPaymentMethods
                  setConfirmButtonData
                  merchantName={clientData
                  ->Option.map(data => data.intent_data.merchant_name)
                  ->Option.getOr(nativeProp.configuration.merchantDisplayName)}
                  maxVisibleItems=6
                  animated=true
                />
              : <PaymentSheet
                  setConfirmButtonData
                  isLoading=confirmButtonData.loading
                  tabArr
                  elementArr
                  giftCardArr
                />}
            <Space height=5. />
            {showSavedScreen
              ? <>
                  <Space height=5. />
                  <ClickableTextElement
                    initialIconName="addwithcircle"
                    updateIconName={Some("cardv1")}
                    text={isSavedPaymentScreen
                      ? localeObject.addPaymentMethodLabel
                      : localeObject.useExisitingSavedCards}
                    isSelected=isSavedPaymentScreen
                    setIsSelected=setIsSavedPaymentScreen
                    textType={TextWrapper.LinkTextBold}
                    size=24.
                    testID={isSavedPaymentScreen
                      ? TestUtils.addNewPaymentMethodTestId
                      : TestUtils.useSavedPaymentMethodsTestId}
                  />
                  <Space height=5. />
                </>
              : React.null}
          </>
        | None => <InitialLoader />
        }
      | _ => React.null
      }
    | DynamicFieldsSheet => <DynamicComponent setConfirmButtonData />
    }}
    <GlobalConfirmButton confirmButtonData />
  </FullScreenSheetWrapper>
}
