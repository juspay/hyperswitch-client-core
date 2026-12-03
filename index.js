// First: marks this engine as an SDK engine for the vault's card fields (see the file).
import './src/utility/config/sdkEngineFlag';
import { AppRegistry } from 'react-native';
import NewApp, { HeadlessApp } from './src/routes/Update';
import { name as appName, headless } from './app.json';

AppRegistry.registerComponent(appName, () => NewApp);

// Viewless surface on both platforms: prerender() on Android, detached root view on iOS.
AppRegistry.registerComponent(headless, () => HeadlessApp);
