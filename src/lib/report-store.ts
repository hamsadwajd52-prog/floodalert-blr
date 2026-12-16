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

import { getDeviceId } from './device';
import { normalizeAnswers } from './questions';
import { activeReports, normalizeNote, REPORT_TTL_HOURS, type NewReport, type Report } from './reports';
import { getSupabase } from './supabase';

export type Photo = { uri: string; mimeType?: string | null };

export interface ReportStore {
  /** Human-readable name shown in the UI. */
  readonly kind: 'shared' | 'local';
  list(): Promise<Report[]>;
  add(input: NewReport, photo?: Photo | null): Promise<Report>;
  /** "I see this too." Resolves to the new confirmation count. */
  confirm(reportId: string): Promise<number>;
}

const LOCAL_KEY = 'floodalert.reports.v1';
const BUCKET = 'report-photos';
const TABLE = 'reports';
const CONFIRMATIONS_TABLE = 'report_confirmations';
const COLUMNS = 'id, latitude, longitude, depth, note, photo_url, created_at, answers, confirmations';

export class LocalReportStore implements ReportStore {
  readonly kind = 'local';

  private async readAll(): Promise<Report[]> {
    const raw = await AsyncStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as Partial<Report>[];
      if (!Array.isArray(parsed)) return [];
      return parsed.map((r) => ({
        ...(r as Report),
        answers: normalizeAnswers(r.answers),
        confirmations: typeof r.confirmations === 'number' ? r.confirmations : 0,
      }));
    } catch {
      return [];
    }
  }

  async list(): Promise<Report[]> {
    return activeReports(await this.readAll());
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
      answers: normalizeAnswers(input.answers),
      confirmations: 0,
    };
    const existing = await this.list();
    await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify([report, ...existing]));
    return report;
  }

  async confirm(reportId: string): Promise<number> {
    const all = await this.list();
    const target = all.find((r) => r.id === reportId);
    if (!target) throw new Error('That report no longer exists.');
    target.confirmations += 1;
    await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(all));
    return target.confirmations;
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
  answers: unknown;
  confirmations: number | null;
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
    answers: normalizeAnswers(row.answers),
    confirmations: row.confirmations ?? 0,
  };
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Friendly text for errors raised by the database's own limits. */
function friendly(message: string): string {
  // Postgres trigger errors arrive as plain sentences; PostgREST wraps others.
  if (/duplicate key|already exists/i.test(message)) return 'You have already confirmed this report.';
  return message;
}

export class SupabaseReportStore implements ReportStore {
  readonly kind = 'shared';

  async list(): Promise<Report[]> {
    const supabase = getSupabase();
    if (!supabase) throw new Error('Supabase is not configured');
    const since = new Date(Date.now() - REPORT_TTL_HOURS * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from(TABLE)
      .select(COLUMNS)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return (data as Row[]).map(fromRow);
  }

  /**
   * Upload a photo named by the SHA-256 of its bytes. The same image sent by
   * many people is stored once; a second upload is treated as success.
   */
  private async uploadPhoto(photo: Photo): Promise<string> {
    const supabase = getSupabase();
    if (!supabase) throw new Error('Supabase is not configured');

    const contentType = photo.mimeType ?? 'image/jpeg';
    const extension = contentType.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
    // Read from disk with expo-file-system. React Native's fetch() cannot open
    // the picker's file:// URIs reliably and silently uploads its error text.
    const body = await new File(photo.uri).arrayBuffer();
    if (body.byteLength === 0) throw new Error('Photo upload failed: the image file is empty');

    const hash = toHex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, body));
    const path = `${hash}.${extension}`;
    const bucket = supabase.storage.from(BUCKET);
    const upload = await bucket.upload(path, body, { contentType, upsert: false });
    if (upload.error) {
      const exists = upload.error.statusCode === '409' || /already exists|duplicate/i.test(upload.error.message);
      if (!exists) throw new Error(`Photo upload failed: ${upload.error.message}`);
    }
    return bucket.getPublicUrl(path).data.publicUrl;
  }

  async add(input: NewReport, photo?: Photo | null): Promise<Report> {
    const supabase = getSupabase();
    if (!supabase) throw new Error('Supabase is not configured');

    const deviceId = await getDeviceId();
    const photoUrl = photo ? await this.uploadPhoto(photo) : null;

    const { data, error } = await supabase
      .from(TABLE)
      .insert({
        latitude: input.latitude,
        longitude: input.longitude,
        depth: input.depth,
        note: normalizeNote(input.note),
        photo_url: photoUrl,
        device_id: deviceId,
        answers: normalizeAnswers(input.answers),
      })
      .select(COLUMNS)
      .single();
    if (error) throw new Error(friendly(error.message));
    return fromRow(data as Row);
  }

  async confirm(reportId: string): Promise<number> {
    const supabase = getSupabase();
    if (!supabase) throw new Error('Supabase is not configured');

    const deviceId = await getDeviceId();
    const inserted = await supabase.from(CONFIRMATIONS_TABLE).insert({ report_id: reportId, device_id: deviceId });
    if (inserted.error) throw new Error(friendly(inserted.error.message));

    const { data, error } = await supabase.from(TABLE).select('confirmations').eq('id', reportId).single();
    if (error) throw new Error(error.message);
    return (data as { confirmations: number | null }).confirmations ?? 0;
  }
}

export function createReportStore(): ReportStore {
  return getSupabase() ? new SupabaseReportStore() : new LocalReportStore();
}
