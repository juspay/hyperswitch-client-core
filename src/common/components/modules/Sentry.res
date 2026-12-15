type integration = unit

type sentryInitArg = {
  dsn: string,
  environment: string,
  release?: string,
  integrations?: array<integration>,
  tracesSampleRate: float,
  tracePropagationTargets?: array<string>,
  replaysSessionSampleRate?: float,
  replaysOnErrorSampleRate?: float,
  enableNative?: bool,
  autoInitializeNativeSdk?: bool,
}

type fallbackArg = {
  error: Exn.t,
  componentStack: array<string>,
  resetError: unit => unit,
}

type props = {fallback: fallbackArg => React.element, children: React.element}

// Sentry v8
type module_ = {
  init: sentryInitArg => unit,
  reactNativeTracingIntegration: unit => integration,
  browserTracingIntegration: unit => integration,
  replayIntegration: unit => integration,
  \"ErrorBoundary": option<React.component<props>>,
  wrap: 'props. React.component<'props> => React.component<'props>,
  flush: unit => Promise.t<unit>,
  close: unit => Promise.t<unit>,
  setTag: (string, string) => unit,
}

@val external require: string => module_ = "require"

let sentryReactNative = switch try {
  require("@sentry/react-native")->Some
} catch {
| _ => None
} {
| Some(mod) => mod
| None => {
    init: _ => (),
    reactNativeTracingIntegration: () => (),
    browserTracingIntegration: () => (),
    replayIntegration: () => (),
    \"ErrorBoundary": None,
    wrap: component => component,
    flush: () => Promise.resolve(),
    close: () => Promise.resolve(),
    setTag: (_, _) => (),
  }
}

module ErrorBoundary = {
  @react.component
  let make: (~fallback: fallbackArg => React.element, ~children: React.element) => React.element = (
    ~fallback,
    ~children,
  ) => {
    switch sentryReactNative.\"ErrorBoundary" {
    | Some(component) =>
      React.createElement(
        component,
        {
          fallback,
          children,
        },
      )
    | None => children
    }
  }
}

let initiateSentry = (~dsn: option<string>, ~environment: string, ~enableNative: bool) => {
  try {
    let integrations =
      ReactNative.Platform.os === #web
        ? [sentryReactNative.browserTracingIntegration(), sentryReactNative.replayIntegration()]
        : [sentryReactNative.reactNativeTracingIntegration()]
    switch dsn {
    | Some(dsn) =>
      sentryReactNative.init({
        dsn,
        release: VersionInfo.version,
        environment,
        integrations,
        tracesSampleRate: 1.0,
        enableNative: ?(enableNative ? None : Some(false)),
        autoInitializeNativeSdk: ?(enableNative ? None : Some(false)),
      })
    | None => ()
    }
  } catch {
  | _ => ()
  }
}

let setPaymentTags = (~paymentId: string, ~publishableKey: string) => {
  try {
    if paymentId !== "" {
      sentryReactNative.setTag("payment_id", paymentId)
    }
    if publishableKey !== "" {
      sentryReactNative.setTag("publishable_key", publishableKey)
    }
  } catch {
  | _ => ()
  }
}

// Fire and forget. Telemetry must never delay dismissal, and the client is
// never closed here: it lives as long as the host, which outlives any one sheet.
let flushSentry = () => sentryReactNative.flush()->Promise.catch(_ => Promise.resolve())->ignore

@val @scope(("process", "env")) external sentryDsn: option<string> = "SENTRY_DSN"
@val @scope(("process", "env")) external sentryEnv: string = "SENTRY_ENV"
@val @scope(("process", "env")) external sentryEnableNative: option<string> = "SENTRY_ENABLE_NATIVE"

let withSentry = component =>
  switch sentryDsn {
  | Some(dsn) if dsn !== "" =>
    initiateSentry(
      ~dsn=Some(dsn),
      ~environment=sentryEnv,
      ~enableNative=sentryEnableNative !== Some("false"),
    )
    sentryReactNative.wrap(component)
  | _ => component
  }
