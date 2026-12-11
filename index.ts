import 'react-native-gesture-handler';

// As early as possible, before anything else can throw.
import { initSentry } from './src/lib/sentry';
initSentry();

// Patch Event constants to be writable before React Native's class initializers run
// (RN 0.81 uses loose-mode Babel transforms that do `Event.NONE = 0` via [[Set]],
// which fails because the global Event has these as non-writable inherited properties)
if (typeof globalThis !== 'undefined' && (globalThis as any).Event) {
  const E = (globalThis as any).Event;
  for (const prop of ['NONE', 'CAPTURING_PHASE', 'AT_TARGET', 'BUBBLING_PHASE'] as const) {
    for (const target of [E, E.prototype]) {
      if (target && Object.prototype.hasOwnProperty.call(target, prop)) {
        Object.defineProperty(target, prop, { writable: true, configurable: true });
      }
    }
  }
}

import { registerRootComponent } from 'expo';

// Imported for its side effect: the module calls TaskManager.defineTask at
// global scope. A background launch runs this file but never mounts App, so
// the task has to be defined here — before registerRootComponent — or the OS
// wakes the app to run a task that isn't defined yet.
import './src/tasks/presenceTask';
import './src/tasks/screenTimeIOSTask';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
