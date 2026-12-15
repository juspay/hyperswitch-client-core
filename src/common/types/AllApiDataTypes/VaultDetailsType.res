include ApiVaultDetails

let environmentName = (env: Environment.envType) =>
  switch env {
  | INTEG => "INTEG"
  | SANDBOX => "SANDBOX"
  | PROD => "PROD"
  }

let toCardFormProp = (details: vaultDetails, ~environment: Environment.envType): JSON.t => {
  let data = switch details.config {
  | HyperswitchVault({sdkAuthorization}) =>
    [
      ("sdkAuthorization", sdkAuthorization->JSON.Encode.string),
      ("environment", environment->environmentName->JSON.Encode.string),
    ]->Dict.fromArray
  | VgsVault({vaultId, environment}) =>
    let arr = [("vaultId", vaultId->JSON.Encode.string)]
    environment->Option.forEach(v => arr->Array.push(("environment", v->JSON.Encode.string)))
    arr->Dict.fromArray
  }
  [("vaultType", details.vaultTypeStr->JSON.Encode.string), ("vaultData", data->JSON.Encode.object)]
  ->Dict.fromArray
  ->JSON.Encode.object
}
