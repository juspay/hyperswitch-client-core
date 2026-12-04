module Native = {
  @module("./HyperHeadlessNative")
  external getPaymentSession: (int, JSON.t, JSON.t, array<JSON.t>, JSON.t => unit) => unit =
    "getPaymentSession"
  @module("./HyperHeadlessNative")
  external updateWalletSupport: (int, bool) => unit = "updateWalletSupport"
  @module("./HyperHeadlessNative")
  external exitHeadless: (int, HyperModule.exitResultPayload) => unit = "exitHeadless"
}

let getPaymentSession = Native.getPaymentSession
let updateWalletSupport = Native.updateWalletSupport
let exitHeadless = Native.exitHeadless
