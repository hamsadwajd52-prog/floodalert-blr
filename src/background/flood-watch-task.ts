// Side-effect module, imported first by the app entry (index.ts).
// Background tasks must be defined at module scope when the JS bundle loads:
// Android can start the app headless just to run the flood check, and then no
// screen or layout is ever mounted.
import { configureNotificationHandler, defineFloodWatchTask } from '@/lib/flood-watch';

defineFloodWatchTask();
configureNotificationHandler();
