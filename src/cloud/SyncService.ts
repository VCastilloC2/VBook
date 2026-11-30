import * as Network from 'expo-network';

import { getAppSetting, getPendingChanges, getDatabase, markChangeFailed, markChangeSynced, setAppSetting, type QueueRecord } from '@/database/SQLite';

import { uploadToTigris } from './tigrisStorage';
import { supabase } from './supabase';

const remoteTable: Record<QueueRecord['entity'], string> = {
  book: 'books',
  bookmark: 'bookmarks',
  highlight: 'highlights',
  note: 'notes',
  preference: 'reader_preferences',
};
const cloudFields: Record<QueueRecord['entity'], string[]> = {
  book: ['id', 'title', 'author', 'format', 'file_size', 'checksum', 'cover_cloud_url', 'tigris_key', 'progress', 'current_position', 'total_pages', 'current_page', 'is_favorite', 'status', 'metadata_json', 'created_at', 'updated_at', 'deleted_at'],
  bookmark: ['id', 'book_id', 'position', 'label', 'created_at', 'updated_at'],
  highlight: ['id', 'book_id', 'position', 'quote', 'color', 'created_at', 'updated_at'],
  note: ['id', 'book_id', 'highlight_id', 'position', 'body', 'created_at', 'updated_at'],
  preference: ['theme', 'font_family', 'font_size', 'line_height', 'letter_spacing', 'horizontal_margin', 'brightness', 'spread_mode', 'page_animation', 'animation_duration_ms', 'gesture_sensitivity', 'updated_at'],
};
const contentTypes = { epub: 'application/epub+zip', pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain' } as const;

function toSQLiteValue(value: unknown): string | number | null | Uint8Array {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return JSON.stringify(value);
}

export interface SyncResult { synced: number; pulled: number; deferred: number; }

async function pullRemoteChanges(userId: string): Promise<number> {
  if (!supabase) return 0;
  const checkpointKey = `cloud_sync_at:${userId}`;
  const checkpoint = await getAppSetting(checkpointKey);
  let pulled = 0;
  let offset = 0;
  const pageSize = 500;
  const db = await getDatabase();

  for (const entity of Object.keys(remoteTable) as QueueRecord['entity'][]) {
    offset = 0;
    for (;;) {
      let query = supabase.from(remoteTable[entity]).select('*').order('updated_at', { ascending: true }).range(offset, offset + pageSize - 1);
      if (checkpoint) query = query.gt('updated_at', checkpoint);
      const { data, error } = await query;
      if (error) throw error;
      const rows = (data ?? []) as Record<string, unknown>[];
      for (const row of rows) {
        const cloudId = entity === 'preference' ? 'default' : String(row.id);
        const pendingLocal = await db.getFirstAsync<{ id: number }>(
          'SELECT id FROM sync_queue WHERE entity=? AND entity_id=? LIMIT 1',
          entity,
          cloudId,
        );
        if (pendingLocal) continue;
        const columns = cloudFields[entity].map((column) => entity === 'book' && column === 'id' ? 'id' : column);
        const localColumns = entity === 'book'
          ? columns.map((column) => column === 'id' ? 'id' : column)
          : columns;
        const values = localColumns.map((column) => {
          if (entity === 'book' && column === 'metadata_json') return JSON.stringify(row.metadata_json ?? {});
          return toSQLiteValue(row[column]);
        });
        if (entity === 'book') {
          const localValues = [cloudId, userId, ...values.filter((_, index) => localColumns[index] !== 'id')];
          const localFields = ['id', 'owner_id', ...localColumns.filter((column) => column !== 'id')];
          const placeholders = localFields.map(() => '?').join(',');
          const updateFields = localFields.filter((column) => column !== 'id' && column !== 'owner_id' && column !== 'local_uri');
          const assignments = updateFields.map((column) => `${column}=excluded.${column}`).concat("sync_state='synced'");
          await db.runAsync(
            `INSERT INTO books(${localFields.join(',')},sync_state) VALUES(${placeholders},'synced')
             ON CONFLICT(id) DO UPDATE SET ${assignments.join(',')}`,
            ...localValues,
          );
        } else if (entity === 'preference') {
          const prefFields = ['id', ...localColumns.filter((column) => column !== 'id')];
          const prefValues = ['default', ...values.filter((_, index) => localColumns[index] !== 'id')];
          const assignments = prefFields.filter((field) => field !== 'id').map((field) => `${field}=excluded.${field}`);
          await db.runAsync(
            `INSERT INTO reader_preferences(${prefFields.join(',')}) VALUES(${prefFields.map(() => '?').join(',')})
             ON CONFLICT(id) DO UPDATE SET ${assignments.join(',')}`,
            ...prefValues,
          );
        } else {
          const fields = localColumns;
          const rowValues = values;
          const assignments = fields.filter((field) => field !== 'id').map((field) => `${field}=excluded.${field}`);
          await db.runAsync(
            `INSERT INTO ${entity === 'bookmark' ? 'bookmarks' : entity === 'highlight' ? 'highlights' : 'notes'}(${fields.join(',')})
             VALUES(${fields.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${assignments.join(',')}`,
            ...rowValues,
          );
        }
        pulled += 1;
      }
      if (rows.length < pageSize) break;
      offset += pageSize;
    }
  }
  await setAppSetting(checkpointKey, new Date().toISOString());
  return pulled;
}

/** Flushes local mutations only when connected and authenticated. Local data remains authoritative offline. */
export async function syncPendingChanges(): Promise<SyncResult> {
  if (!supabase) return { synced: 0, pulled: 0, deferred: 0 };
  const network = await Network.getNetworkStateAsync();
  if (!network.isConnected || network.isInternetReachable === false) return { synced: 0, pulled: 0, deferred: 0 };
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user.id;
  if (!userId) return { synced: 0, pulled: 0, deferred: 0 };

  const queue = await getPendingChanges();
  let synced = 0;
  for (const item of queue) {
    try {
      const payload = JSON.parse(item.payload) as Record<string, unknown>;
      if (item.operation === 'delete') {
        const { error } = await supabase.from(remoteTable[item.entity]).delete().eq('id', item.entity_id);
        if (error) throw error;
      } else {
        if (item.entity === 'book' && payload.auto_backup === 1 && typeof payload.local_uri === 'string' && !payload.tigris_key) {
          const format = payload.format as keyof typeof contentTypes;
          const title = String(payload.title ?? 'book').replace(/[^\p{L}\p{N}._-]+/gu, '_');
          const key = `${userId}/${item.entity_id}/${title}.${format}`;
          const cloudKey = await uploadToTigris(payload.local_uri, key, contentTypes[format], Number(payload.file_size ?? 0));
          payload.tigris_key = cloudKey;
          const db = await getDatabase();
          await db.runAsync("UPDATE books SET tigris_key=?,sync_state='pending' WHERE id=?", cloudKey, item.entity_id);
          await db.runAsync('UPDATE sync_queue SET payload=? WHERE id=?', JSON.stringify(payload), item.id);
        }
        const safePayload = Object.fromEntries(cloudFields[item.entity].filter((field) => field in payload).map((field) => [field, payload[field]]));
        if (item.entity === 'book' && typeof safePayload.metadata_json === 'string') {
          safePayload.metadata_json = JSON.parse(safePayload.metadata_json);
        }
        const cloudPayload = { ...safePayload, user_id: userId, updated_at: new Date().toISOString() };
        const { error } = await supabase.from(remoteTable[item.entity]).upsert(cloudPayload, {
          onConflict: item.entity === 'preference' ? 'user_id' : 'id',
        });
        if (error) throw error;
      }
      await markChangeSynced(item.id);
      if (item.entity === 'book') {
        const db = await getDatabase();
        await db.runAsync("UPDATE books SET sync_state='synced' WHERE id=?", item.entity_id);
      }
      synced += 1;
    } catch (error) {
      await markChangeFailed(item.id, error instanceof Error ? error.message : 'Error de sincronización');
      // Preserve queue order when a request fails; retry on the next connectivity event/manual sync.
      break;
    }
  }
  const pulled = synced === queue.length ? await pullRemoteChanges(userId) : 0;
  return { synced, pulled, deferred: queue.length - synced };
}
