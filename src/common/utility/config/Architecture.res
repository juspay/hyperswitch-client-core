type fabricUIManager

type global = {
  nativeFabricUIManager?: fabricUIManager,
  @as("RN$Bridgeless") bridgeless?: bool,
}

@val external global: global = "globalThis"

let isFabric = global.nativeFabricUIManager->Option.isSome

let isBridgeless = global.bridgeless->Option.getOr(false)

let isNewArch = isFabric || isBridgeless
