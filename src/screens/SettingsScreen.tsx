import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { googleFonts, useAppFont } from '@/fonts/FontProvider';
import { colors } from '@/theme/colors';

export default function SettingsScreen() {
  const { width } = useWindowDimensions();
  const { family, downloadedFamily, chooseBundled, downloadGoogleFont } = useAppFont();
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState('');

  const fetchFont = async (fontId: (typeof googleFonts)[number]['id']) => {
    setDownloading(fontId);
    setError('');
    try {
      await downloadGoogleFont(fontId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo descargar la fuente. Comprueba tu conexión.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={[styles.page, { maxWidth: 720, paddingHorizontal: width < 350 ? 18 : 24 }]}>
        <Text style={styles.eyebrow}>PERSONALIZA TU LECTURA</Text>
        <Text style={styles.title}>Ajustes</Text>
        <Text style={styles.subtitle}>Elige cómo quieres leer. Las fuentes descargadas quedan guardadas para usarlas sin conexión.</Text>

        <Text style={styles.sectionTitle}>Incluidas en VBook</Text>
        <FontOption label="Fraunces" family="Fraunces" selected={family === 'Fraunces'} onPress={() => void chooseBundled('Fraunces')} />
        <FontOption label="Tinos" family="Tinos" selected={family === 'Tinos'} onPress={() => void chooseBundled('Tinos')} />

        <View style={styles.onlineHeading}>
          <View style={styles.onlineDot} />
          <Text style={styles.sectionTitle}>Descargar desde Google Fonts</Text>
        </View>
        <Text style={styles.helper}>Necesitas internet para descargar una fuente. La guardamos en este dispositivo y luego queda disponible sin conexión.</Text>
        {googleFonts.map((font) => {
          const name = `Google_${font.id.replace(/[^a-z0-9]/gi, '_')}`;
          const isSelected = family === name;
          const isDownloading = downloading === font.id;
          return (
            <Pressable key={font.id} onPress={() => void fetchFont(font.id)} disabled={downloading !== null} style={({ pressed }) => [styles.downloadOption, isSelected && styles.selectedOption, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`Descargar fuente ${font.name}`}>
              <View style={styles.optionCopy}>
                <Text style={[styles.fontName, { fontFamily: isSelected ? name : undefined }]}>{font.name}</Text>
                <Text style={styles.optionMeta}>{isSelected && downloadedFamily ? 'Descargada · disponible sin conexión' : 'Descarga gratuita · uso sin conexión'}</Text>
              </View>
              {isDownloading ? <ActivityIndicator color={colors.blue} /> : <Text style={styles.downloadIcon}>{isSelected ? '✓' : '↓'}</Text>}
            </Pressable>
          );
        })}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

        <Pressable onPress={() => void Linking.openURL('https://fonts.google.com/')} style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]} accessibilityRole="link">
          <Text style={styles.linkText}>Explorar Google Fonts ↗</Text>
        </Pressable>
        <Text style={styles.licenseNote}>Las fuentes descargadas se sirven desde el repositorio oficial de Google Fonts. Revisa la licencia de cada familia antes de redistribuirla.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function FontOption({ label, family, selected, onPress }: { label: string; family: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.downloadOption, selected && styles.selectedOption, pressed && styles.pressed]} accessibilityRole="button" accessibilityState={{ selected }}>
      <View style={styles.optionCopy}><Text style={[styles.fontName, { fontFamily: family }]}>{label}</Text><Text style={styles.optionMeta}>Incluida · disponible sin conexión</Text></View>
      <Text style={styles.downloadIcon}>{selected ? '✓' : '○'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  page: { width: '100%', alignSelf: 'center', paddingTop: 28, paddingBottom: 64 },
  eyebrow: { color: colors.venice, fontSize: 12, letterSpacing: 1.6, fontWeight: '700' },
  title: { color: colors.navy, fontFamily: 'Fraunces', fontSize: 36, marginTop: 8 },
  subtitle: { color: colors.textSecondary, fontSize: 15, lineHeight: 23, marginTop: 8, marginBottom: 30 },
  sectionTitle: { color: colors.navy, fontSize: 18, fontWeight: '700', marginBottom: 10 },
  onlineHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 30 },
  onlineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#50A676' },
  helper: { color: colors.textSecondary, fontSize: 13, lineHeight: 20, marginBottom: 10 },
  downloadOption: { minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingHorizontal: 16, paddingVertical: 12, marginTop: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  selectedOption: { borderColor: colors.blue, backgroundColor: '#F1F6FF' },
  optionCopy: { flex: 1 }, fontName: { color: colors.navy, fontSize: 17 }, optionMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  downloadIcon: { color: colors.blue, fontSize: 22, fontWeight: '700', minWidth: 28, textAlign: 'center' },
  linkButton: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: 6, marginTop: 18 },
  linkText: { color: colors.blue, fontSize: 15, fontWeight: '700' },
  licenseNote: { color: colors.textSecondary, fontSize: 11, lineHeight: 17, marginTop: 4 },
  error: { color: '#A33B31', fontSize: 13, marginTop: 12 },
  pressed: { opacity: 0.74 },
});
