import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  Alert,
  Animated, Keyboard, KeyboardAvoidingView, Platform,
  StyleSheet,
  Text, TextInput, TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sessionStore } from '../lib/sessionStore';
import { supabase } from '../lib/supabase';

export default function BudgetScreen() {
  const [budgetInput, setBudgetInput] = useState('');
  const [displayName, setDisplayName] = useState('');
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const router = useRouter();

  useFocusEffect(useCallback(() => {
    // Use cached name first, fallback to Supabase
    const cached = sessionStore.getDisplayName();
    if (cached) {
      setDisplayName(cached);
    } else {
      supabase.auth.getSession().then(({ data: { session } }) => {
        const name =
          session?.user?.user_metadata?.display_name ??
          session?.user?.email?.split('@')[0] ??
          '';
        sessionStore.setDisplayName(name);
        setDisplayName(name);
      });
    }
  }, []));

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const handleSetBudget = () => {
    const val = parseFloat(budgetInput);
    if (!budgetInput || isNaN(val) || val <= 0) {
      shake();
      Alert.alert('Invalid Budget', 'Please enter a valid budget amount.');
      return;
    }
    Keyboard.dismiss();
    // Save to session store — persists across navigation
    sessionStore.setBudget(budgetInput);
    router.replace('/' as any);
  };

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out', style: 'destructive',
        onPress: async () => {
          sessionStore.clearBudget();
          sessionStore.setDisplayName('');
          await supabase.auth.signOut();
          router.replace('/auth' as any);
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        {/* Step indicator */}
        <View style={styles.stepRow}>
          <View style={styles.stepDone}>
            <Ionicons name="checkmark" size={12} color="#0A0F1E" />
          </View>
          <View style={styles.stepLine} />
          <View style={styles.stepActive}>
            <Text style={styles.stepActiveText}>2</Text>
          </View>
          <View style={styles.stepLineInactive} />
          <View style={styles.stepInactive}>
            <Text style={styles.stepInactiveText}>3</Text>
          </View>
        </View>
        <View style={styles.stepLabels}>
          <Text style={styles.stepLabelDone}>Signed In</Text>
          <Text style={styles.stepLabelActive}>Set Budget</Text>
          <Text style={styles.stepLabelInactive}>Shop</Text>
        </View>

        {/* Header */}
        <View style={styles.logoArea}>
          <View style={styles.logoIcon}>
            <Ionicons name="wallet" size={36} color="#10B981" />
          </View>
          <Text style={styles.logoTitle}>
            {displayName ? `Hi, ${displayName}! 👋` : 'Almost ready!'}
          </Text>
          <Text style={styles.logoSub}>
            Set your spending limit before you start shopping.
          </Text>
        </View>

        {/* Budget card */}
        <Animated.View style={[styles.card, { transform: [{ translateX: shakeAnim }] }]}>
          <Text style={styles.cardTitle}>What's your budget today?</Text>
          <Text style={styles.cardSub}>
            CartLens will alert you as you approach your limit.
          </Text>
          <View style={styles.pesoInputWrapper}>
            <Text style={styles.pesoSign}>₱</Text>
            <TextInput
              style={styles.pesoInput}
              value={budgetInput}
              onChangeText={setBudgetInput}
              placeholder="0.00"
              placeholderTextColor="#374151"
              keyboardType="decimal-pad"
              returnKeyType="done"
              onSubmitEditing={handleSetBudget}
              autoFocus
            />
          </View>
          <TouchableOpacity style={styles.primaryBtn} onPress={handleSetBudget} activeOpacity={0.85}>
            <Text style={styles.primaryBtnText}>Start Shopping</Text>
            <Ionicons name="arrow-forward" size={18} color="#0A0F1E" />
          </TouchableOpacity>
        </Animated.View>

        <TouchableOpacity style={styles.logoutLink} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={14} color="#4B5563" />
          <Text style={styles.logoutLinkText}>Not you? Log out</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const C = {
  bg: '#0A0F1E', surface: '#111827', surfaceAlt: '#1A2235',
  border: '#1F2937', borderLight: '#243047',
  accent: '#10B981', accentDim: '#10B98120',
  text: '#F9FAFB', textSub: '#9CA3AF', textMuted: '#4B5563',
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },
  container: { flex: 1, paddingHorizontal: 24, justifyContent: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  stepDone: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  stepActive: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  stepActiveText: { fontSize: 11, fontWeight: '800', color: '#0A0F1E' },
  stepInactive: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  stepInactiveText: { fontSize: 11, fontWeight: '600', color: C.textMuted },
  stepLine: { flex: 1, height: 2, backgroundColor: C.accent, maxWidth: 48 },
  stepLineInactive: { flex: 1, height: 2, backgroundColor: C.border, maxWidth: 48 },
  stepLabels: { flexDirection: 'row', justifyContent: 'center', marginBottom: 36, gap: 32 },
  stepLabelDone: { fontSize: 11, color: C.accent, fontWeight: '600' },
  stepLabelActive: { fontSize: 11, color: C.accent, fontWeight: '700' },
  stepLabelInactive: { fontSize: 11, color: C.textMuted, fontWeight: '600' },
  logoArea: { alignItems: 'center', marginBottom: 32 },
  logoIcon: { width: 80, height: 80, borderRadius: 24, backgroundColor: C.accentDim, borderWidth: 1, borderColor: C.accent + '40', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  logoTitle: { fontSize: 28, fontWeight: '800', color: C.text, letterSpacing: -0.5, textAlign: 'center' },
  logoSub: { fontSize: 14, color: C.textSub, marginTop: 6, textAlign: 'center', lineHeight: 20 },
  card: { backgroundColor: C.surface, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: C.border },
  cardTitle: { fontSize: 18, fontWeight: '700', color: C.text, marginBottom: 6 },
  cardSub: { fontSize: 13, color: C.textSub, marginBottom: 20, lineHeight: 18 },
  pesoInputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surfaceAlt, borderRadius: 14, borderWidth: 1, borderColor: C.borderLight, paddingHorizontal: 16, marginBottom: 16 },
  pesoSign: { fontSize: 22, fontWeight: '700', color: C.accent, marginRight: 8 },
  pesoInput: { flex: 1, fontSize: 28, fontWeight: '600', color: C.text, paddingVertical: 16 },
  primaryBtn: { backgroundColor: C.accent, borderRadius: 14, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: '#0A0F1E' },
  logoutLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 24, padding: 8 },
  logoutLinkText: { fontSize: 13, color: C.textMuted },
});