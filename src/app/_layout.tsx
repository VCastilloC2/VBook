import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplashAnimation } from '@/animations/SplashAnimation';
import { colors } from '@/theme/colors';
import { FontProvider } from '@/fonts/FontProvider';

if (Platform.OS !== 'web') void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces: require('../../assets/fonts/Fraunces.ttf'),
    Tinos: require('../../assets/fonts/Tinos-Regular.ttf'),
  });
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
          // The screens show storage errors with a retry action.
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
        <FontProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="reader/[id]" options={{ presentation: 'card' }} />
          </Stack>
          {splashVisible && <SplashAnimation ready={dataReady} onNativeSplashReady={hideNativeSplash} onFinish={finishSplash} />}
        </FontProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
