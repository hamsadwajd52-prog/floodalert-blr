/**
 * Flood alerts for saved places, on the device.
 *
 * A background task (Android WorkManager / iOS BGTaskScheduler) wakes the app
 * roughly every 30 minutes. It fetches live rainfall for the known spots near
 * the user's saved places, reads active community reports, and shows a local
 * notification when a saved place reaches High risk. No push server, account
 * or Firebase project is involved: everything runs on the phone.
 *
 * The decisions (what the risk is, whether to notify) live in watch.ts so
 * they are unit-tested; this file only does I/O.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import type * as BackgroundTaskModule from 'expo-background-task';
import type * as NotificationsModule from 'expo-notifications';
import type * as TaskManagerModule from 'expo-task-manager';
import { Platform } from 'react-native';

import { FLOOD_SPOTS, type FloodSpot } from '@/data/flood-spots';
import { distanceKm } from '@/lib/geo';
import { fetchHourlyRain, findNowIndex } from '@/lib/open-meteo';
import { createReportStore } from '@/lib/report-store';
import { activeReports, combineRisk, reportsNear, worstDepth, type Report } from '@/lib/reports';
import { assessRisk, summarizeRain } from '@/lib/risk';
import {
  alertMessage,
  assessPlace,
  parseSavedPlaces,
  planAlerts,
  WATCH_RADIUS_KM,
  type AlertLog,
  type PlaceRisk,
  type SavedPlace,
  type SpotRisk,
} from '@/lib/watch';

export const FLOOD_WATCH_TASK = 'floodalert-watch';
const CHANNEL_ID = 'flood-alerts';
const CHECK_EVERY_MINUTES = 30;

const PLACES_KEY = 'floodalert.saved-places.v1';
const ALERT_LOG_KEY = 'floodalert.alert-log.v1';
const LAST_CHECK_KEY = 'floodalert.last-check.v1';

// ---- Native modules ------------------------------------------------------
//
// The alert libraries are loaded lazily. Importing them throws when the
// installed app binary predates them (an old development build), and that
// would take the whole app down at startup. Instead, alerts are reported as
// unavailable and everything else keeps working.

const NATIVE_MODULES = [
  'ExpoTaskManager',
  'ExpoBackgroundTask',
  'ExpoNotificationScheduler',
  'ExpoNotificationPresenter',
  'ExpoNotificationChannelManager',
  'ExpoNotificationPermissionsModule',
  'ExpoNotificationsEmitter',
  'ExpoNotificationsHandlerModule',
] as const;

/** Which alert-related native modules this app binary contains. */
export function nativeAlertModules(): Record<string, boolean> {
  if (Platform.OS === 'web') return {};
  return Object.fromEntries(NATIVE_MODULES.map((name) => [name, requireOptionalNativeModule(name) !== null]));
}

export const floodWatchSupported =
  (Platform.OS === 'android' || Platform.OS === 'ios') && Object.values(nativeAlertModules()).every(Boolean);

/** Why alerts can't be used here, or null when they can. */
export const floodWatchUnavailableReason: string | null = floodWatchSupported
  ? null
  : Platform.OS === 'android' || Platform.OS === 'ios'
    ? 'Alerts need the latest version of the app. Install the newest build to turn them on.'
    : 'Alerts work in the Android and iOS apps.';

/* eslint-disable @typescript-eslint/no-require-imports -- lazy on purpose, see above */
const TaskManager = (): typeof TaskManagerModule => require('expo-task-manager');
const BackgroundTask = (): typeof BackgroundTaskModule => require('expo-background-task');
const Notifications = (): typeof NotificationsModule => require('expo-notifications');
/* eslint-enable @typescript-eslint/no-require-imports */

// ---- Storage -------------------------------------------------------------

export async function loadSavedPlaces(): Promise<SavedPlace[]> {
  return parseSavedPlaces(await AsyncStorage.getItem(PLACES_KEY));
}

export async function storeSavedPlaces(places: readonly SavedPlace[]): Promise<void> {
  await AsyncStorage.setItem(PLACES_KEY, JSON.stringify(places));
}

async function loadAlertLog(): Promise<AlertLog> {
  try {
    const value: unknown = JSON.parse((await AsyncStorage.getItem(ALERT_LOG_KEY)) ?? '{}');
    return value && typeof value === 'object' ? (value as AlertLog) : {};
  } catch {
    return {};
  }
}

export type LastCheck = { at: string; ok: boolean; sent: number };

export async function loadLastCheck(): Promise<LastCheck | null> {
  try {
    const raw = await AsyncStorage.getItem(LAST_CHECK_KEY);
    return raw ? (JSON.parse(raw) as LastCheck) : null;
  } catch {
    return null;
  }
}

// ---- Notifications -------------------------------------------------------

/** Show alerts as banners even while the app is open. */
export function configureNotificationHandler(): void {
  if (!floodWatchSupported) return;
  Notifications().setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications().setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Flood alerts',
    description: 'When a saved place reaches High flood risk',
    importance: Notifications().AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
  });
}

/** Ask for notification permission. Android 13+ only prompts once a channel exists. */
export async function requestAlertPermission(): Promise<boolean> {
  if (!floodWatchSupported) return false;
  await ensureChannel();
  const current = await Notifications().getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications().requestPermissionsAsync()).granted;
}

export async function showAlert(risk: PlaceRisk, prefix = ''): Promise<void> {
  if (!floodWatchSupported) return;
  await ensureChannel();
  const { title, body } = alertMessage(risk, prefix);
  await Notifications().scheduleNotificationAsync({
    content: { title, body, data: { url: '/alerts', placeId: risk.place.id } },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
  });
}

/**
 * Call `onOpen` with the screen path when the user taps a flood alert,
 * including the tap that launched the app. Returns an unsubscribe function.
 */
export function subscribeToAlertTaps(onOpen: (path: string) => void): () => void {
  if (!floodWatchSupported) return () => {};
  const notifications = Notifications();
  const open = (notification: NotificationsModule.Notification) => {
    const url = notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) {
      onOpen(url);
      notifications.clearLastNotificationResponse();
    }
  };
  const last = notifications.getLastNotificationResponse();
  if (last?.notification) open(last.notification);
  const subscription = notifications.addNotificationResponseReceivedListener((response) => open(response.notification));
  return () => subscription.remove();
}

// ---- The check -----------------------------------------------------------

/** Known spots that matter to at least one saved place. */
function spotsNear(places: readonly SavedPlace[]): FloodSpot[] {
  return FLOOD_SPOTS.filter((spot) =>
    places.some((p) => p.spotId === spot.id || distanceKm(p, spot) <= WATCH_RADIUS_KM),
  );
}

async function liveSpotRisks(spots: readonly FloodSpot[], reports: readonly Report[], now: Date): Promise<SpotRisk[]> {
  if (spots.length === 0) return [];
  const series = await fetchHourlyRain(spots);
  return spots.map((spot, i) => {
    const nowIndex = findNowIndex(series[i].times, now);
    const rainfall = nowIndex >= 0 ? assessRisk(summarizeRain(series[i].precipitation, nowIndex), spot.vulnerability) : null;
    const combined = combineRisk(rainfall, worstDepth(reportsNear(reports, spot)));
    return { id: spot.id, name: spot.name, latitude: spot.latitude, longitude: spot.longitude, level: combined?.level ?? null };
  });
}

/**
 * Check every saved place against live data and notify where needed.
 * Used by the background task and by "Check now". Never uses simulated rain.
 */
export async function runFloodWatch(now: Date = new Date()): Promise<{ sent: number; risks: PlaceRisk[] }> {
  try {
    const places = await loadSavedPlaces();
    if (places.length === 0) {
      await AsyncStorage.setItem(LAST_CHECK_KEY, JSON.stringify({ at: now.toISOString(), ok: true, sent: 0 }));
      return { sent: 0, risks: [] };
    }

    // Reports are a bonus: a failed fetch should not block rain-based alerts.
    const reports = activeReports(await createReportStore().list().catch(() => [] as Report[]), now);
    const spots = await liveSpotRisks(spotsNear(places), reports, now);
    const risks = places.map((place) => assessPlace(place, spots, reports));

    const { toSend, log } = planAlerts(risks, await loadAlertLog(), now);
    for (const risk of toSend) await showAlert(risk);

    await AsyncStorage.setItem(ALERT_LOG_KEY, JSON.stringify(log));
    await AsyncStorage.setItem(LAST_CHECK_KEY, JSON.stringify({ at: now.toISOString(), ok: true, sent: toSend.length }));
    return { sent: toSend.length, risks };
  } catch (error) {
    await AsyncStorage.setItem(LAST_CHECK_KEY, JSON.stringify({ at: now.toISOString(), ok: false, sent: 0 })).catch(
      () => {},
    );
    throw error;
  }
}

// ---- Background registration --------------------------------------------

/** Must run at module scope when the JS bundle loads, including headless launches. */
export function defineFloodWatchTask(): void {
  if (!floodWatchSupported || TaskManager().isTaskDefined(FLOOD_WATCH_TASK)) return;
  TaskManager().defineTask(FLOOD_WATCH_TASK, async () => {
    try {
      await runFloodWatch();
      return BackgroundTask().BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask().BackgroundTaskResult.Failed;
    }
  });
}

export async function isFloodWatchEnabled(): Promise<boolean> {
  if (!floodWatchSupported) return false;
  return TaskManager().isTaskRegisteredAsync(FLOOD_WATCH_TASK);
}

/** Returns an error message for the user, or null on success. */
export async function enableFloodWatch(): Promise<string | null> {
  if (!floodWatchSupported) return floodWatchUnavailableReason;
  if ((await BackgroundTask().getStatusAsync()) === BackgroundTask().BackgroundTaskStatus.Restricted) {
    return 'Background activity is restricted for this app. Allow it in system settings to get alerts.';
  }
  if (!(await requestAlertPermission())) {
    return 'Notifications are turned off for FloodAlert BLR. Turn them on in system settings to get alerts.';
  }
  await BackgroundTask().registerTaskAsync(FLOOD_WATCH_TASK, { minimumInterval: CHECK_EVERY_MINUTES });
  return null;
}

export async function disableFloodWatch(): Promise<void> {
  if (await isFloodWatchEnabled()) await BackgroundTask().unregisterTaskAsync(FLOOD_WATCH_TASK);
}
