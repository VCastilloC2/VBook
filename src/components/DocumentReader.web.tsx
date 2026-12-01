import { ScrollView, StyleSheet, Text } from 'react-native';
import { WebView } from 'react-native-webview';

import type { BookRecord } from '@/database/SQLite';
import { colors } from '@/theme/colors';

export default function DocumentReader({ book, uri, text }: { book: BookRecord; uri: string; text: string; onError: (error: string) => void }) {
  if (book.format === 'pdf') {
    return <WebView source={{ uri }} style={styles.webview} originWhitelist={['*']} />;
  }

  return <ScrollView style={styles.textPage} contentContainerStyle={styles.textContent}><Text selectable style={styles.body}>{text || `Este archivo ${book.format.toUpperCase()} no contiene texto que VBook pueda mostrar.`}</Text></ScrollView>;
}

const styles = StyleSheet.create({
  webview: { flex: 1, width: '100%', backgroundColor: colors.paper },
  textPage: { flex: 1, backgroundColor: colors.paper },
  textContent: { paddingHorizontal: 24, paddingVertical: 28 },
  body: { color: colors.navy, fontSize: 18, lineHeight: 30 },
});
