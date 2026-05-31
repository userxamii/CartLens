import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import {
    Animated,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { getTheme } from '../lib/theme';
import { useThemeStore } from '../lib/themeStore';

export default function SplashScreen() {
  const router = useRouter();
  const { theme } = useThemeStore();
  const C = getTheme(theme === 'dark');

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    // Animate splash logo in
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, friction: 6, useNativeDriver: true }),
    ]).start();

    const timer = setTimeout(() => {
      // Always go to auth after splash, let auth screen handle session logic
      Animated.timing(fadeAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => {
        router.replace('/auth' as any);
      });
    }, 2200);

    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: C.bg }]}>
      <Animated.View style={[styles.content, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
        <View style={[styles.iconWrap, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
          <Ionicons name="cart" size={52} color={C.accent} />
        </View>
        <Text style={[styles.title, { color: C.text }]}>CartLens</Text>
        <Text style={[styles.tagline, { color: C.textSub }]}>Smart shopping, simplified</Text>
      </Animated.View>

      <Animated.Text style={[styles.version, { opacity: fadeAnim, color: C.textMuted }]}>
        Offline-first · Budget-aware · OCR-powered
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24, justifyContent: 'center' },
  content: { alignItems: 'center' },
  iconWrap: {
    width: 100,
    height: 100,
    borderRadius: 30,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: { fontSize: 40, fontWeight: '800', letterSpacing: -1 },
  tagline: { fontSize: 15, marginTop: 8 },
  version: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    fontSize: 11,
    letterSpacing: 0.3,
  },
});
