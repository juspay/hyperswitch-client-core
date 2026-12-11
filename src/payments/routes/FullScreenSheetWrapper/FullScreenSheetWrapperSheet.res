open ReactNative
open Style

@react.component
let make = (~children, ~isLoading, ~renderScrollView, ~isSavedPaymentScreen) => {
  let (loading, setLoading) = React.useContext(LoadingContext.loadingContext)
  let insets = SafeAreaContext.useSafeAreaInsets()
  let handleSuccessFailure = HandleSuccessFailureHook.useHandleSuccessFailure()
  let onModalClose = React.useCallback0(() => {
    setLoading(PaymentCancelled)
    setTimeout(() => {
      handleSuccessFailure(
        ~apiResStatus=PaymentConfirmTypes.defaultCancelError,
        ~closeSDK=true,
        ~reset=false,
        (),
      )
    }, 300)->ignore
  })
  let {paymentSheetOverlay, bgColor} = ThemebasedStyle.useThemeBasedStyle()

  let entranceGate = React.useContext(EntranceGate.context)
  let sheetFlex = AnimatedValue.useAnimatedValue(0.)
  React.useEffect0(() => {
    entranceGate->EntranceGate.arm
    Animated.timing(
      sheetFlex,
      {
        toValue: {1.->Animated.Value.Timing.fromRawValue},
        isInteraction: true,
        useNativeDriver: false,
      },
    )->Animated.start(~endCallback=_ => entranceGate->EntranceGate.settle)
    None
  })

  let heightPosition = AnimatedValue.useAnimatedValue(0.)
  React.useEffect1(() => {
    if loading == LoadingContext.PaymentCancelled || loading == LoadingContext.PaymentSuccess {
      Animated.timing(
        heightPosition,
        {
          toValue: {
            1000.->Animated.Value.Timing.fromRawValue
          },
          isInteraction: true,
          useNativeDriver: true,
          delay: 0.,
          duration: 300.,
          easing: Easing.linear,
        },
      )->Animated.start
    }
    None
  }, [loading])

  <View
    style={s({
      flex: 1.,
      alignContent: #"flex-end",
      backgroundColor: paymentSheetOverlay,
      justifyContent: #"flex-end",
      paddingTop: (insets.top +. SafeAreaContext.topGap)->dp,
      paddingLeft: insets.left->dp,
      paddingRight: insets.right->dp,
    })}>
    <GlobalBanner />
    <Animated.View
      style={s({
        flexGrow: {sheetFlex->Animated.StyleProp.float},
        maxHeight: 100.->pct,
        minWidth: 302.->dp,
      })}>
      <Animated.View
        style={s({
          transform: [translateY(~translateY=heightPosition->Animated.StyleProp.size)],
          flexGrow: 1.,
          maxHeight: 100.->pct,
        })}>
        <CustomView onDismiss=onModalClose sheetBackground=bgColor>
          <CustomView.Wrapper onModalClose isLoading renderScrollView isSavedPaymentScreen>
            {children}
          </CustomView.Wrapper>
        </CustomView>
      </Animated.View>
    </Animated.View>
    <LoadingOverlay />
  </View>
}
