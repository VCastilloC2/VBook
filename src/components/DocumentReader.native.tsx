import Pdf from 'react-native-pdf';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { BookRecord } from '@/database/SQLite';
import { colors } from '@/theme/colors';

export default function DocumentReader({ book, uri, text, onOpenWithDevice, onError }: {
  book: BookRecord;
  uri: string;
  text: string;
  onOpenWithDevice: () => void;
  onError: (error: string) => void;
}) {
  if (book.format === 'pdf') {
    return <Pdf source={{ uri }} style={styles.pdf} enablePaging={false} fitPolicy={0} onError={(error) => onError(error.message || 'No se pudo interpretar el archivo PDF. Comprueba que el documento esté completo.')} />;
  }

  if (book.format === 'txt') {
    return <ScrollView style={styles.textPage} contentContainerStyle={styles.textContent}><Text selectable style={styles.body}>{text || 'Este archivo de texto está vacío.'}</Text></ScrollView>;
  }

  return (
    <View style={styles.notice}>
      <Text style={styles.noticeTitle}>{book.format.toUpperCase()} guardado para leer sin conexión</Text>
      <Text style={styles.noticeBody}>Se abrirá con una app compatible del dispositivo. El archivo permanecerá guardado en VBook.</Text>
      <Pressable onPress={onOpenWithDevice} accessibilityRole="button" style={styles.noticeAction}><Text style={styles.noticeActionText}>Abrir documento</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pdf: { flex: 1, width: '100%', backgroundColor: '#E9EDF1' },
  textPage: { flex: 1, backgroundColor: colors.paper },
  textContent: { paddingHorizontal: 24, paddingVertical: 28 },
  body: { color: colors.navy, fontSize: 18, lineHeight: 30 },
  notice: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, backgroundColor: colors.paper },
  noticeTitle: { color: colors.navy, fontFamily: 'Fraunces', textAlign: 'center', fontSize: 25 },
  noticeBody: { color: colors.textSecondary, textAlign: 'center', fontSize: 15, lineHeight: 23, marginTop: 12 },
  noticeAction: { overflow: 'hidden', backgroundColor: colors.blue, borderRadius: 15, paddingHorizontal: 22, paddingVertical: 15, marginTop: 22, minHeight: 48, justifyContent: 'center' },
  noticeActionText: { color: colors.white, fontWeight: '700' },
});
