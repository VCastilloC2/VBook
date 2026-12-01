import Pdf from 'react-native-pdf';
import { ScrollView, StyleSheet, Text } from 'react-native';

import type { BookRecord } from '@/database/SQLite';
import { colors } from '@/theme/colors';

export default function DocumentReader({ book, uri, text, onError }: {
  book: BookRecord;
  uri: string;
  text: string;
  onError: (error: string) => void;
}) {
  if (book.format === 'pdf') {
    return <Pdf source={{ uri }} style={styles.pdf} enablePaging={false} fitPolicy={0} onError={(error) => onError(error.message || 'No se pudo interpretar el archivo PDF. Comprueba que el documento esté completo.')} />;
  }

  return <ScrollView style={styles.textPage} contentContainerStyle={styles.textContent}><Text selectable style={styles.body}>{text || `Este archivo ${book.format.toUpperCase()} no contiene texto que VBook pueda mostrar.`}</Text></ScrollView>;
}

const styles = StyleSheet.create({
  pdf: { flex: 1, width: '100%', backgroundColor: '#E9EDF1' },
  textPage: { flex: 1, backgroundColor: colors.paper },
  textContent: { paddingHorizontal: 24, paddingVertical: 28 },
  body: { color: colors.navy, fontSize: 18, lineHeight: 30 },
});
