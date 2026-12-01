import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Network from 'expo-network';
import { SafeAreaView } from 'react-native-safe-area-context';

import { syncPendingChanges } from '@/cloud/SyncService';
import { requireCloudSession, requireSupabase } from '@/cloud/supabase';
import { colors } from '@/theme/colors';
import type { BookFormat, BookRecord } from '@/database/SQLite';
import { useAppFont } from '@/fonts/FontProvider';

const formats: (BookFormat | 'all')[] = ['all', 'epub', 'pdf', 'docx', 'txt'];
const formatName: Record<BookFormat | 'all', string> = { all: 'Todos', epub: 'EPUB', pdf: 'PDF', docx: 'DOCX', txt: 'TXT' };
const coverColors: Record<BookFormat, [string, string]> = { epub: ['#16587B', '#DDEAF0'], pdf: ['#7C4639', '#F1E1D7'], docx: ['#446B56', '#DFE9DF'], txt: ['#7A633D', '#EEE5D3'] };

export default function LibraryScreen() {
  const router = useRouter();
  const { family } = useAppFont();
  const { width } = useWindowDimensions();
  const compact = width < 390;
  const horizontalPadding = width < 350 ? 16 : compact ? 20 : 28;
  const columns = width >= 1100 ? 5 : width >= 768 ? 4 : width >= 600 ? 3 : 2;
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [format, setFormat] = useState<BookFormat | 'all'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backupId, setBackupId] = useState<string | null>(null);

  const loadBooks = useCallback(async () => {
    try {
      if (Platform.OS === 'web') {
        const library = await import('@/database/browserLibrary');
        setBooks(await library.getBrowserBooks());
      } else {
        const library = await import('@/database/SQLite');
        setBooks(await library.getBooks());
      }
    } catch (cause) {
      console.error('Error al abrir la biblioteca local:', cause);
      setError(cause instanceof Error && cause.message ? `No se pudo abrir la biblioteca local: ${cause.message}` : 'No se pudo abrir la biblioteca local.');
    } finally {
      setLoading(false);
    }
  }, []);

  const syncQueuedBackups = useCallback(async () => {
    if (Platform.OS === 'web') return;
    const network = await Network.getNetworkStateAsync();
    if (!network.isConnected || network.isInternetReachable === false) return;
    const { supabase } = await import('@/cloud/supabase');
    if (!supabase) return;
    await requireCloudSession();
    await syncPendingChanges();
    await loadBooks();
  }, [loadBooks]);

  // Loading persisted library data is an external-system effect and updates after the async read.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadBooks(); }, [loadBooks]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = Network.addNetworkStateListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) void syncQueuedBackups().catch((cause) => setError(cause instanceof Error ? cause.message : 'No se pudo reanudar el respaldo en la nube.'));
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncQueuedBackups().catch((cause) => setError(cause instanceof Error ? cause.message : 'No se pudo reanudar el respaldo en la nube.'));
    });
    return () => { subscription.remove(); appState.remove(); };
  }, [syncQueuedBackups]);

  const backupBook = async (book: BookRecord) => {
    if (Platform.OS === 'web') {
      setError('El respaldo de Tigris está disponible desde la app Android o iPhone.');
      return;
    }
    setBackupId(book.id);
    setError('');
    setNotice('');
    try {
      requireSupabase();
      const library = await import('@/database/SQLite');
      await library.requestBookBackup(book.id);
      const network = await Network.getNetworkStateAsync();
      if (!network.isConnected || network.isInternetReachable === false) {
        setNotice('El libro quedó en cola y se enviará a Tigris cuando vuelva la conexión.');
      } else {
        await requireCloudSession();
        const result = await syncPendingChanges();
        if (result.deferred > 0) throw new Error('El respaldo quedó pendiente. Comprueba tu conexión e inténtalo otra vez.');
        setNotice('Copia guardada en Tigris. También puedes leer el libro sin conexión.');
      }
      await loadBooks();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el libro en Tigris.');
    } finally {
      setBackupId(null);
    }
  };

  const downloadBook = async (book: BookRecord) => {
    if (Platform.OS === 'web') {
      setError('La descarga desde Tigris requiere la app Android o iPhone.');
      return;
    }
    if (!book.tigris_key) {
      setError('Este libro todavía no tiene una copia en Tigris. Envíalo desde el dispositivo donde se importó.');
      return;
    }
    setBackupId(book.id);
    setError('');
    setNotice('');
    try {
      await requireCloudSession();
      const { downloadFromTigris } = await import('@/cloud/tigrisStorage');
      const library = await import('@/database/SQLite');
      const restored = await downloadFromTigris(book.tigris_key, `${book.id}.${book.format}`);
      await library.saveRestoredBookFile(book.id, restored.uri, restored.size);
      setNotice('Libro descargado. Ahora está disponible sin conexión.');
      await loadBooks();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo descargar el libro desde Tigris.');
    } finally {
      setBackupId(null);
    }
  };

  const visibleBooks = useMemo(() => books.filter((book) => {
    const matchesFormat = format === 'all' || book.format === format;
    const query = search.trim().toLocaleLowerCase();
    return matchesFormat && (!query || `${book.title} ${book.author}`.toLocaleLowerCase().includes(query));
  }), [books, format, search]);

  const importBook = async () => {
    setImporting(true);
    setError('');
    try {
      const picker = await import('expo-document-picker');
      const result = await picker.getDocumentAsync({
        type: ['application/epub+zip', 'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const extension = asset.name.split('.').pop()?.toLowerCase();
      if (!extension || !['epub', 'pdf', 'docx', 'txt'].includes(extension)) {
        setError('Elige un archivo EPUB, PDF, DOCX o TXT.');
        return;
      }
      const bookFormat = extension as BookFormat;
      let book: BookRecord;
      if (Platform.OS === 'web') {
        if (!asset.file) throw new Error('No se pudo acceder al archivo que seleccionaste.');
        const library = await import('@/database/browserLibrary');
        book = await library.addBrowserBook(asset.file, bookFormat);
      } else {
        const library = await import('@/database/SQLite');
        book = await library.addBook({ title: asset.name.replace(/\.[^.]+$/, ''), author: '', format: bookFormat, sourceUri: asset.uri, originalName: asset.name });
      }
      setBooks((current) => [book, ...current.filter((item) => item.id !== book.id)]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo importar el libro.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={[styles.page, { maxWidth: width >= 900 ? 1160 : 720, paddingHorizontal: horizontalPadding, paddingTop: Platform.OS === 'web' ? 88 : compact ? 18 : 26 }]}>
        <View style={styles.headingRow}>
          <View style={styles.headingCopy}><Text style={styles.eyebrow}>TU COLECCIÓN PERSONAL</Text><Text style={[styles.title, { fontFamily: family }]}>Biblioteca</Text><Text style={styles.subtitle}>Tus libros, listos para acompañarte en cualquier lugar.</Text></View>
          <Pressable onPress={importBook} disabled={importing} style={styles.importButton} accessibilityRole="button">
            {importing ? <ActivityIndicator color={colors.white} /> : <Text style={styles.importButtonText}>＋  Importar libro</Text>}
          </Pressable>
        </View>

        <View style={styles.toolbar}>
          <View style={styles.searchBox}><Text style={styles.searchIcon}>⌕</Text><TextInput value={search} onChangeText={setSearch} placeholder="Buscar por título o autor" placeholderTextColor="#8290A0" style={styles.searchInput} accessibilityLabel="Buscar libros" /></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {formats.map((item) => <Pressable key={item} onPress={() => setFormat(item)} style={[styles.filterChip, item === format && styles.filterChipActive]}><Text style={[styles.filterText, item === format && styles.filterTextActive]}>{formatName[item]}</Text></Pressable>)}
          </ScrollView>
        </View>

        <View style={styles.resultsHeading}><Text style={[styles.resultsTitle, { fontFamily: family }]}>{search ? 'Resultados' : 'Todos tus libros'}</Text><Text style={styles.resultsCount}>{visibleBooks.length} {visibleBooks.length === 1 ? 'libro' : 'libros'}</Text></View>

        {loading ? <ActivityIndicator color={colors.blue} style={styles.loader} /> : visibleBooks.length ? (
          <View style={[styles.grid, { gap: width < 400 ? 12 : 20 }]}>
            {visibleBooks.map((book) => <LibraryBook key={book.id} book={book} width={`${100 / columns}%`} uploading={backupId === book.id} onRead={() => router.push({ pathname: '/reader/[id]' as never, params: { id: book.id } })} onBackup={() => void (book.local_uri ? backupBook(book) : downloadBook(book))} />)}
          </View>
        ) : (
          <View style={styles.empty}>
            <View style={styles.emptyBook}><View style={styles.emptyBookLine} /><View style={styles.emptyBookLineShort} /></View>
            <Text style={[styles.emptyTitle, { fontFamily: family }]}>{search || format !== 'all' ? 'No encontramos libros' : 'Tu biblioteca está lista'}</Text>
            <Text style={styles.emptyText}>{search || format !== 'all' ? 'Prueba con otra búsqueda o formato.' : 'Importa tu primer libro. Lo guardaremos en este dispositivo para que puedas volver a él sin conexión.'}</Text>
            {!search && format === 'all' && <Pressable onPress={importBook} style={styles.emptyButton}><Text style={styles.emptyButtonText}>＋  Añadir un libro</Text></Pressable>}
          </View>
        )}
        {!!error && <Pressable onPress={() => { setLoading(true); setError(''); void loadBooks(); void syncQueuedBackups(); }} accessibilityRole="button" style={styles.errorPanel}><Text style={styles.errorText}>{error}</Text><Text style={styles.retryText}>Reintentar</Text></Pressable>}
        {!!notice && <View accessibilityRole="status" style={styles.successPanel}><Text style={styles.successText}>{notice}</Text></View>}
        <Text style={styles.localNote}>◉  Tus archivos se conservan en tu dispositivo.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function LibraryBook({ book, width, uploading, onRead, onBackup }: {
  book: BookRecord;
  width: `${number}%`;
  uploading: boolean;
  onRead: () => void;
  onBackup: () => void;
}) {
  const [cover, tint] = coverColors[book.format];
  return (
    <View style={[styles.bookItem, { width }]}>
      <Pressable onPress={onRead} accessibilityRole="button" accessibilityLabel={`Leer ${book.title}`} style={({ pressed }) => [styles.cover, { backgroundColor: tint }, pressed && styles.coverPressed]}><View style={[styles.spine, { backgroundColor: cover }]} /><View style={styles.coverContent}><Text style={[styles.coverTitle, { color: cover }]} numberOfLines={3}>{book.title}</Text><View style={[styles.coverRule, { backgroundColor: cover }]} /><Text style={[styles.coverFormat, { color: cover }]}>{formatName[book.format]}</Text></View></Pressable>
      <Text style={styles.bookTitle} numberOfLines={1}>{book.title}</Text><Text style={styles.bookAuthor} numberOfLines={1}>{book.author || 'Autor por añadir'}</Text>
      <View style={styles.bookMeta}><Text style={styles.bookStatus}>{book.status === 'reading' ? 'Leyendo' : book.status === 'finished' ? 'Terminado' : 'Sin empezar'}</Text>{book.progress > 0 && <Text style={styles.bookProgress}>{Math.round(book.progress * 100)}%</Text>}</View>
      <Pressable onPress={onRead} style={styles.readButton} accessibilityRole="button"><Text style={styles.readButtonText}>Abrir libro</Text></Pressable>
      <Pressable onPress={onBackup} disabled={uploading} style={({ pressed }) => [styles.backupButton, pressed && styles.buttonPressed, uploading && styles.buttonDisabled]} accessibilityRole="button" accessibilityLabel={`Guardar ${book.title} en Tigris`}>
        {uploading ? <ActivityIndicator size="small" color={colors.venice} /> : <Text style={styles.backupButtonText}>{book.local_uri ? book.sync_state === 'synced' && book.tigris_key ? '✓ En Tigris' : book.auto_backup ? '↻ Reintentar nube' : '↑ Enviar a Tigris' : '↓ Descargar offline'}</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.paper },
  page: { width: '100%', alignSelf: 'center', paddingHorizontal: 28, paddingTop: Platform.OS === 'web' ? 88 : 26, paddingBottom: 70 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap' },
  headingCopy: { flexShrink: 1 }, eyebrow: { color: colors.venice, fontSize: 9, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: colors.navy, fontFamily: 'Fraunces', fontSize: 38, marginTop: 7 }, subtitle: { color: colors.textSecondary, fontSize: 13, marginTop: 5, lineHeight: 19 },
  importButton: { backgroundColor: colors.blue, borderRadius: 15, paddingHorizontal: 18, paddingVertical: 13, minHeight: 46, justifyContent: 'center' }, importButtonText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  toolbar: { gap: 13, marginTop: 28 }, searchBox: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.white, borderColor: '#E8E6E1', borderWidth: 1, borderRadius: 13, paddingHorizontal: 13, height: 46 },
  searchIcon: { fontSize: 22, lineHeight: 25, color: colors.textSecondary }, searchInput: { flex: 1, color: colors.navy },
  filters: { gap: 8 }, filterChip: { borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center', borderRadius: 22, backgroundColor: colors.white }, filterChipActive: { backgroundColor: colors.navy, borderColor: colors.navy }, filterText: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' }, filterTextActive: { color: colors.white },
  resultsHeading: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 29, marginBottom: 17 }, resultsTitle: { color: colors.navy, fontFamily: 'Fraunces', fontSize: 23 }, resultsCount: { color: colors.textSecondary, fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' }, bookItem: { maxWidth: 190, paddingRight: 10, marginBottom: 18 }, cover: { aspectRatio: 0.72, maxHeight: 225, width: '100%', borderRadius: 10, flexDirection: 'row', overflow: 'hidden', padding: 14, shadowColor: colors.navy, shadowOpacity: 0.12, shadowRadius: 12, elevation: 3 }, coverPressed: { opacity: 0.84, transform: [{ scale: 0.985 }] }, spine: { width: 5, marginTop: -14, marginBottom: -14, marginLeft: -14, marginRight: 12, opacity: 0.9 }, coverContent: { flex: 1, justifyContent: 'center', alignItems: 'center' }, coverTitle: { fontFamily: 'Fraunces', fontSize: 16, lineHeight: 19, textAlign: 'center', fontWeight: '600' }, coverRule: { height: 1, width: 30, opacity: 0.5, marginTop: 13 }, coverFormat: { fontSize: 8, fontWeight: '700', letterSpacing: 1.4, marginTop: 9 },
  bookTitle: { color: colors.navy, fontSize: 12, fontWeight: '700', marginTop: 11 }, bookAuthor: { color: colors.textSecondary, fontSize: 10, marginTop: 4 }, bookMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }, bookStatus: { color: colors.venice, fontSize: 9, fontWeight: '600' }, bookProgress: { color: colors.textSecondary, fontSize: 9 },
  readButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, backgroundColor: colors.navy, marginTop: 12 }, readButtonText: { color: colors.white, fontWeight: '700', fontSize: 11 },
  backupButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, backgroundColor: '#E8F0F3', marginTop: 7 }, backupButtonText: { color: colors.venice, fontWeight: '700', fontSize: 10 }, buttonPressed: { opacity: 0.75 }, buttonDisabled: { opacity: 0.65 },
  empty: { alignItems: 'center', paddingHorizontal: 22, paddingVertical: 42, borderRadius: 22, borderWidth: 1, borderStyle: 'dashed', borderColor: '#C9D4D9', backgroundColor: '#FFFFFF90' }, emptyBook: { width: 45, height: 58, borderRadius: 6, borderLeftWidth: 5, borderLeftColor: colors.venice, backgroundColor: '#E6EFF2', justifyContent: 'center', paddingHorizontal: 7, gap: 6 }, emptyBookLine: { height: 2, width: '90%', backgroundColor: colors.rock }, emptyBookLineShort: { height: 2, width: '62%', backgroundColor: colors.rock }, emptyTitle: { color: colors.navy, fontFamily: 'Fraunces', fontSize: 22, marginTop: 15 }, emptyText: { color: colors.textSecondary, fontSize: 12, maxWidth: 350, textAlign: 'center', lineHeight: 18, marginTop: 7 }, emptyButton: { backgroundColor: colors.blue, borderRadius: 13, paddingHorizontal: 17, paddingVertical: 12, marginTop: 17 }, emptyButtonText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  loader: { padding: 35 }, errorPanel: { marginTop: 14, padding: 13, borderRadius: 12, backgroundColor: '#FBEFED' }, errorText: { color: '#A33B31', fontSize: 12 }, retryText: { color: colors.blue, fontSize: 13, fontWeight: '700', marginTop: 8, minHeight: 32, textAlignVertical: 'center' }, localNote: { color: colors.textSecondary, fontSize: 10, marginTop: 28, textAlign: 'center' },
  successPanel: { marginTop: 14, padding: 13, borderRadius: 12, backgroundColor: '#E8F4EC' }, successText: { color: '#286346', fontSize: 12, lineHeight: 18 },
});
