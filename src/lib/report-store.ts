/**
 * Where reports live.
 *
 * - SupabaseReportStore: shared with everyone, used when .env has Supabase keys.
 * - LocalReportStore: this device only (AsyncStorage), used otherwise so the
 *   app still works in a fresh checkout. Photos stay as local file URIs.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';

import { getSupabase } from './supabase';
import { activeReports, normalizeNote, REPORT_TTL_HOURS, type NewReport, type Report } from './reports';

export type Photo = { uri: string; mimeType?: string | null };

export interface ReportStore {
  /** Human-readable name shown in the UI. */
  readonly kind: 'shared' | 'local';
  list(): Promise<Report[]>;
  add(input: NewReport, photo?: Photo | null): Promise<Report>;
}

const LOCAL_KEY = 'floodalert.reports.v1';
const BUCKET = 'report-photos';
const TABLE = 'reports';

export class LocalReportStore implements ReportStore {
  readonly kind = 'local';

  async list(): Promise<Report[]> {
    const raw = await AsyncStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as Report[];
      return Array.isArray(parsed) ? activeReports(parsed) : [];
    } catch {
      return [];
    }
  }

  async add(input: NewReport, photo?: Photo | null): Promise<Report> {
    const report: Report = {
      id: Crypto.randomUUID(),
      latitude: input.latitude,
      longitude: input.longitude,
      depth: input.depth,
      note: normalizeNote(input.note),
      photoUrl: photo?.uri ?? null,
      createdAt: new Date().toISOString(),
    };
    const existing = await this.list();
    await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify([report, ...existing]));
    return report;
  }
}

type Row = {
  id: string;
  latitude: number;
  longitude: number;
  depth: Report['depth'];
  note: string | null;
  photo_url: string | null;
  created_at: string;
};

function fromRow(row: Row): Report {
  return {
    id: row.id,
    latitude: row.latitude,
    longitude: row.longitude,
    depth: row.depth,
    note: row.note,
    photoUrl: row.photo_url,
    createdAt: row.created_at,
  };
}

export class SupabaseReportStore implements ReportStore {
  readonly kind = 'shared';

  async list(): Promise<Report[]> {
    const supabase = getSupabase();
    if (!supabase) throw new Error('Supabase is not configured');
    const since = new Date(Date.now() - REPORT_TTL_HOURS * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from(TABLE)
      .select('id, latitude, longitude, depth, note, photo_url, created_at')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return (data as Row[]).map(fromRow);
  }

  async add(input: NewReport, photo?: Photo | null): Promise<Report> {
    const supabase = getSupabase();
    if (!supabase) throw new Error('Supabase is not configured');

    let photoUrl: string | null = null;
    if (photo) {
      const contentType = photo.mimeType ?? 'image/jpeg';
      const extension = contentType.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
      const path = `${Crypto.randomUUID()}.${extension}`;
      // Read from disk with expo-file-system. React Native's fetch() cannot open
      // the picker's file:// URIs reliably and silently uploads its error text.
      const body = await new File(photo.uri).arrayBuffer();
      if (body.byteLength === 0) throw new Error('Photo upload failed: the image file is empty');
      const upload = await supabase.storage.from(BUCKET).upload(path, body, { contentType });
      if (upload.error) throw new Error(`Photo upload failed: ${upload.error.message}`);
      photoUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    }

    const { data, error } = await supabase
      .from(TABLE)
      .insert({
        latitude: input.latitude,
        longitude: input.longitude,
        depth: input.depth,
        note: normalizeNote(input.note),
        photo_url: photoUrl,
      })
      .select('id, latitude, longitude, depth, note, photo_url, created_at')
      .single();
    if (error) throw new Error(error.message);
    return fromRow(data as Row);
  }
}

export function createReportStore(): ReportStore {
  return getSupabase() ? new SupabaseReportStore() : new LocalReportStore();
}
