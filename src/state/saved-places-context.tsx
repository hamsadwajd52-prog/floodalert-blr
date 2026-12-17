import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  disableFloodWatch,
  enableFloodWatch,
  floodWatchSupported,
  floodWatchUnavailableReason,
  isFloodWatchEnabled,
  loadLastCheck,
  loadSavedPlaces,
  requestAlertPermission,
  runFloodWatch,
  showAlert,
  storeSavedPlaces,
  type LastCheck,
} from '@/lib/flood-watch';
import { distanceKm, type Coordinates } from '@/lib/geo';
import { activeReports } from '@/lib/reports';
import { riskRank } from '@/lib/risk';
import { addPlace, assessPlace, type PlaceRisk, type SavedPlace, type SpotRisk } from '@/lib/watch';
import { useFlood } from '@/state/flood-context';

export type AlertsState = 'loading' | 'on' | 'off' | 'unsupported';

export type SaveInput = Coordinates & { name: string; spotId?: string };

type SavedPlacesValue = {
  places: SavedPlace[];
  /** Each saved place assessed against what the app shows now (live or simulated). */
  risks: PlaceRisk[];
  findSaved: (target: Coordinates & { spotId?: string }) => SavedPlace | null;
  /** Resolves to an error message, or null when saved. */
  save: (input: SaveInput) => Promise<string | null>;
  remove: (id: string) => Promise<void>;
  alerts: AlertsState;
  /** Resolves to an error message, or null on success. */
  setAlerts: (on: boolean) => Promise<string | null>;
  lastCheck: LastCheck | null;
  /** Run the background check now against live data. */
  checkNow: () => Promise<{ sent: number; risks: PlaceRisk[] }>;
  /** Show a notification for the riskiest saved place, whatever its level. */
  sendTestAlert: () => Promise<string | null>;
};

const SavedPlacesContext = createContext<SavedPlacesValue | null>(null);

export function SavedPlacesProvider({ children }: { children: ReactNode }) {
  const { statuses, reports, mode } = useFlood();
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [alerts, setAlertsState] = useState<AlertsState>(floodWatchSupported ? 'loading' : 'unsupported');
  const [lastCheck, setLastCheck] = useState<LastCheck | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadSavedPlaces().then((loaded) => !cancelled && setPlaces(loaded));
    loadLastCheck().then((check) => !cancelled && setLastCheck(check));
    if (floodWatchSupported) {
      isFloodWatchEnabled()
        .then((on) => !cancelled && setAlertsState(on ? 'on' : 'off'))
        .catch(() => !cancelled && setAlertsState('off'));
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const risks = useMemo(() => {
    const spots: SpotRisk[] = statuses.map(({ spot, risk }) => ({
      id: spot.id,
      name: spot.name,
      latitude: spot.latitude,
      longitude: spot.longitude,
      level: risk?.level ?? null,
    }));
    const active = activeReports(reports);
    return places.map((place) => assessPlace(place, spots, active));
  }, [places, statuses, reports]);

  const findSaved = useCallback(
    (target: Coordinates & { spotId?: string }) =>
      places.find(
        (p) => (target.spotId !== undefined && p.spotId === target.spotId) || distanceKm(p, target) < 0.1,
      ) ?? null,
    [places],
  );

  const save = useCallback(
    async (input: SaveInput) => {
      const place: SavedPlace = {
        id: Crypto.randomUUID(),
        name: input.name.trim().slice(0, 60) || 'Saved place',
        latitude: input.latitude,
        longitude: input.longitude,
        ...(input.spotId ? { spotId: input.spotId } : {}),
        createdAt: new Date().toISOString(),
      };
      const result = addPlace(places, place);
      if (result.error) return result.error;
      setPlaces(result.places);
      await storeSavedPlaces(result.places);
      return null;
    },
    [places],
  );

  const remove = useCallback(
    async (id: string) => {
      const next = places.filter((p) => p.id !== id);
      setPlaces(next);
      await storeSavedPlaces(next);
    },
    [places],
  );

  const setAlerts = useCallback(async (on: boolean) => {
    if (!floodWatchSupported) return floodWatchUnavailableReason;
    try {
      if (!on) {
        await disableFloodWatch();
        setAlertsState('off');
        return null;
      }
      const error = await enableFloodWatch();
      setAlertsState(error ? 'off' : 'on');
      return error;
    } catch {
      setAlertsState((await isFloodWatchEnabled().catch(() => false)) ? 'on' : 'off');
      return 'Could not change alert settings. Please try again.';
    }
  }, []);

  const checkNow = useCallback(async () => {
    try {
      return await runFloodWatch();
    } finally {
      setLastCheck(await loadLastCheck());
    }
  }, []);

  const sendTestAlert = useCallback(async () => {
    if (!floodWatchSupported) return floodWatchUnavailableReason;
    if (risks.length === 0) return 'Save a place first.';
    if (!(await requestAlertPermission())) {
      return 'Notifications are turned off for FloodAlert BLR. Turn them on in system settings.';
    }
    const worst = [...risks].sort((a, b) => riskRank(b.level ?? 'low') - riskRank(a.level ?? 'low'))[0];
    await showAlert(worst, mode === 'simulate' ? 'Simulation: ' : 'Test: ');
    return null;
  }, [risks, mode]);

  const value = useMemo<SavedPlacesValue>(
    () => ({ places, risks, findSaved, save, remove, alerts, setAlerts, lastCheck, checkNow, sendTestAlert }),
    [places, risks, findSaved, save, remove, alerts, setAlerts, lastCheck, checkNow, sendTestAlert],
  );

  return <SavedPlacesContext.Provider value={value}>{children}</SavedPlacesContext.Provider>;
}

export function useSavedPlaces(): SavedPlacesValue {
  const value = useContext(SavedPlacesContext);
  if (!value) throw new Error('useSavedPlaces must be used inside SavedPlacesProvider');
  return value;
}
