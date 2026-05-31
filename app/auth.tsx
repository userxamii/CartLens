import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert,
  KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sessionStore } from '../lib/sessionStore';
import { supabase } from '../lib/supabase';
import { getTheme } from '../lib/theme';
import { useThemeStore } from '../lib/themeStore';

type Mode = 'choose' | 'login' | 'signup';

export default function AuthScreen() {
  const router = useRouter();
  const { theme } = useThemeStore();
  const C = getTheme(theme === 'dark');

  const [mode, setMode] = useState<Mode>('choose');
  const [existingUser, setExistingUser] = useState<{ email: string; name: string } | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        const name = session.user.user_metadata?.display_name ?? session.user.email?.split('@')[0] ?? 'User';
        setExistingUser({ email: session.user.email ?? '', name });
      }
    });
  }, []);

  const goToBudget = () => router.replace('/budget' as any);

  const handleContinueAs = () => {
    if (existingUser) { sessionStore.setDisplayName(existingUser.name); goToBudget(); }
  };

  const handleLogin = async () => {
    if (!email.trim() || !email.includes('@')) { Alert.alert('Invalid Email', 'Please enter a valid email.'); return; }
    if (password.length < 6) { Alert.alert('Weak Password', 'Password must be at least 6 characters.'); return; }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) { Alert.alert('Login Failed', error.message); return; }
      const name = data.user.user_metadata?.display_name ?? data.user.email?.split('@')[0] ?? 'User';
      sessionStore.setDisplayName(name);
      goToBudget();
    } catch { Alert.alert('Error', 'Something went wrong.'); }
    finally { setLoading(false); }
  };

  const handleSignUp = async () => {
    if (!displayName.trim()) { Alert.alert('Missing Name', 'Please enter what you want to be called.'); return; }
    if (!email.trim() || !email.includes('@')) { Alert.alert('Invalid Email', 'Please enter a valid email.'); return; }
    if (password.length < 6) { Alert.alert('Weak Password', 'Password must be at least 6 characters.'); return; }
    if (password !== confirmPassword) { Alert.alert('Password Mismatch', 'Passwords do not match.'); return; }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(), password,
        options: { data: { display_name: displayName.trim() } },
      });
      if (error) { Alert.alert('Sign Up Failed', error.message); }
      else {
        Alert.alert('Welcome to CartLens! 🎉', 'Your account is ready. Log in to start shopping.',
          [{ text: 'Log In', onPress: () => { setMode('login'); setPassword(''); setConfirmPassword(''); } }]
        );
      }
    } catch { Alert.alert('Error', 'Something went wrong.'); }
    finally { setLoading(false); }
  };

  // ── Choose screen ────────────────────────────────────────────────────────────
  if (mode === 'choose') {
    return (
      <SafeAreaView style={[s.safeArea, { backgroundColor: C.bg }]}>
        <View style={s.chooseContainer}>

          {/* Logo */}
          <View style={s.logoArea}>
            <View style={[s.logoIcon, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
              <Ionicons name="cart" size={52} color={C.accent} />
            </View>
            <Text style={[s.logoTitle, { color: C.text }]}>CartLens</Text>
            <Text style={[s.logoSub, { color: C.textSub }]}>Smart shopping, simplified</Text>
            {/* Feature pills */}
            <View style={s.pillRow}>
              {['OCR Scanning', 'Budget Alerts', 'Trip History'].map(f => (
                <View key={f} style={[s.pill, { backgroundColor: C.accentDim, borderColor: C.accent + '30' }]}>
                  <Text style={[s.pillText, { color: C.accent }]}>{f}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Auth options */}
          <View style={s.actionsArea}>
            {existingUser && (
              <View style={{ marginBottom: 20 }}>
                <Text style={[s.sectionTitle, { color: C.textMuted }]}>Welcome back</Text>
                <TouchableOpacity style={[s.continueCard, { backgroundColor: C.surface, borderColor: C.accent + '40' }]} onPress={handleContinueAs} activeOpacity={0.85}>
                  <View style={[s.continueAvatar, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
                    <Text style={[s.continueAvatarText, { color: C.accent }]}>{existingUser.name.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={s.continueInfo}>
                    <Text style={[s.continueName, { color: C.text }]}>{existingUser.name}</Text>
                    <Text style={[s.continueEmail, { color: C.textSub }]}>{existingUser.email}</Text>
                  </View>
                  <Ionicons name="arrow-forward-circle" size={28} color={C.accent} />
                </TouchableOpacity>
              </View>
            )}

            {existingUser && <Text style={[s.sectionTitle, { color: C.textMuted, marginBottom: 12 }]}>Or use a different account</Text>}

            <TouchableOpacity style={[s.optionBtn, { backgroundColor: C.surface, borderColor: C.border }]} onPress={() => setMode('login')} activeOpacity={0.85}>
              <View style={[s.optionIcon, { backgroundColor: C.accentDim }]}>
                <Ionicons name="log-in-outline" size={24} color={C.accent} />
              </View>
              <View style={s.optionInfo}>
                <Text style={[s.optionTitle, { color: C.text }]}>Log In</Text>
                <Text style={[s.optionSub, { color: C.textSub }]}>Sign in with your existing account</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity style={[s.optionBtn, { backgroundColor: C.accent, borderColor: C.accent, marginTop: 12 }]} onPress={() => setMode('signup')} activeOpacity={0.85}>
              <View style={[s.optionIcon, { backgroundColor: 'rgba(0,0,0,0.12)', borderColor: 'transparent' }]}>
                <Ionicons name="person-add-outline" size={24} color="#120D07" />
              </View>
              <View style={s.optionInfo}>
                <Text style={[s.optionTitle, { color: '#120D07' }]}>Create Account</Text>
                <Text style={[s.optionSub, { color: '#120D07AA' }]}>New to CartLens? Sign up here</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#120D07AA" />
            </TouchableOpacity>
          </View>

          <Text style={[s.footnote, { color: C.textMuted }]}>🔒 Powered by Supabase. Your data is secure.</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ── Login / Signup form ──────────────────────────────────────────────────────
  const isSignup = mode === 'signup';
  return (
    <SafeAreaView style={[s.safeArea, { backgroundColor: C.bg }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.formContainer} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

          <TouchableOpacity style={s.backBtn} onPress={() => setMode('choose')}>
            <Ionicons name="arrow-back" size={20} color={C.textSub} />
            <Text style={[s.backBtnText, { color: C.textSub }]}>Back</Text>
          </TouchableOpacity>

          <Text style={[s.formTitle, { color: C.text }]}>{isSignup ? 'Create Account' : 'Welcome Back'}</Text>
          <Text style={[s.formSub, { color: C.textSub }]}>
            {isSignup ? 'Tell us a bit about yourself to get started.' : 'Log in to access your cart and history.'}
          </Text>

          <View style={[s.card, { backgroundColor: C.surface, borderColor: C.border }]}>
            {isSignup && (
              <View style={s.fieldGroup}>
                <Text style={[s.fieldLabel, { color: C.textSub }]}>What should we call you?</Text>
                <View style={[s.inputWrapper, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight }]}>
                  <Ionicons name="happy-outline" size={18} color={C.textMuted} style={s.inputIcon} />
                  <TextInput style={[s.input, { color: C.text }]} value={displayName} onChangeText={setDisplayName}
                    placeholder="e.g. Juan, Ana, Kuya Ben…" placeholderTextColor={C.textMuted}
                    autoCapitalize="words" returnKeyType="next" />
                </View>
                <Text style={[s.fieldHint, { color: C.textMuted }]}>This is how CartLens will greet you</Text>
              </View>
            )}

            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: C.textSub }]}>Email</Text>
              <View style={[s.inputWrapper, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight }]}>
                <Ionicons name="mail-outline" size={18} color={C.textMuted} style={s.inputIcon} />
                <TextInput style={[s.input, { color: C.text }]} value={email} onChangeText={setEmail}
                  placeholder="you@email.com" placeholderTextColor={C.textMuted}
                  keyboardType="email-address" autoCapitalize="none" returnKeyType="next" />
              </View>
            </View>

            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: C.textSub }]}>Password</Text>
              <View style={[s.inputWrapper, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight }]}>
                <Ionicons name="lock-closed-outline" size={18} color={C.textMuted} style={s.inputIcon} />
                <TextInput style={[s.input, { flex: 1, color: C.text }]} value={password} onChangeText={setPassword}
                  placeholder="Min. 6 characters" placeholderTextColor={C.textMuted}
                  secureTextEntry={!showPassword} returnKeyType={isSignup ? 'next' : 'done'}
                  onSubmitEditing={!isSignup ? handleLogin : undefined} />
                <TouchableOpacity onPress={() => setShowPassword(v => !v)} style={s.eyeBtn}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={C.textMuted} />
                </TouchableOpacity>
              </View>
            </View>

            {isSignup && (
              <View style={s.fieldGroup}>
                <Text style={[s.fieldLabel, { color: C.textSub }]}>Confirm Password</Text>
                <View style={[s.inputWrapper, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight }]}>
                  <Ionicons name="lock-closed-outline" size={18} color={C.textMuted} style={s.inputIcon} />
                  <TextInput style={[s.input, { flex: 1, color: C.text }]} value={confirmPassword} onChangeText={setConfirmPassword}
                    placeholder="Re-enter password" placeholderTextColor={C.textMuted}
                    secureTextEntry={!showPassword} returnKeyType="done" onSubmitEditing={handleSignUp} />
                </View>
              </View>
            )}

            <TouchableOpacity style={[s.submitBtn, { backgroundColor: C.accent }, loading && { opacity: 0.7 }]}
              onPress={isSignup ? handleSignUp : handleLogin} activeOpacity={0.85} disabled={loading}>
              {loading
                ? <ActivityIndicator color="#120D07" />
                : <><Text style={s.submitBtnText}>{isSignup ? 'Create Account' : 'Log In'}</Text>
                    <Ionicons name="arrow-forward" size={18} color="#120D07" /></>}
            </TouchableOpacity>

            <View style={s.switchRow}>
              <Text style={[s.switchText, { color: C.textSub }]}>
                {isSignup ? 'Already have an account? ' : "Don't have an account? "}
              </Text>
              <TouchableOpacity onPress={() => setMode(isSignup ? 'login' : 'signup')}>
                <Text style={[s.switchLink, { color: C.accent }]}>{isSignup ? 'Log In' : 'Sign Up'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safeArea: { flex: 1 },

  // ── Choose screen ──
  chooseContainer: { flex: 1, paddingHorizontal: 24, paddingTop: 48, paddingBottom: 32, justifyContent: 'space-between' },
  logoArea: { alignItems: 'center' },
  logoIcon: { width: 110, height: 110, borderRadius: 32, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  logoTitle: { fontSize: 42, fontWeight: '800', letterSpacing: -1 },
  logoSub: { fontSize: 16, marginTop: 6, marginBottom: 20 },
  pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  pill: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 1 },
  pillText: { fontSize: 12, fontWeight: '600' },

  actionsArea: { width: '100%' },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 },
  continueCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, padding: 18, borderWidth: 1, gap: 14 },
  continueAvatar: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  continueAvatarText: { fontSize: 22, fontWeight: '800' },
  continueInfo: { flex: 1 },
  continueName: { fontSize: 17, fontWeight: '700' },
  continueEmail: { fontSize: 13, marginTop: 2 },
  optionBtn: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, padding: 20, borderWidth: 1, gap: 16 },
  optionIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  optionInfo: { flex: 1 },
  optionTitle: { fontSize: 17, fontWeight: '700' },
  optionSub: { fontSize: 13, marginTop: 3 },
  footnote: { textAlign: 'center', fontSize: 12 },

  // ── Form screen ──
  formContainer: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 28 },
  backBtnText: { fontSize: 15 },
  formTitle: { fontSize: 32, fontWeight: '800', marginBottom: 8, letterSpacing: -0.5 },
  formSub: { fontSize: 15, marginBottom: 28, lineHeight: 22 },
  card: { borderRadius: 20, padding: 24, borderWidth: 1 },
  fieldGroup: { marginBottom: 20 },
  fieldLabel: { fontSize: 13, fontWeight: '700', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  fieldHint: { fontSize: 12, marginTop: 6 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, paddingHorizontal: 14 },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 16, paddingVertical: 16 },
  eyeBtn: { padding: 8 },
  submitBtn: { borderRadius: 16, paddingVertical: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10, marginBottom: 20 },
  submitBtnText: { fontSize: 17, fontWeight: '700', color: '#120D07' },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  switchText: { fontSize: 14 },
  switchLink: { fontSize: 14, fontWeight: '700' },
});
