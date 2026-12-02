type insets = {
  top: float,
  right: float,
  bottom: float,
  left: float,
}

type metrics

// Insets read off the native window at startup, so the first render already has them.
@module("react-native-safe-area-context")
external initialWindowMetrics: Nullable.t<metrics> = "initialWindowMetrics"

module SafeAreaProvider = {
  @module("react-native-safe-area-context") @react.component
  external make: (
    ~initialMetrics: Nullable.t<metrics>=?,
    ~children: React.element,
  ) => React.element = "SafeAreaProvider"
}

@module("react-native-safe-area-context")
external useSafeAreaInsets: unit => insets = "useSafeAreaInsets"

type turboModule

@module("react-native") @scope("TurboModuleRegistry") @return(nullable)
external getTurboModule: string => option<turboModule> = "get"

// Whether react-native-safe-area-context is linked in this app; "RNCSafeAreaContext" is its
// native module. The native SDK always links it. A merchant's React Native app (the wrapper)
// may not, and SafeAreaProvider cannot mount without it, so callers fall back to host insets.
let isLinked = () => getTurboModule("RNCSafeAreaContext")->Option.isSome
