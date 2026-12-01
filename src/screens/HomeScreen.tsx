import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';
import type { BookFormat, BookRecord } from '@/database/SQLite';
import { useAppFont } from '@/fonts/FontProvider';

const formatLabels: Record<BookFormat, string> = { epub: 'EPUB', pdf: 'PDF', docx: 'DOCX', txt: 'TXT' };

export default function HomeScreen() {
  const router = useRouter();
  const { family } = useAppFont();
  const { width } = useWindowDimensions();
  const compact = width < 390;
  const wide = width >= 768;
  const horizontalPadding = width < 350 ? 16 : compact ? 20 : 28;
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const recentBooks = useMemo(() => books.slice(0, 4), [books]);
  const featured = books.find((book) => book.status === 'reading') ?? books[0];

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

  // Loading persisted library data is an external-system effect and updates after the async read.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadBooks(); }, [loadBooks]);

  const importBook = async () => {
    setImporting(true);
    setError('');
    try {
      const DocumentPicker = await import('expo-document-picker');
      const result = await DocumentPicker.getDocumentAsync({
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
      const format = extension as BookFormat;
      if (Platform.OS === 'web') {
        if (!asset.file) throw new Error('El navegador no entregó el archivo seleccionado.');
        const library = await import('@/database/browserLibrary');
        const book = await library.addBrowserBook(asset.file, format);
        setBooks((current) => [book, ...current.filter((item) => item.id !== book.id)]);
      } else {
        const library = await import('@/database/SQLite');
        const book = await library.addBook({ title: asset.name.replace(/\.[^.]+$/, ''), sourceUri: asset.uri, originalName: asset.name, format });
        setBooks((current) => [book, ...current.filter((item) => item.id !== book.id)]);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo importar el libro.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={[styles.page, { maxWidth: wide ? 1160 : 720, paddingHorizontal: horizontalPadding, paddingTop: compact ? 16 : 24, paddingBottom: 128 }]}>
        <View style={styles.header}>
          <View>
            <View style={styles.wordmarkRow}><View style={styles.brandMark}><BookGlyph /></View><Text style={styles.wordmark}>VBook</Text></View>
            <Text style={styles.eyebrow}>TU ESPACIO DE LECTURA</Text>
          </View>
        </View>

        <View style={styles.greeting}>
          <Text style={styles.kicker}>UN MOMENTO PARA LEER</Text>
          <Text style={[styles.title, { fontFamily: family, fontSize: compact ? 37 : width < 600 ? 41 : 44, lineHeight: compact ? 43 : width < 600 ? 47 : 50 }]}>Una pausa,{ '\n' }una buena historia.</Text>
          <Text style={styles.subtitle}>Tus libros te esperan aquí, incluso cuando no tienes conexión.</Text>
        </View>

        <View style={[styles.dashboard, wide && styles.dashboardWide]}>
          <View style={[styles.heroCard, compact && styles.heroCardCompact, wide && styles.heroCardWide]}>
            <View style={styles.heroTopline}><Text style={styles.heroEyebrow}>{featured ? 'CONTINUAR LEYENDO' : 'EMPIEZA A LEER'}</Text><Text style={styles.offlinePill}><Text style={styles.offlineDot}>●</Text> Disponible sin conexión</Text></View>
            {featured ? (
              <>
                <Text style={[styles.heroTitle, compact && styles.heroTitleCompact, { fontFamily: family }]} numberOfLines={2}>{featured.title}</Text>
                <Text style={styles.heroAuthor}>{featured.author || 'Autor por añadir'} · {formatLabels[featured.format]}</Text>
                <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.max(4, featured.progress * 100)}%` }]} /></View>
                <View style={styles.progressMeta}><Text style={styles.progressText}>{Math.round(featured.progress * 100)}% leído</Text><Text style={styles.progressText}>{featured.current_page ? `Página ${featured.current_page}` : 'Listo para continuar'}</Text></View>
                <Pressable onPress={() => router.push({ pathname: '/reader/[id]' as never, params: { id: featured.id } })} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Continuar leyendo</Text><Text style={styles.primaryArrow}>→</Text></Pressable>
              </>
            ) : (
              <>
                <Text style={[styles.heroTitle, compact && styles.heroTitleCompact, { fontFamily: family }]}>Hazle espacio a tu próxima historia.</Text>
                <Text style={styles.heroAuthor}>Importa un libro y guárdalo en este dispositivo para leerlo sin internet.</Text>
                <Pressable onPress={importBook} disabled={importing} style={[styles.primaryButton, importing && styles.disabledButton]}>
                  {importing ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryButtonText}>＋  Importar mi primer libro</Text>}
                  {!importing && <Text style={styles.primaryArrow}>→</Text>}
                </Pressable>
              </>
            )}
          </View>

          <View style={styles.sideColumn}>
            <View style={styles.statCard}><Text style={styles.statLabel}>EN TU BIBLIOTECA</Text><Text style={[styles.statValue, { fontFamily: family }]}>{books.length.toString().padStart(2, '0')}</Text><Text style={styles.statCaption}>{books.length === 1 ? 'libro guardado' : 'libros guardados'} en este dispositivo</Text><View style={styles.statRule} /><Text style={styles.statFoot}>Tus archivos permanecen contigo.</Text></View>
            <View style={styles.quoteCard}><Text style={styles.quoteMark}>“</Text><Text style={[styles.quoteText, { fontFamily: family }]}>Leer es viajar sin moverse del lugar.</Text><Text style={styles.quoteAttribution}>— VBook</Text></View>
          </View>
        </View>

        <View style={styles.sectionHeader}><View style={{ flex: 1, minWidth: 0 }}><Text style={styles.sectionEyebrow}>TU COLECCIÓN</Text><Text style={[styles.sectionTitle, { fontFamily: family }]} numberOfLines={2}>Leídos recientemente</Text></View><Pressable onPress={() => router.push('/explore')} style={styles.textLinkButton}><Text style={styles.textLink}>Ver biblioteca →</Text></Pressable></View>
        {loading ? <ActivityIndicator color={colors.blue} style={styles.loader} /> : recentBooks.length ? (
          <View style={styles.bookGrid}>{recentBooks.map((book) => <BookTile key={book.id} book={book} onPress={() => router.push({ pathname: '/reader/[id]' as never, params: { id: book.id } })} />)}</View>
        ) : (
          <Pressable style={styles.emptyCard} onPress={importBook}>
            <View style={styles.emptyIcon}><BookGlyph /></View><View style={styles.emptyCopy}><Text style={styles.emptyTitle}>Tu próxima lectura empieza aquí</Text><Text style={styles.emptySubtitle}>Añade EPUB, PDF, DOCX o TXT. Se guardará localmente.</Text></View><Text style={styles.emptyArrow}>＋</Text>
          </Pressable>
        )}
        {!!error && <Pressable onPress={() => { setLoading(true); setError(''); void loadBooks(); }} accessibilityRole="button" style={styles.errorPanel}><Text style={styles.errorText}>{error}</Text><Text style={styles.retryText}>Reintentar</Text></Pressable>}

        <View style={styles.footer}><Text style={styles.footerBrand}>VBOOK</Text><Text style={styles.footerText}>Hecho para leer a tu ritmo.</Text></View>
      </ScrollView>
    </SafeAreaView>
  );
}

function BookTile({ book, onPress }: { book: BookRecord; onPress: () => void }) {
  const palettes: Record<BookFormat, [string, string]> = {
    epub: ['#16587B', '#DDEAF0'], pdf: ['#7C4639', '#F1E1D7'], docx: ['#446B56', '#DFE9DF'], txt: ['#7A633D', '#EEE5D3'],
  };
  const [cover, tint] = palettes[book.format];
  return (
    <Pressable onPress={onPress} style={styles.bookTile}>
      <View style={[styles.bookCover, { backgroundColor: tint }]}><View style={[styles.bookSpine, { backgroundColor: cover }]} /><View style={styles.coverLines}><View style={[styles.coverLine, { backgroundColor: cover, width: '74%' }]} /><View style={[styles.coverLine, { backgroundColor: cover, width: '52%' }]} /><Text style={[styles.coverFormat, { color: cover }]}>{formatLabels[book.format]}</Text></View></View>
      <Text style={styles.bookTitle} numberOfLines={1}>{book.title}</Text><Text style={styles.bookAuthor} numberOfLines={1}>{book.author || 'Autor por añadir'}</Text>
    </Pressable>
  );
}

function BookGlyph() {
  return <View style={styles.glyph}><View style={[styles.glyphPage, styles.glyphLeft]} /><View style={[styles.glyphPage, styles.glyphRight]} /></View>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.paper },
  page: { width: '100%', alignSelf: 'center', paddingHorizontal: 28, paddingTop: 24, paddingBottom: 128 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', marginBottom: 48 },
  wordmarkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  wordmark: { color: colors.navy, fontSize: 22, fontWeight: '700', letterSpacing: -0.6 },
  eyebrow: { color: colors.textSecondary, fontSize: 9, fontWeight: '700', letterSpacing: 1.5, marginTop: 5, marginLeft: 46 },
  greeting: { marginBottom: 34 },
  kicker: { color: colors.venice, fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginBottom: 14 },
  title: { color: colors.navy, fontFamily: 'Fraunces', fontSize: 44, lineHeight: 50, letterSpacing: -1.2 },
  subtitle: { maxWidth: 450, color: colors.textSecondary, fontSize: 15, lineHeight: 23, marginTop: 12 },
  dashboard: { gap: 18 }, dashboardWide: { flexDirection: 'row', alignItems: 'stretch' },
  heroCard: { backgroundColor: colors.navy, borderRadius: 25, padding: 25, minHeight: 275, justifyContent: 'space-between', overflow: 'hidden' },
  heroCardCompact: { padding: 20, minHeight: 260 },
  heroCardWide: { flex: 1.4, padding: 32 },
  heroTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  heroEyebrow: { color: colors.rock, fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  offlinePill: { color: '#E1EAF0', fontSize: 10, backgroundColor: '#183653', borderRadius: 18, paddingHorizontal: 10, paddingVertical: 7 },
  offlineDot: { color: '#8FC5A6', fontSize: 8 },
  heroTitle: { color: colors.white, fontFamily: 'Fraunces', fontSize: 30, lineHeight: 36, marginTop: 28, maxWidth: 520 },
  heroTitleCompact: { fontSize: 26, lineHeight: 31, marginTop: 24 },
  heroAuthor: { color: '#C5D2DE', fontSize: 13, lineHeight: 20, marginTop: 8, maxWidth: 480 },
  progressTrack: { height: 4, backgroundColor: '#31506E', borderRadius: 4, marginTop: 25 },
  progressFill: { height: 4, borderRadius: 4, backgroundColor: colors.rock },
  progressMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  progressText: { color: '#C5D2DE', fontSize: 10 },
  primaryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.blue, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, marginTop: 22, minHeight: 48 },
  primaryButtonText: { color: colors.white, fontSize: 13, fontWeight: '700' }, primaryArrow: { color: colors.white, fontSize: 19 },
  disabledButton: { opacity: 0.7 },
  sideColumn: { flex: 0.8, gap: 14 },
  statCard: { flex: 1, backgroundColor: colors.white, borderRadius: 23, padding: 22, borderWidth: 1, borderColor: '#ECEAE4' },
  statLabel: { color: colors.textSecondary, fontSize: 9, letterSpacing: 1.2, fontWeight: '700' },
  statValue: { color: colors.navy, fontFamily: 'Fraunces', fontSize: 48, lineHeight: 56, marginTop: 10 },
  statCaption: { color: colors.textSecondary, fontSize: 12 }, statRule: { height: 1, backgroundColor: '#E8E6E1', marginVertical: 14 },
  statFoot: { color: colors.venice, fontSize: 11 },
  quoteCard: { flex: 1, backgroundColor: '#E8F0F3', borderRadius: 23, padding: 19, minHeight: 112 },
  quoteMark: { color: colors.venice, fontFamily: 'Fraunces', fontSize: 32, lineHeight: 30 }, quoteText: { color: colors.navy, fontFamily: 'Fraunces', fontSize: 17, lineHeight: 22 }, quoteAttribution: { color: colors.textSecondary, fontSize: 10, marginTop: 8 },
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 44, marginBottom: 17 },
  sectionEyebrow: { color: colors.venice, fontSize: 9, letterSpacing: 1.4, fontWeight: '700' }, sectionTitle: { color: colors.navy, fontFamily: 'Fraunces', fontSize: 25, marginTop: 5 },
  textLinkButton: { minHeight: 48, justifyContent: 'center', flexShrink: 0 }, textLink: { color: colors.blue, fontSize: 12, fontWeight: '600' },
  bookGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  bookTile: { width: 148, marginBottom: 4 }, bookCover: { height: 176, borderRadius: 10, padding: 14, flexDirection: 'row', overflow: 'hidden', shadowColor: '#0B1F3A', shadowOpacity: 0.12, shadowRadius: 12, elevation: 3 },
  bookSpine: { width: 4, marginLeft: -14, marginTop: -14, marginBottom: -14, marginRight: 12, opacity: 0.85 }, coverLines: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 }, coverLine: { height: 2, opacity: 0.5 }, coverFormat: { fontSize: 9, fontWeight: '700', letterSpacing: 1.3, marginTop: 17 },
  bookTitle: { color: colors.navy, fontSize: 12, fontWeight: '700', marginTop: 11 }, bookAuthor: { color: colors.textSecondary, fontSize: 10, marginTop: 4 },
  emptyCard: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: '#C7D2D8', borderRadius: 20, padding: 18, backgroundColor: '#FFFFFF90' },
  emptyIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#E5EFF3', alignItems: 'center', justifyContent: 'center' }, emptyCopy: { flex: 1 }, emptyTitle: { color: colors.navy, fontSize: 13, fontWeight: '700' }, emptySubtitle: { color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: 4 }, emptyArrow: { color: colors.blue, fontSize: 23, paddingHorizontal: 5 },
  loader: { padding: 30 }, errorPanel: { marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: '#FBEFED' }, errorText: { color: '#A33B31', fontSize: 12 }, retryText: { color: colors.blue, fontSize: 13, fontWeight: '700', marginTop: 8, minHeight: 32, textAlignVertical: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 17, marginTop: 46 }, footerBrand: { color: colors.venice, fontSize: 9, fontWeight: '800', letterSpacing: 2 }, footerText: { color: colors.textSecondary, fontSize: 10 },
  glyph: { width: 19, height: 15, flexDirection: 'row', gap: 1 }, glyphPage: { flex: 1, backgroundColor: colors.white, borderTopLeftRadius: 5, borderTopRightRadius: 2, borderBottomLeftRadius: 2 }, glyphLeft: { transform: [{ skewY: '-8deg' }] }, glyphRight: { transform: [{ skewY: '8deg' }] },
});
