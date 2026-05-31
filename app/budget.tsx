import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
    Alert, Animated, Keyboard, KeyboardAvoidingView, Platform,
    StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sessionStore } from '../lib/sessionStore';
import { supabase } from '../lib/supabase';
import { getTheme } from '../lib/theme';
import { useThemeStore } from '../lib/themeStore';

export default function BudgetScreen() {
  const { theme } = useThemeStore();
  const C = getTheme(theme === 'dark');

  const [budgetInput, setBudgetInput] = useState('');
  const [displayName, setDisplayName] = useState('');
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const router = useRouter();

  useFocusEffect(useCallback(() => {
    const cached = sessionStore.getDisplayName();
    if (cached) { setDisplayName(cached); return; }
    supabase.auth.getSession().then(({ data: { session } }) => {
      const name = session?.user?.user_metadata?.display_name ?? session?.user?.email?.split('@')[0] ?? '';
      sessionStore.setDisplayName(name);
      setDisplayName(name);
    });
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
    sessionStore.setBudget(budgetInput);
    router.replace('/dashboard' as any);
  };

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: async () => {
        sessionStore.clearBudget(); sessionStore.setDisplayName('');
        await supabase.auth.signOut(); router.replace('/auth' as any);
      }},
    ]);
  };

  return (
    <SafeAreaView style={[s.safeArea, { backgroundColor: C.bg }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.container}>
        {/* Step indicator */}
        <View style={s.stepRow}>
          <View style={[s.stepDone, { backgroundColor: C.accent }]}>
            <Ionicons name="checkmark" size={12} color="#120D07" />
          </View>
          <View style={[s.stepLine, { backgroundColor: C.accent }]} />
          <View style={[s.stepActive, { backgroundColor: C.accent }]}>
            <Text style={s.stepActiveText}>2</Text>
          </View>
          <View style={[s.stepLineInactive, { backgroundColor: C.border }]} />
          <View style={[s.stepInactive, { backgroundColor: C.surfaceAlt, borderColor: C.border }]}>
            <Text style={[s.stepInactiveText, { color: C.textMuted }]}>3</Text>
          </View>
        </View>
        <View style={s.stepLabels}>
          <Text style={[s.stepLabelDone, { color: C.accent }]}>Signed In</Text>
          <Text style={[s.stepLabelActive, { color: C.accent }]}>Set Budget</Text>
          <Text style={[s.stepLabelInactive, { color: C.textMuted }]}>Shop</Text>
        </View>

        {/* Header */}
        <View style={s.logoArea}>
          <View style={[s.logoIcon, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
            <Ionicons name="wallet" size={48} color={C.accent} />
          </View>
          <Text style={[s.logoTitle, { color: C.text }]}>
            {displayName ? `Hi, ${displayName}! 👋` : 'Almost ready!'}
          </Text>
          <Text style={[s.logoSub, { color: C.textSub }]}>
            Set your spending limit before you start shopping.
          </Text>
        </View>

        {/* Budget card */}
        <Animated.View style={[s.card, { backgroundColor: C.surface, borderColor: C.border, transform: [{ translateX: shakeAnim }] }]}>
          <Text style={[s.cardTitle, { color: C.text }]}>What's your budget today?</Text>
          <Text style={[s.cardSub, { color: C.textSub }]}>CartLens will alert you as you approach your limit.</Text>
          <View style={[s.pesoInputWrapper, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight }]}>
            <Text style={[s.pesoSign, { color: C.accent }]}>₱</Text>
            <TextInput
              style={[s.pesoInput, { color: C.text }]}
              value={budgetInput} onChangeText={setBudgetInput}
              placeholder="0.00" placeholderTextColor={C.textMuted}
              keyboardType="decimal-pad" returnKeyType="done"
              onSubmitEditing={handleSetBudget} autoFocus
            />
          </View>
          <TouchableOpacity style={[s.primaryBtn, { backgroundColor: C.accent }]} onPress={handleSetBudget} activeOpacity={0.85}>
            <Text style={s.primaryBtnText}>Start Shopping</Text>
            <Ionicons name="arrow-forward" size={18} color="#120D07" />
          </TouchableOpacity>
        </Animated.View>

        <TouchableOpacity style={s.logoutLink} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={14} color={C.textMuted} />
          <Text style={[s.logoutLinkText, { color: C.textMuted }]}>Not you? Log out</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1, paddingHorizontal: 24, justifyContent: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  stepDone: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepActive: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepActiveText: { fontSize: 13, fontWeight: '800', color: '#120D07' },
  stepInactive: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepInactiveText: { fontSize: 13, fontWeight: '600' },
  stepLine: { flex: 1, height: 2, maxWidth: 56 },
  stepLineInactive: { flex: 1, height: 2, maxWidth: 56 },
  stepLabels: { flexDirection: 'row', justifyContent: 'center', marginBottom: 40, gap: 36 },
  stepLabelDone: { fontSize: 13, fontWeight: '600' },
  stepLabelActive: { fontSize: 13, fontWeight: '700' },
  stepLabelInactive: { fontSize: 13, fontWeight: '600' },
  logoArea: { alignItems: 'center', marginBottom: 36 },
  logoIcon: { width: 100, height: 100, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  logoTitle: { fontSize: 34, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' },
  logoSub: { fontSize: 16, marginTop: 8, textAlign: 'center', lineHeight: 24 },
  card: { borderRadius: 24, padding: 28, borderWidth: 1 },
  cardTitle: { fontSize: 22, fontWeight: '700', marginBottom: 8 },
  cardSub: { fontSize: 15, marginBottom: 24, lineHeight: 22 },
  pesoInputWrapper: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1, paddingHorizontal: 18, marginBottom: 18 },
  pesoSign: { fontSize: 26, fontWeight: '700', marginRight: 10 },
  pesoInput: { flex: 1, fontSize: 36, fontWeight: '600', paddingVertical: 18 },
  primaryBtn: { borderRadius: 16, paddingVertical: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnText: { fontSize: 17, fontWeight: '700', color: '#120D07' },
  logoutLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 28, padding: 10 },
  logoutLinkText: { fontSize: 14 },
});
