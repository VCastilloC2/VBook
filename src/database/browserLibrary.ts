import type { BookFormat, BookRecord } from './SQLite';

const DATABASE_NAME = 'vbook-browser-library';
const STORE_NAME = 'books';

interface BrowserBookRow { book: BookRecord; file: File; }

function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME, { keyPath: 'book.id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir la biblioteca local.'));
  });
}

function runRequest<T>(database: IDBDatabase, mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = action(database.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('No se pudo guardar la biblioteca.'));
  });
}

export async function getBrowserBooks(): Promise<BookRecord[]> {
  const database = await openLibrary();
  const rows = await runRequest<BrowserBookRow[]>(database, 'readonly', (store) => store.getAll());
  database.close();
  return rows.map((row) => row.book).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function addBrowserBook(file: File, format: BookFormat): Promise<BookRecord> {
  const database = await openLibrary();
  const current = await runRequest<BrowserBookRow[]>(database, 'readonly', (store) => store.getAll());
  const matching = current.find((row) => row.book.format === format && row.file.size === file.size && row.file.name.toLocaleLowerCase() === file.name.toLocaleLowerCase());
  if (matching) {
    database.close();
    return matching.book;
  }
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const book: BookRecord = {
    id,
    owner_id: null,
    title: file.name.replace(/\.[^.]+$/, ''),
    author: '',
    format,
    local_uri: `indexeddb://${id}`,
    file_size: file.size,
    checksum: null,
    cover_uri: null,
    cover_cloud_url: null,
    tigris_key: null,
    progress: 0,
    current_position: null,
    total_pages: null,
    current_page: null,
    is_favorite: 0,
    status: 'unread',
    auto_backup: 0,
    metadata_json: '{}',
    created_at: now,
    updated_at: now,
    deleted_at: null,
    sync_state: 'local',
  };
  await runRequest<IDBValidKey>(database, 'readwrite', (store) => store.put({ book, file } satisfies BrowserBookRow));
  database.close();
  return book;
}

export async function getBrowserBookFile(id: string): Promise<File | null> {
  const database = await openLibrary();
  const row = await runRequest<BrowserBookRow | undefined>(database, 'readonly', (store) => store.get(id));
  database.close();
  return row?.file ?? null;
}
