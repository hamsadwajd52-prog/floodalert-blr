// Side-effect module, imported first by the app entry (index.ts).
// Background tasks must be defined at module scope when the JS bundle loads:
// Android can start the app headless just to run the flood check, and then no
// screen or layout is ever mounted.
import {
  configureNotificationHandler,
  defineFloodWatchTask,
  floodWatchSupported,
  nativeAlertModules,
} from '@/lib/flood-watch';

if (__DEV__) {
  // Shows in the `npx expo start` terminal: tells an outdated development
  // build (missing native modules) apart from a code problem.
  const modules = nativeAlertModules();
  const missing = Object.keys(modules).filter((name) => !modules[name]);
  console.log(
    `[FloodAlert] alert modules: ${floodWatchSupported ? 'all present' : `missing ${missing.join(', ') || '(web)'}`}`,
  );
}

defineFloodWatchTask();
configureNotificationHandler();
