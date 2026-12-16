/**
 * Anonymous per-install identity and small local marks.
 * No login: the device id is a random UUID created on first use. It lets the
 * database rate-limit and count distinct confirmations without knowing who
 * anyone is, and is never shown to other users.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

const DEVICE_KEY = 'floodalert.device.v1';
const MY_REPORTS_KEY = 'floodalert.my-reports.v1';
const CONFIRMED_KEY = 'floodalert.confirmed.v1';
const MAX_REMEMBERED = 200;

let cachedDeviceId: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  const existing = await AsyncStorage.getItem(DEVICE_KEY);
  if (existing) {
    cachedDeviceId = existing;
    return existing;
  }
  const id = Crypto.randomUUID();
  await AsyncStorage.setItem(DEVICE_KEY, id);
  cachedDeviceId = id;
  return id;
}

async function loadIds(key: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

async function rememberId(key: string, id: string): Promise<void> {
  const ids = await loadIds(key);
  if (ids.includes(id)) return;
  await AsyncStorage.setItem(key, JSON.stringify([id, ...ids].slice(0, MAX_REMEMBERED)));
}

/** Reports this device created, so the UI can hide "confirm" on them. */
export const loadMyReportIds = () => loadIds(MY_REPORTS_KEY);
export const rememberMyReport = (id: string) => rememberId(MY_REPORTS_KEY, id);

/** Reports this device confirmed, so the button shows as done. */
export const loadConfirmedIds = () => loadIds(CONFIRMED_KEY);
export const rememberConfirmed = (id: string) => rememberId(CONFIRMED_KEY, id);
