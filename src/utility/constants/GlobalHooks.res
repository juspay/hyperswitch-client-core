open EnvTypes

let backendPath = "/api"
let logsPath = "/api/logs/sdk"
let assetsPath = "/assets/v2"

let warnedEndpoints = Set.make()

// A custom endpoint is used only when the whole URL is well formed: https (http too with sandbox or
// integ keys, so local servers keep working), then a host name, IPv4 address or [IPv6] address, an
// optional port from 1 to 65535, and after that only an optional path, query or fragment. No
// credentials, spaces or control characters. The payment-method session code applies the same rule
// (src/payment-methods/session/endpointPolicy.ts); both run the same test cases.
let isWellFormedEndpoint: (string, bool) => bool = %raw(`
  function (endpoint, allowHttp) {
    if (typeof endpoint !== "string") return false;
    var match = /^(https?):\/\/([^\/?#\s]+?)(?::(\d{1,5}))?(?:[\/?#][^\s\x00-\x1f\x7f]*)?$/i.exec(endpoint);
    if (!match) return false;
    if (match[1].toLowerCase() === "http" && !allowHttp) return false;
    if (match[3] !== undefined) {
      var port = Number(match[3]);
      if (port < 1 || port > 65535) return false;
    }
    var host = match[2];
    if (host.charAt(0) === "[") return /^\[(?=[^\]]*:[^\]]*:)[0-9a-f:.]+\]$/i.test(host);
    if (/^[\d.]+$/.test(host)) {
      return /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/.test(host);
    }
    return host.length <= 253 &&
      /^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?)*$/i.test(host);
  }
`)

// Never in production: plain http. A rejected endpoint is ignored and the default one is used.
let isAllowedEndpoint = (~environment: GlobalVars.envType, endpoint) => {
  let allowed = endpoint->isWellFormedEndpoint(environment !== PROD)
  if !allowed && !(warnedEndpoints->Set.has(endpoint)) {
    warnedEndpoints->Set.add(endpoint)
    Console.warn(
      `Hyperswitch: ignoring custom endpoint "${endpoint}". Use a complete https:// URL (http:// is only allowed with sandbox keys).`,
    )
  }
  allowed
}

// The endpoint as the merchant configured it, before isAllowedEndpoint.
let getConfiguredEndpoint = (~urlType, ~customEndpoints: SdkTypes.customEndpointsConfig) =>
  switch urlType {
  | #backend =>
    customEndpoints.overrideEndpoints
    ->Option.map(endpoints => endpoints.customBackendEndpoint)
    ->Option.getOr(customEndpoints.commonEndpoint->Option.map(endpoint => endpoint ++ backendPath))
  | #logs =>
    customEndpoints.overrideEndpoints
    ->Option.map(endpoints => endpoints.customLoggingEndpoint)
    ->Option.getOr(customEndpoints.commonEndpoint->Option.map(endpoint => endpoint ++ logsPath))
  | #assets =>
    customEndpoints.overrideEndpoints
    ->Option.map(endpoints => endpoints.customAssetEndpoint)
    ->Option.getOr(customEndpoints.commonEndpoint->Option.map(endpoint => endpoint ++ assetsPath))
  }

let getUrlFromNativeProp = (
  ~urlType,
  ~customEndpoints: SdkTypes.customEndpointsConfig,
  ~environment,
) =>
  getConfiguredEndpoint(~urlType, ~customEndpoints)->Option.filter(endpoint =>
    isAllowedEndpoint(~environment, endpoint)
  )

let getDefaultBaseUrl = (~urlType, ~environment: GlobalVars.envType) => {
  switch urlType {
  | #assets =>
    switch environment {
    | PROD => process.env["PROD_ASSETS_END_POINT"] ++ assetsPath
    | SANDBOX => process.env["SANDBOX_ASSETS_END_POINT"] ++ assetsPath
    | INTEG => process.env["INTEG_ASSETS_END_POINT"] ++ assetsPath
    }
  | #logs =>
    switch environment {
    | PROD => process.env["HYPERSWITCH_PRODUCTION_URL"] ++ logsPath
    | SANDBOX => process.env["HYPERSWITCH_SANDBOX_URL"] ++ logsPath
    | INTEG => process.env["HYPERSWITCH_INTEG_URL"] ++ logsPath
    }
  | #backend =>
    switch environment {
    | PROD => process.env["HYPERSWITCH_PRODUCTION_URL"] ++ backendPath
    | SANDBOX => process.env["HYPERSWITCH_SANDBOX_URL"] ++ backendPath
    | INTEG => process.env["HYPERSWITCH_INTEG_URL"] ++ backendPath
    }
  }
}

let getUrl = (~customEndpoints, ~urlType, ~environment) => {
  switch switch customEndpoints {
  | Some(customEndpoints) => getUrlFromNativeProp(~customEndpoints, ~urlType, ~environment)
  | None => None
  } {
  | Some(endpoint) => endpoint
  | None => getDefaultBaseUrl(~urlType, ~environment)
  }
}

let useGetBaseUrl = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  () =>
    getUrl(
      ~customEndpoints=nativeProp.hyperswitchConfig.customEndpoints,
      ~urlType=#backend,
      ~environment=nativeProp.hyperswitchConfig.environment,
    )
}

let useGetAssetUrlWithVersion = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  () =>
    getUrl(
      ~customEndpoints=nativeProp.hyperswitchConfig.customEndpoints,
      ~urlType=#assets,
      ~environment=nativeProp.hyperswitchConfig.environment,
    )
}

// Remote logging follows what the merchant configured, whether or not it is accepted: its own
// logging endpoint (none if that is rejected), none when only a backend is configured, and the
// hosted logger only when no endpoint is configured at all.
let getLoggingUrl = (~customEndpoints, ~environment) => {
  switch (
    getConfiguredEndpoint(~urlType=#backend, ~customEndpoints),
    getConfiguredEndpoint(~urlType=#logs, ~customEndpoints),
  ) {
  | (_, Some(_)) => getUrlFromNativeProp(~urlType=#logs, ~customEndpoints, ~environment)
  | (Some(_), None) => None
  | (None, None) => Some(getDefaultBaseUrl(~urlType=#logs, ~environment))
  }
}

let useGetLoggingUrl = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  () =>
    getLoggingUrl(
      ~customEndpoints=nativeProp.hyperswitchConfig.customEndpoints->Option.getOr(
        SdkTypes.defaultCustomEndpointsConfig,
      ),
      ~environment=nativeProp.hyperswitchConfig.environment,
    )
}
