import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';
import type { BookFormat, BookRecord } from '@/database/SQLite';

const formats: (BookFormat | 'all')[] = ['all', 'epub', 'pdf', 'docx', 'txt'];
const formatName: Record<BookFormat | 'all', string> = { all: 'Todos', epub: 'EPUB', pdf: 'PDF', docx: 'DOCX', txt: 'TXT' };
const coverColors: Record<BookFormat, [string, string]> = { epub: ['#16587B', '#DDEAF0'], pdf: ['#7C4639', '#F1E1D7'], docx: ['#446B56', '#DFE9DF'], txt: ['#7A633D', '#EEE5D3'] };

export default function LibraryScreen() {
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

  const loadBooks = useCallback(async () => {
    try {
      if (Platform.OS === 'web') {
        const library = await import('@/database/browserLibrary');
        setBooks(await library.getBrowserBooks());
      } else {
        const library = await import('@/database/SQLite');
        setBooks(await library.getBooks());
      }
    } catch {
      setError('No se pudo leer la biblioteca local.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Loading persisted library data is an external-system effect and updates after the async read.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadBooks(); }, [loadBooks]);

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
      setBooks((current) => [book, ...current]);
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
          <View style={styles.headingCopy}><Text style={styles.eyebrow}>TU COLECCIÓN PERSONAL</Text><Text style={styles.title}>Biblioteca</Text><Text style={styles.subtitle}>Tus libros, listos para acompañarte en cualquier lugar.</Text></View>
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

        <View style={styles.resultsHeading}><Text style={styles.resultsTitle}>{search ? 'Resultados' : 'Todos tus libros'}</Text><Text style={styles.resultsCount}>{visibleBooks.length} {visibleBooks.length === 1 ? 'libro' : 'libros'}</Text></View>

        {loading ? <ActivityIndicator color={colors.blue} style={styles.loader} /> : visibleBooks.length ? (
          <View style={[styles.grid, { gap: width < 400 ? 12 : 20 }]}>
            {visibleBooks.map((book) => <LibraryBook key={book.id} book={book} width={`${100 / columns}%`} />)}
          </View>
        ) : (
          <View style={styles.empty}>
            <View style={styles.emptyBook}><View style={styles.emptyBookLine} /><View style={styles.emptyBookLineShort} /></View>
            <Text style={styles.emptyTitle}>{search || format !== 'all' ? 'No encontramos libros' : 'Tu biblioteca está lista'}</Text>
            <Text style={styles.emptyText}>{search || format !== 'all' ? 'Prueba con otra búsqueda o formato.' : 'Importa tu primer libro. Lo guardaremos en este dispositivo para que puedas volver a él sin conexión.'}</Text>
            {!search && format === 'all' && <Pressable onPress={importBook} style={styles.emptyButton}><Text style={styles.emptyButtonText}>＋  Añadir un libro</Text></Pressable>}
          </View>
        )}
        {!!error && <Text style={styles.errorText}>{error}</Text>}
        <Text style={styles.localNote}>◉  Tus archivos se conservan en tu dispositivo.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function LibraryBook({ book, width }: { book: BookRecord; width: `${number}%` }) {
  const [cover, tint] = coverColors[book.format];
  return (
    <View style={[styles.bookItem, { width }]}>
      <View style={[styles.cover, { backgroundColor: tint }]}><View style={[styles.spine, { backgroundColor: cover }]} /><View style={styles.coverContent}><Text style={[styles.coverTitle, { color: cover }]} numberOfLines={3}>{book.title}</Text><View style={[styles.coverRule, { backgroundColor: cover }]} /><Text style={[styles.coverFormat, { color: cover }]}>{formatName[book.format]}</Text></View></View>
      <Text style={styles.bookTitle} numberOfLines={1}>{book.title}</Text><Text style={styles.bookAuthor} numberOfLines={1}>{book.author || 'Autor por añadir'}</Text>
      <View style={styles.bookMeta}><Text style={styles.bookStatus}>{book.status === 'reading' ? 'Leyendo' : book.status === 'finished' ? 'Terminado' : 'Sin empezar'}</Text>{book.progress > 0 && <Text style={styles.bookProgress}>{Math.round(book.progress * 100)}%</Text>}</View>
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
  grid: { flexDirection: 'row', flexWrap: 'wrap' }, bookItem: { maxWidth: 190, paddingRight: 10, marginBottom: 18 }, cover: { aspectRatio: 0.72, maxHeight: 225, width: '100%', borderRadius: 10, flexDirection: 'row', overflow: 'hidden', padding: 14, shadowColor: colors.navy, shadowOpacity: 0.12, shadowRadius: 12, elevation: 3 }, spine: { width: 5, marginTop: -14, marginBottom: -14, marginLeft: -14, marginRight: 12, opacity: 0.9 }, coverContent: { flex: 1, justifyContent: 'center', alignItems: 'center' }, coverTitle: { fontFamily: 'Fraunces', fontSize: 16, lineHeight: 19, textAlign: 'center', fontWeight: '600' }, coverRule: { height: 1, width: 30, opacity: 0.5, marginTop: 13 }, coverFormat: { fontSize: 8, fontWeight: '700', letterSpacing: 1.4, marginTop: 9 },
  bookTitle: { color: colors.navy, fontSize: 12, fontWeight: '700', marginTop: 11 }, bookAuthor: { color: colors.textSecondary, fontSize: 10, marginTop: 4 }, bookMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }, bookStatus: { color: colors.venice, fontSize: 9, fontWeight: '600' }, bookProgress: { color: colors.textSecondary, fontSize: 9 },
  empty: { alignItems: 'center', paddingHorizontal: 22, paddingVertical: 42, borderRadius: 22, borderWidth: 1, borderStyle: 'dashed', borderColor: '#C9D4D9', backgroundColor: '#FFFFFF90' }, emptyBook: { width: 45, height: 58, borderRadius: 6, borderLeftWidth: 5, borderLeftColor: colors.venice, backgroundColor: '#E6EFF2', justifyContent: 'center', paddingHorizontal: 7, gap: 6 }, emptyBookLine: { height: 2, width: '90%', backgroundColor: colors.rock }, emptyBookLineShort: { height: 2, width: '62%', backgroundColor: colors.rock }, emptyTitle: { color: colors.navy, fontFamily: 'Fraunces', fontSize: 22, marginTop: 15 }, emptyText: { color: colors.textSecondary, fontSize: 12, maxWidth: 350, textAlign: 'center', lineHeight: 18, marginTop: 7 }, emptyButton: { backgroundColor: colors.blue, borderRadius: 13, paddingHorizontal: 17, paddingVertical: 12, marginTop: 17 }, emptyButtonText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  loader: { padding: 35 }, errorText: { color: '#A33B31', fontSize: 12, marginTop: 14 }, localNote: { color: colors.textSecondary, fontSize: 10, marginTop: 28, textAlign: 'center' },
});
