module App = {
  open ReactNative
  open Style

  @react.component
  let make = () => {
    let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
    let logUserInteracted = LoggerHook.useLogUserInteracted()

    <View
      style={s({flex: 1.})}
      onStartShouldSetResponderCapture={_ => {
        logUserInteracted()
        false
      }}>
      {WebKit.platform === #android && nativeProp.sdkState === PaymentSheet
        ? <StatusBar translucent=true backgroundColor="transparent" />
        : React.null}
      <NavigationRouter />
    </View>
  }
}

@react.component
let make = (~props, ~rootTag) => {
  <ErrorBoundary rootTag level=FallBackScreen.Top>
    <ContextWrapper props rootTag>
      <PortalHost>
        <App />
      </PortalHost>
    </ContextWrapper>
  </ErrorBoundary>
}
