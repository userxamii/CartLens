import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet,
  Text, TextInput, TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sessionStore } from '../lib/sessionStore';
import { supabase } from '../lib/supabase';

type Mode = 'choose' | 'login' | 'signup';

export default function AuthScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('choose');
  const [existingUser, setExistingUser] = useState<{ email: string; name: string } | null>(null);

  // Fields
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Check if there's an existing session to show "continue as" option
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        const name = session.user.user_metadata?.display_name ?? session.user.email?.split('@')[0] ?? 'User';
        const email = session.user.email ?? '';
        setExistingUser({ email, name });
      }
    });
  }, []);

  const goToBudget = () => router.replace('/budget' as any);

  // ── Continue as existing user ──
  const handleContinueAs = () => {
    if (existingUser) {
      sessionStore.setDisplayName(existingUser.name);
      goToBudget();
    }
  };

  // ── Login ──
  const handleLogin = async () => {
    if (!email.trim() || !email.includes('@')) {
      Alert.alert('Invalid Email', 'Please enter a valid email.'); return;
    }
    if (password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters.'); return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(), password,
      });
      if (error) { Alert.alert('Login Failed', error.message); return; }

      const name = data.user.user_metadata?.display_name ?? data.user.email?.split('@')[0] ?? 'User';
      sessionStore.setDisplayName(name);
      goToBudget();
    } catch {
      Alert.alert('Error', 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  // ── Sign Up ──
  const handleSignUp = async () => {
    if (!displayName.trim()) {
      Alert.alert('Missing Name', 'Please enter what you want to be called.'); return;
    }
    if (!email.trim() || !email.includes('@')) {
      Alert.alert('Invalid Email', 'Please enter a valid email.'); return;
    }
    if (password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters.'); return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Password Mismatch', 'Passwords do not match.'); return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: { display_name: displayName.trim() },
        },
      });
      if (error) {
        Alert.alert('Sign Up Failed', error.message);
      } else {
        Alert.alert(
          'Account Created! ✅',
          'Check your email to confirm your account, then log in.',
          [{ text: 'OK', onPress: () => { setMode('login'); setPassword(''); setConfirmPassword(''); } }]
        );
      }
    } catch {
      Alert.alert('Error', 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER: CHOOSE SCREEN
  // ─────────────────────────────────────────────────────────────────────────────
  if (mode === 'choose') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.chooseContainer}>
          {/* Logo */}
          <View style={styles.logoArea}>
            <View style={styles.logoIcon}>
              <Ionicons name="cart" size={40} color="#10B981" />
            </View>
            <Text style={styles.logoTitle}>CartLens</Text>
            <Text style={styles.logoSub}>Smart shopping, simplified</Text>
          </View>

          {/* Continue as existing user */}
          {existingUser && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Welcome back</Text>
              <TouchableOpacity style={styles.continueCard} onPress={handleContinueAs} activeOpacity={0.85}>
                <View style={styles.continueAvatar}>
                  <Text style={styles.continueAvatarText}>
                    {existingUser.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.continueInfo}>
                  <Text style={styles.continueName}>{existingUser.name}</Text>
                  <Text style={styles.continueEmail}>{existingUser.email}</Text>
                </View>
                <Ionicons name="arrow-forward-circle" size={28} color="#10B981" />
              </TouchableOpacity>
            </View>
          )}

          {/* Auth options */}
          <View style={styles.section}>
            {existingUser && (
              <Text style={styles.sectionTitle}>Or use a different account</Text>
            )}
            <TouchableOpacity
              style={styles.optionBtn}
              onPress={() => setMode('login')}
              activeOpacity={0.85}
            >
              <View style={styles.optionIcon}>
                <Ionicons name="log-in-outline" size={20} color="#10B981" />
              </View>
              <View style={styles.optionInfo}>
                <Text style={styles.optionTitle}>Log In</Text>
                <Text style={styles.optionSub}>Sign in with your existing account</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#4B5563" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.optionBtn, { marginTop: 10 }]}
              onPress={() => setMode('signup')}
              activeOpacity={0.85}
            >
              <View style={styles.optionIcon}>
                <Ionicons name="person-add-outline" size={20} color="#10B981" />
              </View>
              <View style={styles.optionInfo}>
                <Text style={styles.optionTitle}>Create Account</Text>
                <Text style={styles.optionSub}>New to CartLens? Sign up here</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#4B5563" />
            </TouchableOpacity>
          </View>

          <Text style={styles.footnote}>🔒 Powered by Supabase. Your data is secure.</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER: LOGIN / SIGNUP FORM
  // ─────────────────────────────────────────────────────────────────────────────
  const isSignup = mode === 'signup';

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.formContainer} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

          {/* Back button */}
          <TouchableOpacity style={styles.backBtn} onPress={() => setMode('choose')}>
            <Ionicons name="arrow-back" size={20} color="#9CA3AF" />
            <Text style={styles.backBtnText}>Back</Text>
          </TouchableOpacity>

          {/* Header */}
          <Text style={styles.formTitle}>{isSignup ? 'Create Account' : 'Welcome Back'}</Text>
          <Text style={styles.formSub}>
            {isSignup
              ? 'Tell us a bit about yourself to get started.'
              : 'Log in to access your cart and history.'}
          </Text>

          <View style={styles.card}>
            {/* Display name — signup only */}
            {isSignup && (
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>What should we call you?</Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="happy-outline" size={18} color="#4B5563" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder="e.g. Juan, Ana, Kuya Ben…"
                    placeholderTextColor="#374151"
                    autoCapitalize="words"
                    returnKeyType="next"
                  />
                </View>
                <Text style={styles.fieldHint}>This is how CartLens will greet you</Text>
              </View>
            )}

            {/* Email */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Email</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="mail-outline" size={18} color="#4B5563" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@email.com"
                  placeholderTextColor="#374151"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  returnKeyType="next"
                />
              </View>
            </View>

            {/* Password */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Password</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="lock-closed-outline" size={18} color="#4B5563" style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Min. 6 characters"
                  placeholderTextColor="#374151"
                  secureTextEntry={!showPassword}
                  returnKeyType={isSignup ? 'next' : 'done'}
                  onSubmitEditing={!isSignup ? handleLogin : undefined}
                />
                <TouchableOpacity onPress={() => setShowPassword(v => !v)} style={styles.eyeBtn}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color="#4B5563" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Confirm password — signup only */}
            {isSignup && (
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Confirm Password</Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="lock-closed-outline" size={18} color="#4B5563" style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="Re-enter password"
                    placeholderTextColor="#374151"
                    secureTextEntry={!showPassword}
                    returnKeyType="done"
                    onSubmitEditing={handleSignUp}
                  />
                </View>
              </View>
            )}

            {/* Submit */}
            <TouchableOpacity
              style={[styles.submitBtn, loading && { opacity: 0.7 }]}
              onPress={isSignup ? handleSignUp : handleLogin}
              activeOpacity={0.85}
              disabled={loading}
            >
              {loading
                ? <ActivityIndicator color="#0A0F1E" />
                : <>
                    <Text style={styles.submitBtnText}>{isSignup ? 'Create Account' : 'Log In'}</Text>
                    <Ionicons name="arrow-forward" size={18} color="#0A0F1E" />
                  </>
              }
            </TouchableOpacity>

            {/* Switch */}
            <View style={styles.switchRow}>
              <Text style={styles.switchText}>
                {isSignup ? 'Already have an account? ' : "Don't have an account? "}
              </Text>
              <TouchableOpacity onPress={() => setMode(isSignup ? 'login' : 'signup')}>
                <Text style={styles.switchLink}>{isSignup ? 'Log In' : 'Sign Up'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const C = {
  bg: '#0A0F1E', surface: '#111827', surfaceAlt: '#1A2235',
  border: '#1F2937', borderLight: '#243047',
  accent: '#10B981', accentDim: '#10B98120',
  text: '#F9FAFB', textSub: '#9CA3AF', textMuted: '#4B5563',
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },

  // ── Choose screen ──
  chooseContainer: { flex: 1, paddingHorizontal: 24, paddingTop: 40, paddingBottom: 40 },
  logoArea: { alignItems: 'center', marginBottom: 40 },
  logoIcon: { width: 88, height: 88, borderRadius: 26, backgroundColor: C.accentDim, borderWidth: 1, borderColor: C.accent + '40', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  logoTitle: { fontSize: 34, fontWeight: '800', color: C.text, letterSpacing: -0.5 },
  logoSub: { fontSize: 14, color: C.textSub, marginTop: 4 },

  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 },

  continueCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.accent + '40', gap: 14 },
  continueAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.accent + '40' },
  continueAvatarText: { fontSize: 20, fontWeight: '800', color: C.accent },
  continueInfo: { flex: 1 },
  continueName: { fontSize: 16, fontWeight: '700', color: C.text },
  continueEmail: { fontSize: 12, color: C.textSub, marginTop: 2 },

  optionBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.border, gap: 14 },
  optionIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center' },
  optionInfo: { flex: 1 },
  optionTitle: { fontSize: 15, fontWeight: '700', color: C.text },
  optionSub: { fontSize: 12, color: C.textSub, marginTop: 2 },

  footnote: { textAlign: 'center', fontSize: 12, color: C.textMuted, marginTop: 8 },

  // ── Form screen ──
  formContainer: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 24 },
  backBtnText: { fontSize: 14, color: C.textSub },
  formTitle: { fontSize: 28, fontWeight: '800', color: C.text, marginBottom: 6, letterSpacing: -0.5 },
  formSub: { fontSize: 13, color: C.textSub, marginBottom: 24, lineHeight: 20 },

  card: { backgroundColor: C.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: C.border },
  fieldGroup: { marginBottom: 16 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: C.textSub, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  fieldHint: { fontSize: 11, color: C.textMuted, marginTop: 5 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surfaceAlt, borderRadius: 12, borderWidth: 1, borderColor: C.borderLight, paddingHorizontal: 12 },
  inputIcon: { marginRight: 8 },
  input: { flex: 1, fontSize: 15, color: C.text, paddingVertical: 14 },
  eyeBtn: { padding: 6 },

  submitBtn: { backgroundColor: C.accent, borderRadius: 14, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 8, marginBottom: 20 },
  submitBtnText: { fontSize: 16, fontWeight: '700', color: '#0A0F1E' },

  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  switchText: { fontSize: 13, color: C.textSub },
  switchLink: { fontSize: 13, fontWeight: '700', color: C.accent },
});