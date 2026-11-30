import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  interpolate,
  withDelay,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors } from '@/theme/colors';

interface SplashAnimationProps {
  ready: boolean;
  onNativeSplashReady: () => void;
  onFinish: () => void;
}

const MINIMUM_SPLASH_MS = 1050;

export function SplashAnimation({ ready, onNativeSplashReady, onFinish }: SplashAnimationProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = height < 620;
  const [visible, setVisible] = useState(true);
  const startedAt = useRef(0);
  const splashHidden = useRef(false);
  const pulse = useSharedValue(0);
  const rotation = useSharedValue(0);
  const progress = useSharedValue(-42);

  useEffect(() => {
    startedAt.current = Date.now();
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 850, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 850, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
    rotation.value = withRepeat(withTiming(1, { duration: 7200, easing: Easing.linear }), -1, false);
    progress.value = withRepeat(withTiming(96, { duration: 1250, easing: Easing.inOut(Easing.quad) }), -1, false);
  }, [pulse, progress, rotation]);

  useEffect(() => {
    if (!ready) return;
    const remaining = Math.max(0, MINIMUM_SPLASH_MS - (Date.now() - startedAt.current));
    const timeout = setTimeout(() => setVisible(false), remaining);
    return () => clearTimeout(timeout);
  }, [ready]);

  const haloStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.11, 0.22]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.9, 1.08]) }],
  }));
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.97, 1.025]) }],
  }));
  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value * 360}deg` }],
  }));
  const progressStyle = useAnimatedStyle(() => ({ transform: [{ translateX: progress.value }] }));

  if (!visible) return null;

  return (
    <Animated.View
      entering={FadeIn.duration(320)}
      exiting={FadeOut.duration(360).withCallback((finished) => {
        'worklet';
        if (finished) scheduleOnRN(onFinish);
      })}
      onLayout={() => {
        if (!splashHidden.current) {
          splashHidden.current = true;
          onNativeSplashReady();
        }
      }}
      style={[styles.screen, {
        paddingTop: Math.max(insets.top + (compact ? 16 : 22), compact ? 56 : 86),
        paddingBottom: Math.max(insets.bottom + 18, compact ? 26 : 32),
        paddingHorizontal: width < 360 ? 20 : 28,
      }]}
      accessibilityViewIsModal
      accessibilityLabel="VBook se está preparando">
      <View style={styles.topAccent} />
      <View style={styles.center}>
        <View style={[styles.logoStage, compact && styles.logoStageCompact]}>
          <Animated.View style={[styles.halo, compact && styles.haloCompact, haloStyle]} />
          <Animated.View style={[styles.orbit, compact && styles.orbitCompact, orbitStyle]}>
            <View style={styles.orbitDot} />
          </Animated.View>
          <Animated.View entering={FadeIn.duration(650)} style={[styles.logoFrame, compact && styles.logoFrameCompact, logoStyle]}>
            <Image source={require('@/assets/images/VBook.png')} style={styles.logo} contentFit="contain" />
          </Animated.View>
        </View>
        <Animated.Text entering={FadeIn.delay(100).duration(500)} style={styles.wordmark}>VBook</Animated.Text>
        <Text style={styles.tagline}>Tu mundo, entre páginas.</Text>
      </View>

      <View style={styles.loadingArea}>
        <View style={styles.loadingTrack}><Animated.View style={[styles.loadingBar, progressStyle]} /></View>
        <View style={styles.loadingLabelRow}>
          <Text style={styles.loadingLabel}>Preparando tu biblioteca</Text>
          <LoadingDots />
        </View>
        <Text style={styles.offlineNote}>Tus libros estarán contigo, también sin conexión.</Text>
      </View>
    </Animated.View>
  );
}

function LoadingDots() {
  return (
    <View style={styles.dots} accessibilityElementsHidden>
      {[0, 160, 320].map((delay) => <LoadingDot key={delay} delay={delay} />)}
    </View>
  );
}

function LoadingDot({ delay }: { delay: number }) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withDelay(delay, withRepeat(
      withSequence(
        withTiming(1, { duration: 340, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 340, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    ));
  }, [delay, pulse]);
  const dotStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.35, 1]),
    transform: [{ translateY: interpolate(pulse.value, [0, 1], [0, -3]) }],
  }));
  return <Animated.View style={[styles.dot, dotStyle]} />;
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill, zIndex: 10000, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 28, paddingTop: 100, paddingBottom: 48, overflow: 'hidden' },
  topAccent: { position: 'absolute', top: 0, left: 0, right: 0, height: 5, backgroundColor: colors.venice },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: -18 },
  logoStage: { width: 192, height: 192, alignItems: 'center', justifyContent: 'center' },
  logoStageCompact: { width: 160, height: 160 },
  halo: { position: 'absolute', width: 172, height: 172, borderRadius: 86, backgroundColor: colors.rock },
  haloCompact: { width: 142, height: 142, borderRadius: 71 },
  orbit: { position: 'absolute', width: 190, height: 190, borderRadius: 95, borderWidth: 1, borderColor: '#84B3CE70', alignItems: 'flex-start', justifyContent: 'center' },
  orbitCompact: { width: 158, height: 158, borderRadius: 79 },
  orbitDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.blue, marginLeft: -4 },
  logoFrame: { width: 116, height: 116, borderRadius: 30, backgroundColor: colors.white, shadowColor: colors.navy, shadowOpacity: 0.14, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 8, overflow: 'hidden' },
  logoFrameCompact: { width: 96, height: 96, borderRadius: 25 },
  logo: { width: '100%', height: '100%' },
  wordmark: { color: colors.navy, fontSize: 30, fontWeight: '700', letterSpacing: -0.8, marginTop: 21 },
  tagline: { color: colors.textSecondary, fontFamily: 'Fraunces', fontSize: 16, marginTop: 7 },
  loadingArea: { width: '100%', maxWidth: 340, alignItems: 'center' },
  loadingTrack: { width: 96, height: 3, overflow: 'hidden', backgroundColor: '#CBD5E1', borderRadius: 3 },
  loadingBar: { width: 38, height: 3, borderRadius: 3, backgroundColor: colors.blue },
  loadingLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 16 },
  loadingLabel: { color: colors.navy, fontSize: 12, fontWeight: '600' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.venice },
  offlineNote: { color: colors.textSecondary, fontSize: 10, marginTop: 9, textAlign: 'center' },
});
