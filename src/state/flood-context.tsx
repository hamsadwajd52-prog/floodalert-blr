import * as Location from 'expo-location';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { FLOOD_SPOTS, type FloodSpot } from '@/data/flood-spots';
import { distanceKm, type Coordinates } from '@/lib/geo';
import { fetchHourlyRain, findNowIndex, type HourlyRain } from '@/lib/open-meteo';
import { loadConfirmedIds, loadMyReportIds, rememberConfirmed, rememberMyReport } from '@/lib/device';
import type { ResolvedPlace } from '@/lib/geocode';
import { createReportStore, type Photo, type ReportStore } from '@/lib/report-store';
import {
  alongRoute,
  REPORT_ON_ROUTE_KM,
  SPOT_ON_ROUTE_KM,
  type AlongRoute,
  type RouteGeometry,
} from '@/lib/route';
import {
  activeReports,
  combineRisk,
  DEPTH_FLOOR,
  reportsNear,
  worstDepth,
  type CombinedRisk,
  type NewReport,
  type Report,
} from '@/lib/reports';
import {
  assessRisk,
  riskRank,
  scenarioRain,
  summarizeRain,
  type RainWindow,
  type RiskLevel,
} from '@/lib/risk';

export type Mode = 'live' | 'simulate';

export type Scenario = { mmPerHour: number; hours: number };

export type SpotStatus = {
  spot: FloodSpot;
  rain: RainWindow;
  /**
   * Rainfall risk combined with nearby reports. Null only when there is no
   * rainfall data yet AND nobody has reported water here.
   */
  risk: CombinedRisk | null;
  /** Active reports within SPOT_RADIUS_KM of the spot, newest first. */
  reports: Report[];
  /** km from the user, when location is known. */
  distanceKm?: number;
};

export type RouteCheck = {
  from: ResolvedPlace;
  to: ResolvedPlace;
  geometry: RouteGeometry;
  checkedAt: Date;
};

type LiveData =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; series: HourlyRain[]; fetchedAt: Date };

type LocationState =
  | { status: 'unknown' }
  | { status: 'denied' }
  | { status: 'ready'; coords: Coordinates };

type FloodContextValue = {
  mode: Mode;
  setMode: (mode: Mode) => void;
  scenario: Scenario;
  setScenario: (scenario: Scenario) => void;
  live: LiveData;
  /** True while a user-initiated refresh is running. */
  refreshing: boolean;
  refresh: () => void;
  /** False in live mode until rainfall data has loaded. */
  hasData: boolean;
  /** Every spot with its current assessment, most at-risk first. */
  statuses: SpotStatus[];
  /** Spots per level, counting only spots whose risk is known. */
  counts: Record<RiskLevel, number>;
  selectedSpotId: string | null;
  selectSpot: (id: string | null) => void;
  location: LocationState;
  requestLocation: () => Promise<Coordinates | null>;
  /** All active reports, newest first. */
  reports: Report[];
  reportStoreKind: ReportStore['kind'];
  reportsError: string | null;
  addReport: (input: NewReport, photo?: Photo | null) => Promise<Report>;
  /** "I see this too" on someone else's report. */
  confirmReport: (id: string) => Promise<void>;
  /** Ids of reports this device created or confirmed (persisted). */
  myReportIds: ReadonlySet<string>;
  confirmedIds: ReadonlySet<string>;
  selectedReportId: string | null;
  selectReport: (id: string | null) => void;
  /** The last route the user checked, shown on the map until cleared. */
  route: RouteCheck | null;
  setRoute: (route: RouteCheck | null) => void;
};

const FloodContext = createContext<FloodContextValue | null>(null);

const RAIN_REFRESH_MS = 15 * 60 * 1000;
const REPORTS_REFRESH_MS = 60 * 1000;
const NO_RAIN: RainWindow = { past: 0, next: 0, peak: 0 };

export function FloodProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>('live');
  const [scenario, setScenario] = useState<Scenario>({ mmPerHour: 25, hours: 2 });
  const [live, setLive] = useState<LiveData>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [location, setLocation] = useState<LocationState>({ status: 'unknown' });
  const [reports, setReports] = useState<Report[]>([]);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [route, setRoute] = useState<RouteCheck | null>(null);
  const [myReportIds, setMyReportIds] = useState<ReadonlySet<string>>(() => new Set());
  const [confirmedIds, setConfirmedIds] = useState<ReadonlySet<string>>(() => new Set());
  const abortRef = useRef<AbortController | null>(null);
  const [store] = useState<ReportStore>(createReportStore);

  // Selecting a spot clears any selected report, and vice versa.
  const selectSpot = useCallback((id: string | null) => {
    setSelectedSpotId(id);
    if (id !== null) setSelectedReportId(null);
  }, []);
  const selectReport = useCallback((id: string | null) => {
    setSelectedReportId(id);
    if (id !== null) setSelectedSpotId(null);
  }, []);

  // Background rainfall load: only touches state once the request settles.
  const loadRain = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    fetchHourlyRain(FLOOD_SPOTS, controller.signal)
      .then((series) => setLive({ status: 'ready', series, fetchedAt: new Date() }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : 'Could not load rainfall data';
        setLive({ status: 'error', message });
      })
      .finally(() => {
        if (!controller.signal.aborted) setRefreshing(false);
      });
  }, []);

  const loadReports = useCallback(() => {
    store
      .list()
      .then((list) => {
        setReports(list);
        setReportsError(null);
      })
      .catch((error: unknown) => {
        setReportsError(error instanceof Error ? error.message : 'Could not load reports');
      });
  }, [store]);

  // User-initiated (pull to refresh / retry): show a spinner while it runs.
  const refresh = useCallback(() => {
    setRefreshing(true);
    loadRain();
    loadReports();
  }, [loadRain, loadReports]);

  useEffect(() => {
    loadRain();
    const timer = setInterval(loadRain, RAIN_REFRESH_MS);
    return () => {
      clearInterval(timer);
      abortRef.current?.abort();
    };
  }, [loadRain]);

  useEffect(() => {
    loadReports();
    const timer = setInterval(loadReports, REPORTS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadReports]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadMyReportIds(), loadConfirmedIds()]).then(([mine, confirmed]) => {
      if (cancelled) return;
      setMyReportIds(new Set(mine));
      setConfirmedIds(new Set(confirmed));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const addReport = useCallback(
    async (input: NewReport, photo?: Photo | null) => {
      const report = await store.add(input, photo);
      setReports((prev) => [report, ...prev.filter((r) => r.id !== report.id)]);
      setMyReportIds((prev) => new Set(prev).add(report.id));
      rememberMyReport(report.id).catch(() => {});
      return report;
    },
    [store],
  );

  const confirmReport = useCallback(
    async (id: string) => {
      const confirmations = await store.confirm(id);
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, confirmations } : r)));
      setConfirmedIds((prev) => new Set(prev).add(id));
      rememberConfirmed(id).catch(() => {});
    },
    [store],
  );

  const requestLocation = useCallback(async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setLocation({ status: 'denied' });
      return null;
    }
    const position = await Location.getCurrentPositionAsync({});
    const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
    setLocation({ status: 'ready', coords });
    return coords;
  }, []);

  const hasData = mode === 'simulate' || live.status === 'ready';

  const statuses = useMemo(() => {
    const now = new Date();
    const simulated = scenarioRain(scenario.mmPerHour, scenario.hours);
    const active = activeReports(reports, now);

    const list = FLOOD_SPOTS.map((spot, i): SpotStatus => {
      let rain = NO_RAIN;
      if (mode === 'simulate') {
        rain = simulated;
      } else if (live.status === 'ready') {
        const series = live.series[i];
        const nowIndex = findNowIndex(series.times, now);
        if (nowIndex >= 0) rain = summarizeRain(series.precipitation, nowIndex);
      }
      const nearby = reportsNear(active, spot);
      const rainfallRisk = hasData ? assessRisk(rain, spot.vulnerability) : null;
      return {
        spot,
        rain,
        risk: combineRisk(rainfallRisk, worstDepth(nearby)),
        reports: nearby,
        distanceKm: location.status === 'ready' ? distanceKm(location.coords, spot) : undefined,
      };
    });

    return list.sort(
      (a, b) =>
        riskRank(b.risk?.level ?? 'low') - riskRank(a.risk?.level ?? 'low') ||
        (b.risk?.score ?? 0) - (a.risk?.score ?? 0) ||
        (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
    );
  }, [mode, scenario, live, location, reports, hasData]);

  const counts = useMemo(() => {
    const result: Record<RiskLevel, number> = { low: 0, moderate: 0, high: 0, severe: 0 };
    for (const s of statuses) if (s.risk) result[s.risk.level]++;
    return result;
  }, [statuses]);

  const value = useMemo<FloodContextValue>(
    () => ({
      mode,
      setMode,
      scenario,
      setScenario,
      live,
      refreshing,
      refresh,
      hasData,
      statuses,
      counts,
      selectedSpotId,
      selectSpot,
      location,
      requestLocation,
      reports,
      reportStoreKind: store.kind,
      reportsError,
      addReport,
      confirmReport,
      myReportIds,
      confirmedIds,
      selectedReportId,
      selectReport,
      route,
      setRoute,
    }),
    [
      mode,
      scenario,
      live,
      refreshing,
      refresh,
      hasData,
      statuses,
      counts,
      selectedSpotId,
      selectSpot,
      location,
      requestLocation,
      reports,
      store.kind,
      reportsError,
      addReport,
      confirmReport,
      myReportIds,
      confirmedIds,
      selectedReportId,
      selectReport,
      route,
    ],
  );

  return <FloodContext.Provider value={value}>{children}</FloodContext.Provider>;
}

export function useFlood(): FloodContextValue {
  const ctx = useContext(FloodContext);
  if (!ctx) throw new Error('useFlood must be used inside <FloodProvider>');
  return ctx;
}

export type RouteAnalysis = {
  spotsOnRoute: AlongRoute<FloodSpot & { status: SpotStatus }>[];
  reportsOnRoute: AlongRoute<Report>[];
  /**
   * Worst known level along the route: the highest spot level, raised to the
   * floor implied by the worst report on the way (same rule as spots).
   * Null when nothing is known.
   */
  worstLevel: RiskLevel | null;
};

/** Which spots and reports lie along the checked route, with current risk. */
export function useRouteAnalysis(): RouteAnalysis | null {
  const { route, statuses, reports } = useFlood();
  return useMemo(() => {
    if (!route) return null;
    const coords = route.geometry.coords;
    const spotsOnRoute = alongRoute(
      statuses.map((status) => ({ ...status.spot, status })),
      coords,
      SPOT_ON_ROUTE_KM,
    );
    const reportsOnRoute = alongRoute(activeReports(reports), coords, REPORT_ON_ROUTE_KM);
    let worstLevel: RiskLevel | null = null;
    const raise = (level: RiskLevel | null | undefined) => {
      if (level && (worstLevel === null || riskRank(level) > riskRank(worstLevel))) worstLevel = level;
    };
    for (const { item } of spotsOnRoute) raise(item.status.risk?.level);
    const depth = worstDepth(reportsOnRoute.map((n) => n.item));
    if (depth) raise(DEPTH_FLOOR[depth]);
    return { spotsOnRoute, reportsOnRoute, worstLevel };
  }, [route, statuses, reports]);
}

export function formatTime(date: Date): string {
  return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export function modeSummary(mode: Mode, scenario: Scenario, live: LiveData): string {
  if (mode === 'simulate') return `Simulation · ${scenario.mmPerHour} mm/h for ${scenario.hours} h`;
  if (live.status === 'ready') return `Live · updated ${formatTime(live.fetchedAt)}`;
  if (live.status === 'error') return 'Live · rainfall data unavailable';
  return 'Live · loading rainfall…';
}
