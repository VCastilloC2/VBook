import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { File } from 'expo-file-system';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';

import DocumentReader from '../../components/DocumentReader';
import { downloadFromTigris } from '@/cloud/tigrisStorage';
import { requireCloudSession } from '@/cloud/supabase';
import type { BookRecord } from '@/database/SQLite';
import { colors } from '@/theme/colors';

const mimeTypes = {
  pdf: 'application/pdf', txt: 'text/plain', epub: 'application/epub+zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
} as const;

export default function ReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [book, setBook] = useState<BookRecord | null>(null);
  const [uri, setUri] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openingExternal, setOpeningExternal] = useState(false);
  const [readerKey, setReaderKey] = useState(0);

  const loadBook = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (Platform.OS === 'web') {
        const library = await import('@/database/browserLibrary');
        const localBook = (await library.getBrowserBooks()).find((item) => item.id === id);
        if (!localBook) throw new Error('Este libro no está guardado en la biblioteca de este navegador.');
        const file = await library.getBrowserBookFile(id);
        if (!file) throw new Error('No encontramos el archivo local. Vuelve a importarlo para leerlo sin conexión.');
        const objectUrl = URL.createObjectURL(file);
        setBook(localBook);
        setUri(objectUrl);
        if (localBook.format === 'txt') setText(await file.text());
      } else {
        const library = await import('@/database/SQLite');
        let localBook = await library.getBookById(id);
        if (!localBook) throw new Error('Este libro ya no aparece en tu biblioteca.');
        let localUri = localBook.local_uri ?? '';
        if (!localUri || !new File(localUri).exists) {
          if (!localBook.tigris_key) throw new Error('El archivo local no está disponible y no existe una copia en Tigris.');
          await requireCloudSession();
          const restored = await downloadFromTigris(localBook.tigris_key, `${localBook.id}.${localBook.format}`);
          localBook = await library.saveRestoredBookFile(localBook.id, restored.uri, restored.size);
          localUri = restored.uri;
        }
        setBook(localBook);
        setUri(localUri);
        if (localBook.format === 'txt') setText(await new File(localUri).text());
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo abrir este documento.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  // Load the selected local document when the reader route is opened.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadBook(); }, [loadBook]);

  useEffect(() => () => {
    if (Platform.OS === 'web' && uri.startsWith('blob:')) URL.revokeObjectURL(uri);
  }, [uri]);

  const openWithDevice = async () => {
    if (!book || !uri) return;
    setOpeningExternal(true);
    setError('');
    try {
      const file = new File(uri);
      const mimeType = mimeTypes[book.format];
      if (!(await File.canPreview(file, { mimeType }))) {
        throw new Error(`No hay un visor instalado que pueda abrir archivos ${book.format.toUpperCase()}. Instala uno compatible e inténtalo otra vez.`);
      }
      await File.preview(file, { title: book.title, mimeType });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo abrir el documento con otra app.');
    } finally {
      setOpeningExternal(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen options={{ title: book?.title ?? 'Lector', headerShown: false }} />
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Volver a la biblioteca"><Text style={styles.backText}>‹</Text></Pressable>
        <View style={styles.headerCopy}><Text style={styles.title} numberOfLines={1}>{book?.title ?? 'Abriendo documento'}</Text><Text style={styles.subtitle}>{book ? `${book.format.toUpperCase()} · Disponible sin conexión` : 'LECTOR VBOOK'}</Text></View>
      </View>
      {loading ? <View style={styles.center}><ActivityIndicator color={colors.blue} size="large" /><Text style={styles.loadingText}>Preparando tu lectura…</Text></View>
        : error && !uri ? <View style={styles.center}><Text style={styles.errorTitle}>No se pudo abrir el documento</Text><Text style={styles.error}>{error}</Text><Pressable onPress={() => void loadBook()} style={styles.action}><Text style={styles.actionText}>Reintentar</Text></Pressable></View>
          : book && uri ? <DocumentReader key={`${book.id}:${readerKey}`} book={book} uri={uri} text={text} onOpenWithDevice={() => void openWithDevice()} onError={setError} /> : null}
      {!!error && uri && <Text accessibilityRole="alert" style={styles.inlineError}>{error}</Text>}
      {openingExternal && <View style={styles.overlay}><ActivityIndicator color={colors.white} /><Text style={styles.overlayText}>Abriendo documento…</Text></View>}
      {!!book && book.format === 'pdf' && <Pressable onPress={() => setReaderKey((value) => value + 1)} style={styles.reload} accessibilityRole="button"><Text style={styles.reloadText}>↻</Text></Pressable>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: { minHeight: 72, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.paper, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  backButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: '#E8F0F3' },
  backText: { color: colors.navy, fontSize: 36, lineHeight: 42, marginTop: -4 },
  headerCopy: { flex: 1 }, title: { color: colors.navy, fontSize: 16, fontWeight: '700' }, subtitle: { color: colors.venice, fontSize: 10, fontWeight: '700', letterSpacing: 1, marginTop: 3 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28 }, loadingText: { color: colors.textSecondary, marginTop: 14 },
  errorTitle: { color: colors.navy, fontFamily: 'Fraunces', fontSize: 24, textAlign: 'center' }, error: { color: '#A33B31', fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 10 },
  action: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 15, backgroundColor: colors.blue, marginTop: 20 }, actionText: { color: colors.white, fontWeight: '700' },
  inlineError: { paddingHorizontal: 16, paddingVertical: 10, color: '#A33B31', backgroundColor: '#FBEFED' },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#0B1F3ACC' }, overlayText: { color: colors.white, fontWeight: '600' },
  reload: { position: 'absolute', right: 18, bottom: 20, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, elevation: 3 }, reloadText: { color: colors.navy, fontSize: 25 },
});
