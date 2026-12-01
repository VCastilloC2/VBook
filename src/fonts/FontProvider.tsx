import * as Font from 'expo-font';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

const STORAGE_KEY = 'vbook-font-choice-v1';

export const googleFonts = [
  { id: 'roboto', name: 'Roboto', url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/roboto/Roboto%5Bwdth%2Cwght%5D.ttf' },
  { id: 'lora', name: 'Lora', url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/lora/Lora%5Bwght%5D.ttf' },
  { id: 'montserrat', name: 'Montserrat', url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat/Montserrat%5Bwght%5D.ttf' },
  { id: 'merriweather', name: 'Merriweather', url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/merriweather/Merriweather%5Bopsz%2Cwdth%2Cwght%5D.ttf' },
  { id: 'ibm-plex-sans', name: 'IBM Plex Sans', url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexsans/IBMPlexSans%5Bwdth%2Cwght%5D.ttf' },
] as const;

type FontChoice = { family: string; uri?: string };
type FontContextValue = {
  family: string;
  downloadedFamily?: string;
  chooseBundled: (family: 'Fraunces' | 'Tinos') => Promise<void>;
  downloadGoogleFont: (fontId: (typeof googleFonts)[number]['id']) => Promise<void>;
};

const FontContext = createContext<FontContextValue | null>(null);

async function readChoice(): Promise<FontChoice | null> {
  try {
    const stored = Platform.OS === 'web'
      ? globalThis.localStorage?.getItem(STORAGE_KEY)
      : await SecureStore.getItemAsync(STORAGE_KEY);
    return stored ? JSON.parse(stored) as FontChoice : null;
  } catch {
    return null;
  }
}

async function saveChoice(choice: FontChoice): Promise<void> {
  const value = JSON.stringify(choice);
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(STORAGE_KEY, value);
  else await SecureStore.setItemAsync(STORAGE_KEY, value);
}

export function FontProvider({ children }: { children: ReactNode }) {
  const [family, setFamily] = useState('Fraunces');
  const [downloadedFamily, setDownloadedFamily] = useState<string>();

  useEffect(() => {
    let active = true;
    void (async () => {
      const choice = await readChoice();
      if (!choice) return;
      if (choice.uri && Platform.OS !== 'web' && !new File(choice.uri).exists) return;
      try {
        if (choice.uri) await Font.loadAsync(choice.family, choice.uri);
        if (active) {
          setFamily(choice.family);
          if (choice.uri) setDownloadedFamily(choice.family);
        }
      } catch (error) {
        console.warn('No se pudo cargar la fuente guardada.', error);
      }
    })();
    return () => { active = false; };
  }, []);

  const chooseBundled = useCallback(async (nextFamily: 'Fraunces' | 'Tinos') => {
    await saveChoice({ family: nextFamily });
    setFamily(nextFamily);
    setDownloadedFamily(undefined);
  }, []);

  const downloadGoogleFont = useCallback(async (fontId: (typeof googleFonts)[number]['id']) => {
    const font = googleFonts.find((item) => item.id === fontId);
    if (!font) throw new Error('No encontramos esa fuente.');
    const familyName = `Google_${font.id.replace(/[^a-z0-9]/gi, '_')}`;
    let uri: string = font.url;
    if (Platform.OS !== 'web') {
      const fontDirectory = new Directory(Paths.document, 'downloaded-fonts');
      if (!fontDirectory.exists) fontDirectory.create({ intermediates: true, idempotent: true });
      const target = new File(fontDirectory, `${font.id}.ttf`);
      if (target.exists) target.delete();
      const downloaded = await File.downloadFileAsync(font.url, target);
      if (!downloaded.exists || (downloaded.size ?? 0) < 10_000) {
        throw new Error('La descarga de la fuente quedó incompleta. Inténtalo de nuevo.');
      }
      uri = downloaded.uri;
    }
    await Font.loadAsync(familyName, uri);
    await saveChoice({ family: familyName, uri: Platform.OS === 'web' ? undefined : uri });
    setFamily(familyName);
    setDownloadedFamily(familyName);
  }, []);

  const value = useMemo(() => ({ family, downloadedFamily, chooseBundled, downloadGoogleFont }), [family, downloadedFamily, chooseBundled, downloadGoogleFont]);
  return <FontContext.Provider value={value}>{children}</FontContext.Provider>;
}

export function useAppFont(): FontContextValue {
  const value = useContext(FontContext);
  if (!value) throw new Error('useAppFont debe usarse dentro de FontProvider.');
  return value;
}
