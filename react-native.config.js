module.exports = {
  assets: ['./assets/fonts/'],
  project: {
    android: {
      appName: 'demo-app',
    },
  },
  dependencies: {
    /*
     * JavaScript only here. The SDKs draw the vault's plain card fields in their own engine
     * (src/utility/config/sdkEngineFlag.js), so the vault's native part (its fields' views and the
     * engine it starts for merchant apps) is not linked into the Android or iOS SDK.
     */
    '@juspay-tech/react-native-hyperswitch-vault': {
      platforms: {
        android: null,
        ios: null,
      },
    },
  },
};
