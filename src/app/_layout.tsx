import { DefaultTheme, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplashAnimation } from '@/animations/SplashAnimation';
import AppTabs from '@/components/app-tabs';
import { colors } from '@/theme/colors';

if (Platform.OS !== 'web') void SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const [fontsLoaded, fontError] = useFonts({ Fraunces: require('../../assets/fonts/Fraunces.ttf') });
  const [dataReady, setDataReady] = useState(Platform.OS === 'web');
  const [splashVisible, setSplashVisible] = useState(true);

  useEffect(() => {
    if (!fontsLoaded && !fontError) return;
    let mounted = true;
    void (async () => {
      if (Platform.OS !== 'web') {
        try {
          const database = await import('@/database/SQLite');
          await database.getDatabase();
        } catch {
          // Show the library screen even if local storage needs attention; it has its own error state.
        }
      }
      if (mounted) setDataReady(true);
    })();
    return () => { mounted = false; };
  }, [fontsLoaded, fontError]);

  const hideNativeSplash = useCallback(() => {
    if (Platform.OS !== 'web') void SplashScreen.hideAsync();
  }, []);
  const finishSplash = useCallback(() => setSplashVisible(false), []);

  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: colors.paper }} />;

  return (
    <SafeAreaProvider>
      <ThemeProvider value={DefaultTheme}>
        <AppTabs />
        {splashVisible && <SplashAnimation ready={dataReady} onNativeSplashReady={hideNativeSplash} onFinish={finishSplash} />}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
