import type { Session } from '@supabase/supabase-js';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';

// Public screens that don't require auth (index is splash screen, which has undefined segment)
const PUBLIC_SCREENS: (string | undefined)[] = [undefined, 'auth'];

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [isReady, setIsReady] = useState(false);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    // Load session — clear stale tokens if refresh fails
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (error) {
        supabase.auth.signOut();
        setSession(null);
      } else {
        setSession(session);
      }
      setIsReady(true);
    });

    // Listen for auth events
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (event === 'SIGNED_OUT') {
        router.replace('/auth' as any);
      }
      if (event === 'SIGNED_IN') router.replace('/dashboard' as any);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!isReady) return;
    const segment = segments[0] as string | undefined;
    const isPublic = PUBLIC_SCREENS.includes(segment);

    // Only guard: if not logged in and trying to hit a protected screen
    if (!session && !isPublic) {
      router.replace('/auth' as any);
    }
  }, [session, isReady, segments]);

  if (!isReady) {
    return (
      <View style={{ flex: 1, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#F97316" size="large" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: 'transparent' },
          animation: 'fade',
        }}
        initialRouteName="index"
      >
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="auth" options={{ animation: 'fade' }} />
        <Stack.Screen name="budget" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="dashboard" options={{ animation: 'fade' }} />
        <Stack.Screen name="cart" options={{ animation: 'fade' }} />
        <Stack.Screen name="history" options={{ animation: 'fade' }} />
        <Stack.Screen name="camera" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="chat" options={{ animation: 'fade' }} />
      </Stack>
    </SafeAreaProvider>
  );
}