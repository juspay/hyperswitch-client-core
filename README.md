# Hyperswitch Client Core

This repository hosts the essential components of the Hyperswitch SDK, which supports various platforms. Directly cloning this repository allows immediate access to a web-compatible version of the SDK.

> **Important:** The official Hyperswitch Web SDK is maintained separately. Visit [this link](https://github.com/juspay/hyperswitch-web) for details.

The `hyperswitch-client-core` is designed to function within a git submodule framework, facilitating integration with iOS, Android, React Native, Flutter, and Web platforms.

## Prerequisites

- Node.js `^22.23.4`, `^24.22.1` or `>=26.12.1`
- Yarn 3.6.4, provided through corepack:

```sh
corepack enable
```

## Setup

### Submodules

The repository uses three submodules:

| Path          | Repository                                                                   |
| ------------- | ---------------------------------------------------------------------------- |
| `android`     | [hyperswitch-sdk-android](https://github.com/juspay/hyperswitch-sdk-android) |
| `ios`         | [hyperswitch-sdk-ios](https://github.com/juspay/hyperswitch-sdk-ios)         |
| `shared-code` | [hyperswitch-sdk-utils](https://github.com/juspay/hyperswitch-sdk-utils)     |

```sh
git submodule update --init --recursive
```

### Installing Dependencies

```sh
yarn install
```

### Environment Variables

Copy the template and fill in the values:

```sh
cp .env.example .env
```

```.env
# Hyperswitch API URLs for different environments
HYPERSWITCH_PRODUCTION_URL=
HYPERSWITCH_SANDBOX_URL=
HYPERSWITCH_INTEG_URL=

# Path for SDK logs
HYPERSWITCH_LOGS_PATH="/logs/sdk"

# Asset endpoints for different environments
PROD_ASSETS_END_POINT=
SANDBOX_ASSETS_END_POINT=
INTEG_ASSETS_END_POINT=

# Hyperswitch API keys & profile
HYPERSWITCH_PUBLISHABLE_KEY=
HYPERSWITCH_SECRET_KEY=
PROFILE_ID=
HYPERSWITCH_CUSTOMER_ID=

# Profile and monitoring configuration
SENTRY_DSN=
SENTRY_ENV=
SENTRY_ENABLE_NATIVE=

# ClickToPay SDK configuration
CTP_CUSTOMER_ID=
CTP_CUSTOMER_EMAIL=

# Netcetera SDK configuration
NETCETERA_SDK_API_KEY=""
```

To obtain the API keys, visit the [Hyperswitch dashboard](https://app.hyperswitch.io/dashboard/register).

## Running Locally

### Start the servers

Launch two terminal instances:

```sh
yarn run server     # Mock server on port 5252
yarn run re:start   # ReScript compiler in watch mode
```

### Starting the Metro Server

For native app development:

```sh
yarn run start
```

### Launching the Playground

| Platform | Command                                                      |
| -------- | ------------------------------------------------------------ |
| Web      | `yarn run web` (http://localhost:8082)                       |
| Web demo | `yarn run web:demo` (web, mock server and demo app together) |
| Android  | `yarn run android`                                           |
| iOS      | `yarn run pod`, then `yarn run ios`                          |

`yarn run pod` generates the Xcode project and installs the pods. Run it once after cloning and whenever the iOS dependencies change.

Upon successful setup, your application should be operational on your Android Emulator or iOS Simulator, assuming the emulator or simulator is configured properly. Additionally, the application can be executed directly from Android Studio or Xcode.

Android debug builds load the JavaScript from Metro; release builds load the packaged bundle or an over-the-air update.

### Setup iOS local development

The `HyperswitchSource` key in `ios/hyperswitch/Info.plist` selects where the bundle loads from:

| Value         | Description                                                                   |
| :------------ | :---------------------------------------------------------------------------- |
| `LocalHosted` | Load the bundle from the Metro server                                         |
| `LocalBundle` | Load the bundle copied into the app                                           |
| Not set       | Load the latest over-the-air update, otherwise the bundle packaged in the SDK |

The demo app sets `LocalHosted`.

### How to set variables

During local development, you may need to set specific variables to configure the SDK's behavior. You can set these variables using Xcode, command line interface (CLI), or any text editor. All changes will be made inside ios folder(submodule).

#### Xcode

Project > Targets > Info
Custom iOS Target Properties

#### CLI

Alternatively, you can leverage the plutil command to modify the Info.plist file directly from the terminal. For example, to set the HyperswitchSource variable, execute the following command:

```shell
plutil -replace HyperswitchSource -string "LocalBundle" Info.plist
```

Info.plist is present in hyperswitch directory.

#### Text Editor

If you prefer a more manual approach, you can open the Info.plist file in a text editor and add or modify the required keys and their corresponding values. For instance:

```
<key>HyperswitchSource</key>
<string>LocalHosted</string>
```

## Project Layout

```
src/
  payments/                    Payment sheet, widgets and headless flows (ReScript)
  payment-method-management/   Saved payment method management (ReScript)
  payment-methods/             Payment methods SDK (TypeScript)
  common/                      Code shared by payments and payment method management
shared-code/sdk-utils/         ReScript shared with hyperswitch-web, including the API layer in api/
web/                Web build (webpack)
maestro/                       End-to-end tests
```

Each SDK has its own entry point and bundle:

| Entry               | Bundle                        | Contents                  |
| ------------------- | ----------------------------- | ------------------------- |
| `index.payments.js` | `hyperswitch.payments.bundle` | Payments                  |
| `index.pm.js`       | `hyperswitch.pm.bundle`       | Payment methods           |
| `index.pmm.js`      | `hyperswitch.pmm.bundle`      | Payment method management |

## Building Bundles

Build the ReScript sources with `yarn run re:build` first, then:

| Command                       | Output                                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------------------------- |
| `yarn run bundle:android`     | `android/hyperswitch-sdk-android/src/main/assets/hyperswitch.payments.bundle`                      |
| `yarn run bundle:android:pm`  | `android/hyperswitch-sdk-android-payment-methods/src/main/assets/hyperswitch.pm.bundle`            |
| `yarn run bundle:android:pmm` | `android/hyperswitch-sdk-android-payment-method-management/src/main/assets/hyperswitch.pmm.bundle` |
| `yarn run bundle:ios`         | `ios/hyperswitchSDK/Core/Resources/hyperswitch.payments.bundle`                                    |
| `yarn run bundle:ios:pm`      | `ios/hyperswitchSDK/PaymentMethods/Resources/hyperswitch.pm.bundle`                                |
| `yarn run bundle:ios:pmm`     | `ios/hyperswitchSDK/PaymentMethodManagement/Resources/hyperswitch.pmm.bundle`                      |
| `yarn run build:web`          | `web/dist/`                                                                                        |

## Testing

```sh
yarn run test           # Jest
yarn run lint           # ESLint
yarn run typecheck:pm   # TypeScript check of src/payment-methods
```

End-to-end tests run with Maestro (`yarn run e2e:server`, then `yarn run e2e:android`). See [maestro/README.md](maestro/README.md).

## Further Docs

- [Android setup](docs/README-android.md)
- [iOS setup](docs/README-ios.md)
- [Security practices](docs/security-practices.md)

## Integration

Get started with our [📚 integration guides](https://docs.hyperswitch.io/hyperswitch-cloud/integration-guide)

## Licenses

- [Hyperswitch Client Core License](LICENSE)
