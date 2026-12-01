import { Directory, File, Paths } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';

import { LOCAL_SCHEMA, LOCAL_SCHEMA_VERSION } from './schema';

export type BookFormat = 'epub' | 'pdf' | 'docx' | 'txt';
export type BookStatus = 'unread' | 'reading' | 'finished';
export interface BookRecord {
  id: string;
  owner_id: string | null;
  title: string;
  author: string;
  format: BookFormat;
  local_uri: string | null;
  file_size: number;
  checksum: string | null;
  cover_uri: string | null;
  cover_cloud_url: string | null;
  tigris_key: string | null;
  progress: number;
  current_position: string | null;
  total_pages: number | null;
  current_page: number | null;
  is_favorite: number;
  status: BookStatus;
  auto_backup: number;
  metadata_json: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_state: 'local' | 'pending' | 'synced' | 'error';
}
export interface QueueRecord {
  id: number;
  entity: 'book' | 'bookmark' | 'highlight' | 'note' | 'preference';
  entity_id: string;
  operation: 'upsert' | 'delete';
  payload: string;
  attempts: number;
}
export interface NewBookInput {
  title: string;
  author?: string;
  format: BookFormat;
  sourceUri: string;
  originalName: string;
  autoBackup?: boolean;
}

const DB_NAME = 'vbook.db';
const BOOKS_DIR = new Directory(Paths.document, 'books');
let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;

function createRecordId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (digit) => {
    const random = Math.floor(Math.random() * 16);
    return (digit === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      await db.execAsync(LOCAL_SCHEMA);
      await db.runAsync(
        'INSERT OR IGNORE INTO migrations(version) VALUES (?)',
        LOCAL_SCHEMA_VERSION,
      );
      return db;
    })();
    databasePromise = databasePromise.catch((error: unknown) => {
      // Let the user retry initialization instead of retaining a rejected promise forever.
      databasePromise = undefined;
      throw error;
    });
  }
  return databasePromise;
}

export async function getAppSetting(key: string): Promise<string | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_meta WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setAppSetting(key: string, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO app_meta(key,value,updated_at) VALUES(?,?,datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`,
    key,
    value,
  );
}

export async function importBookFile(sourceUri: string, originalName: string): Promise<{ uri: string; size: number }> {
  if (!BOOKS_DIR.exists) BOOKS_DIR.create({ intermediates: true, idempotent: true });
  const safeName = originalName.replace(/[^\p{L}\p{N}._-]+/gu, '_');
  const target = new File(BOOKS_DIR, `${Date.now()}-${safeName}`);
  await new File(sourceUri).copy(target);
  return { uri: target.uri, size: target.size ?? 0 };
}

export async function getBooks(): Promise<BookRecord[]> {
  const db = await getDatabase();
  return db.getAllAsync<BookRecord>('SELECT * FROM books WHERE deleted_at IS NULL ORDER BY updated_at DESC');
}

export async function getBookById(id: string): Promise<BookRecord | null> {
  const db = await getDatabase();
  return (await db.getFirstAsync<BookRecord>('SELECT * FROM books WHERE id=? AND deleted_at IS NULL', id)) ?? null;
}

export async function requestBookBackup(id: string): Promise<BookRecord> {
  const db = await getDatabase();
  const book = await getBookById(id);
  if (!book) throw new Error('No encontramos este libro en tu biblioteca.');
  if (!book.local_uri) throw new Error('Primero descarga el libro a este dispositivo.');
  const updated: BookRecord = { ...book, auto_backup: 1, sync_state: 'pending', updated_at: new Date().toISOString() };
  await db.runAsync("UPDATE books SET auto_backup=1,sync_state='pending',updated_at=? WHERE id=?", updated.updated_at, id);
  await enqueueChange('book', id, 'upsert', updated);
  return updated;
}

export async function saveRestoredBookFile(id: string, uri: string, size: number): Promise<BookRecord> {
  const db = await getDatabase();
  await db.runAsync("UPDATE books SET local_uri=?,file_size=?,updated_at=? WHERE id=?", uri, size, new Date().toISOString(), id);
  const book = await getBookById(id);
  if (!book) throw new Error('No encontramos el libro después de descargarlo.');
  return book;
}

export async function addBook(input: NewBookInput): Promise<BookRecord> {
  const { uri, size } = await importBookFile(input.sourceUri, input.originalName);
  const now = new Date().toISOString();
  const title = input.title.trim() || input.originalName.replace(/\.[^.]+$/, '');
  const db = await getDatabase();
  const duplicate = await db.getFirstAsync<BookRecord>(
    'SELECT * FROM books WHERE deleted_at IS NULL AND lower(title)=lower(?) AND format=? AND file_size=? LIMIT 1',
    title,
    input.format,
    size,
  );
  if (duplicate) {
    new File(uri).delete();
    return duplicate;
  }
  const id = createRecordId();
  const book: BookRecord = {
    id, owner_id: null, title,
    author: input.author?.trim() ?? '', format: input.format, local_uri: uri, file_size: size,
    checksum: null, cover_uri: null, cover_cloud_url: null, tigris_key: null, progress: 0,
    current_position: null, total_pages: null, current_page: null, is_favorite: 0, status: 'unread',
    auto_backup: input.autoBackup ? 1 : 0, metadata_json: '{}', created_at: now, updated_at: now,
    deleted_at: null, sync_state: 'pending',
  };
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO books(id,title,author,format,local_uri,file_size,progress,is_favorite,status,auto_backup,
       metadata_json,created_at,updated_at,sync_state) VALUES(?,?,?,?,?,?,0,0,'unread',?,'{}',?,?,'pending')`,
      book.id, book.title, book.author, book.format, book.local_uri, book.file_size,
      book.auto_backup, now, now,
    );
    await txn.runAsync(
      'INSERT INTO sync_queue(entity,entity_id,operation,payload) VALUES(?,?,?,?)',
      'book', book.id, 'upsert', JSON.stringify(book),
    );
  });
  return book;
}

export async function enqueueChange(
  entity: QueueRecord['entity'],
  entityId: string,
  operation: QueueRecord['operation'],
  payload: unknown,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO sync_queue(entity,entity_id,operation,payload) VALUES(?,?,?,?)
     ON CONFLICT(entity,entity_id) DO UPDATE SET operation=excluded.operation,payload=excluded.payload,
     attempts=0,last_error=NULL,created_at=datetime('now')`,
    entity,
    entityId,
    operation,
    JSON.stringify(payload),
  );
}

export async function getPendingChanges(limit = 50): Promise<QueueRecord[]> {
  const db = await getDatabase();
  return db.getAllAsync<QueueRecord>('SELECT * FROM sync_queue ORDER BY id LIMIT ?', limit);
}

export async function markChangeSynced(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM sync_queue WHERE id = ?', id);
}

export async function markChangeFailed(id: number, message: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE sync_queue SET attempts=attempts+1,last_error=? WHERE id=?',
    message.slice(0, 1000),
    id,
  );
}
