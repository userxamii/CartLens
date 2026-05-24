import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { sessionStore } from '../lib/sessionStore';
import { supabase } from '../lib/supabase';

export default function SplashScreen() {
  const router = useRouter();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, friction: 6, useNativeDriver: true }),
    ]).start();

    const timer = setTimeout(async () => {
      Animated.timing(fadeAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start(async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          const name =
            session.user.user_metadata?.display_name ??
            session.user.email?.split('@')[0] ?? '';
          sessionStore.setDisplayName(name);
          router.replace('/dashboard' as any);
        } else {
          router.replace('/auth' as any);
        }
      });
    }, 2200);

    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.content, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
        <View style={styles.iconWrap}>
          <Ionicons name="cart" size={52} color="#10B981" />
        </View>
        <Text style={styles.title}>CartLens</Text>
        <Text style={styles.tagline}>Smart shopping, simplified</Text>
      </Animated.View>

      <Animated.Text style={[styles.version, { opacity: fadeAnim }]}>
        Offline-first · Budget-aware · OCR-powered
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0F1E', alignItems: 'center', justifyContent: 'center' },
  content: { alignItems: 'center' },
  iconWrap: {
    width: 100, height: 100, borderRadius: 30,
    backgroundColor: '#10B98118', borderWidth: 1.5, borderColor: '#10B98140',
    alignItems: 'center', justifyContent: 'center', marginBottom: 24,
  },
  title: { fontSize: 40, fontWeight: '800', color: '#F9FAFB', letterSpacing: -1 },
  tagline: { fontSize: 15, color: '#9CA3AF', marginTop: 8 },
  version: {
    position: 'absolute', bottom: 40,
    fontSize: 11, color: '#374151', letterSpacing: 0.3,
  },
});