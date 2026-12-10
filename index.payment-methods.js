// First: marks this engine as an SDK engine for the vault's card fields (see the file).
import './src/utility/config/sdkEngineFlag';
import { AppRegistry } from 'react-native';
import {
  FIELD_COMPONENT,
  FORM_COMPONENT,
  FieldRoot,
  FormRoot,
  registerHostedAdapters,
  startCommands,
} from './src/payment-methods/hosted';

// Each root inside an error boundary: a render error is reported to its native
// owner (PM_FORM_ERROR / PM_FIELD_ERROR) instead of ending the app.
AppRegistry.registerComponent(FORM_COMPONENT, () => FormRoot);
AppRegistry.registerComponent(FIELD_COMPONENT, () => FieldRoot);

// The Hyperswitch vault with each field in a root of its own. Registered here
// and nowhere else: <CardForm> users keep the adapter they have always had.
registerHostedAdapters();
startCommands();
