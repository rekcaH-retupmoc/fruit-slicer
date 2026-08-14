// MUST be the first import in the app entry file. react-native-gesture-handler
// patches the RN event system on load, and anything that renders before this
// runs will not receive gesture events.
import 'react-native-gesture-handler';

import { registerRootComponent } from 'expo';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
