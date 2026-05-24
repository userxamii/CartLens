import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator, Alert,
  ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sessionStore } from '../lib/sessionStore';
import { supabase } from '../lib/supabase';

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = 'home' | 'cart' | 'history' | 'profile';

interface Stats {
  budget: number;
  lastTripTotal: number;
  totalTrips: number;
  totalSpentAllTime: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ─── Bottom Nav ───────────────────────────────────────────────────────────────

interface NavItem { key: Tab; icon: string; label: string }
const NAV_ITEMS: NavItem[] = [
  { key: 'home',    icon: 'home',   label: 'Home'    },
  { key: 'cart',    icon: 'cart',   label: 'Cart'    },
  { key: 'history', icon: 'time',   label: 'History' },
  { key: 'profile', icon: 'person', label: 'Profile' },
];

function BottomNav({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  return (
    <View style={nav.bar}>
      {NAV_ITEMS.map((item) => {
        const isActive = active === item.key;
        const isCart = item.key === 'cart';
        if (isCart) {
          return (
            <TouchableOpacity key={item.key} style={nav.cartWrap} onPress={() => onChange('cart')} activeOpacity={0.85}>
              <View style={[nav.cartBtn, isActive && nav.cartBtnActive]}>
                <Ionicons name="cart" size={28} color={isActive ? '#0A0F1E' : '#F9FAFB'} />
              </View>
            </TouchableOpacity>
          );
        }
        return (
          <TouchableOpacity key={item.key} style={nav.item} onPress={() => onChange(item.key)} activeOpacity={0.7}>
            <Ionicons
              name={(isActive ? item.icon : `${item.icon}-outline`) as any}
              size={22}
              color={isActive ? '#10B981' : '#4B5563'}
            />
            <Text style={[nav.label, isActive && nav.labelActive]}>{item.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const nav = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#111827', borderTopWidth: 1, borderTopColor: '#1F2937',
    paddingBottom: 20, paddingTop: 10, paddingHorizontal: 8,
  },
  item: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 },
  label: { fontSize: 10, color: '#4B5563', fontWeight: '600' },
  labelActive: { color: '#10B981' },
  cartWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: -24 },
  cartBtn: {
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: '#1F2937', alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: '#0A0F1E',
    shadowColor: '#10B981', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
  },
  cartBtnActive: { backgroundColor: '#10B981' },
});

// ─── Home Tab ─────────────────────────────────────────────────────────────────

function HomeTab({ stats, displayName, onNavigate }: {
  stats: Stats;
  displayName: string;
  onNavigate: (t: Tab) => void;
}) {
  const budget = stats.budget;
  const spent = stats.lastTripTotal;
  const ratio = budget > 0 ? Math.min(spent / budget, 1) : 0;
  const pct = Math.round(ratio * 100);
  const barColor = ratio >= 1 ? '#EF4444' : ratio >= 0.8 ? '#F59E0B' : '#10B981';
  const budgetLabel = ratio >= 1 ? 'Over Budget' : ratio >= 0.8 ? 'Almost Full' : 'On Track';

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.tabContent}>
      {/* Greeting */}
      <View style={styles.greetRow}>
        <View>
          <Text style={styles.greetSub}>Good day,</Text>
          <Text style={styles.greetName}>{displayName || 'Shopper'} 👋</Text>
        </View>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarText}>
            {(displayName || 'S')[0].toUpperCase()}
          </Text>
        </View>
      </View>

      {/* Budget Card */}
      <View style={styles.budgetCard}>
        <View style={styles.budgetCardTop}>
          <View>
            <Text style={styles.budgetCardLabel}>Today's Budget</Text>
            <Text style={styles.budgetCardAmount}>
              {budget > 0 ? fmt(budget) : '—'}
            </Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: barColor + '22', borderColor: barColor }]}>
            <View style={[styles.statusDot, { backgroundColor: barColor }]} />
            <Text style={[styles.statusPillText, { color: barColor }]}>{budgetLabel}</Text>
          </View>
        </View>

        {budget > 0 ? (
          <>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${pct}%` as any, backgroundColor: barColor }]} />
            </View>
            <View style={styles.budgetFooter}>
              <Text style={styles.budgetFooterText}>{fmt(spent)} spent</Text>
              <Text style={styles.budgetFooterText}>{fmt(Math.max(budget - spent, 0))} left</Text>
            </View>
          </>
        ) : (
          <TouchableOpacity style={styles.setBudgetRow} onPress={() => onNavigate('cart')}>
            <Ionicons name="add-circle-outline" size={16} color="#10B981" />
            <Text style={styles.setBudgetText}>Set a budget to start tracking</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Quick Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statCardValue}>{stats.totalTrips}</Text>
          <Text style={styles.statCardLabel}>Total Trips</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statCardValue}>{fmt(stats.totalSpentAllTime)}</Text>
          <Text style={styles.statCardLabel}>All-Time Spent</Text>
        </View>
      </View>

      {/* Quick Actions */}
      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.actionsGrid}>
        {[
          { icon: 'cart-outline',    label: 'Shopping Cart', sub: 'Add & track items',    tab: 'cart'    as Tab, accent: true  },
          { icon: 'camera-outline',  label: 'Scan Tag',      sub: 'OCR price scanner',    tab: 'cart'    as Tab, accent: false },
          { icon: 'time-outline',    label: 'History',       sub: 'Past shopping trips',  tab: 'history' as Tab, accent: false },
          { icon: 'wallet-outline',  label: 'Set Budget',    sub: 'Update your limit',    tab: 'cart'    as Tab, accent: false },
        ].map((a) => (
          <TouchableOpacity
            key={a.label}
            style={[styles.actionCard, a.accent && styles.actionCardAccent]}
            onPress={() => onNavigate(a.tab)}
            activeOpacity={0.8}
          >
            <View style={[styles.actionIconWrap, a.accent && styles.actionIconWrapAccent]}>
              <Ionicons name={a.icon as any} size={24} color={a.accent ? '#0A0F1E' : '#10B981'} />
            </View>
            <Text style={[styles.actionLabel, a.accent && styles.actionLabelAccent]}>{a.label}</Text>
            <Text style={[styles.actionSub, a.accent && styles.actionSubAccent]}>{a.sub}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Features */}
      <Text style={styles.sectionTitle}>What CartLens Does</Text>
      {[
        { icon: 'scan-outline',              title: 'OCR Price Scanning',  desc: 'Point your camera at any price tag — ML Kit reads it instantly, on-device.' },
        { icon: 'cloud-offline-outline',     title: 'Offline-First',       desc: 'No internet? No problem. Cart tracking works fully offline.' },
        { icon: 'shield-checkmark-outline',  title: 'Budget Alerts',       desc: 'Get warned at 80% and alerted the moment you go over budget.' },
        { icon: 'receipt-outline',           title: 'Session History',     desc: 'Every shopping trip is saved with a full itemized breakdown.' },
      ].map((f) => (
        <View key={f.title} style={styles.featureRow}>
          <View style={styles.featureIconWrap}>
            <Ionicons name={f.icon as any} size={20} color="#10B981" />
          </View>
          <View style={styles.featureText}>
            <Text style={styles.featureTitle}>{f.title}</Text>
            <Text style={styles.featureDesc}>{f.desc}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

// ─── Profile Tab ──────────────────────────────────────────────────────────────

function ProfileTab({ displayName, email, stats, onLogout }: {
  displayName: string;
  email: string;
  stats: Stats;
  onLogout: () => void;
}) {
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.tabContent}>
      {/* Avatar Hero */}
      <View style={styles.profileHero}>
        <View style={styles.profileAvatar}>
          <Text style={styles.profileAvatarText}>
            {(displayName || 'S')[0].toUpperCase()}
          </Text>
        </View>
        <Text style={styles.profileName}>{displayName || 'Shopper'}</Text>
        <Text style={styles.profileEmail}>{email}</Text>
        <View style={styles.profileBadge}>
          <Ionicons name="shield-checkmark" size={12} color="#10B981" />
          <Text style={styles.profileBadgeText}>Verified Account</Text>
        </View>
      </View>

      {/* Stats */}
      <View style={styles.profileStatsRow}>
        <View style={styles.profileStat}>
          <Text style={styles.profileStatValue}>{stats.totalTrips}</Text>
          <Text style={styles.profileStatLabel}>Trips</Text>
        </View>
        <View style={styles.profileStatDivider} />
        <View style={styles.profileStat}>
          <Text style={styles.profileStatValue}>{fmt(stats.totalSpentAllTime)}</Text>
          <Text style={styles.profileStatLabel}>Total Spent</Text>
        </View>
        <View style={styles.profileStatDivider} />
        <View style={styles.profileStat}>
          <Text style={styles.profileStatValue}>
            {stats.totalTrips > 0 ? fmt(stats.totalSpentAllTime / stats.totalTrips) : '₱0'}
          </Text>
          <Text style={styles.profileStatLabel}>Avg/Trip</Text>
        </View>
      </View>

      {/* Account */}
      <Text style={styles.sectionTitle}>Account</Text>
      <View style={styles.menuCard}>
        {[
          { icon: 'person-outline',      label: 'Display Name', value: displayName },
          { icon: 'mail-outline',        label: 'Email',        value: email       },
          { icon: 'lock-closed-outline', label: 'Password',     value: '••••••••'  },
        ].map((item, i, arr) => (
          <View key={item.label}>
            <View style={styles.menuRow}>
              <View style={styles.menuIconWrap}>
                <Ionicons name={item.icon as any} size={16} color="#10B981" />
              </View>
              <View style={styles.menuText}>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Text style={styles.menuValue} numberOfLines={1}>{item.value}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#374151" />
            </View>
            {i < arr.length - 1 && <View style={styles.menuDivider} />}
          </View>
        ))}
      </View>

      {/* App Info */}
      <Text style={styles.sectionTitle}>App Info</Text>
      <View style={styles.menuCard}>
        {[
          { icon: 'cart-outline',           label: 'CartLens',    value: 'v1.0.0'                 },
          { icon: 'shield-outline',         label: 'Powered by',  value: 'Supabase + ML Kit'      },
          { icon: 'phone-portrait-outline', label: 'Platform',    value: 'Expo / React Native'    },
        ].map((item, i, arr) => (
          <View key={item.label}>
            <View style={styles.menuRow}>
              <View style={styles.menuIconWrap}>
                <Ionicons name={item.icon as any} size={16} color="#10B981" />
              </View>
              <View style={styles.menuText}>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Text style={styles.menuValue}>{item.value}</Text>
              </View>
            </View>
            {i < arr.length - 1 && <View style={styles.menuDivider} />}
          </View>
        ))}
      </View>

      {/* Logout */}
      <TouchableOpacity style={styles.logoutBtn} onPress={onLogout} activeOpacity={0.85}>
        <Ionicons name="log-out-outline" size={18} color="#EF4444" />
        <Text style={styles.logoutBtnText}>Log Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────

export default function DashboardScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [stats, setStats] = useState<Stats>({ budget: 0, lastTripTotal: 0, totalTrips: 0, totalSpentAllTime: 0 });
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);

  useFocusEffect(useCallback(() => {
    loadData();
  }, []));

  const loadData = async () => {
    setLoading(true);
    try {
      const { data: { session: authSession } } = await supabase.auth.getSession();
      const user = authSession?.user;

      const name = sessionStore.getDisplayName() ||
        user?.user_metadata?.display_name ||
        user?.email?.split('@')[0] || '';
      setDisplayName(name);
      setEmail(user?.email ?? '');

      const budget = parseFloat(sessionStore.getBudget() || '0') || 0;

      let lastTripTotal = 0;
      let totalTrips = 0;
      let totalSpentAllTime = 0;

      if (user) {
        const { data: sessions } = await supabase
          .from('sessions')
          .select('total')
          .eq('user_id', user.id)
          .order('date', { ascending: false });

        if (sessions && sessions.length > 0) {
          totalTrips = sessions.length;
          lastTripTotal = sessions[0].total ?? 0;
          totalSpentAllTime = sessions.reduce((s: number, r: any) => s + (r.total ?? 0), 0);
        }
      }

      setStats({ budget, lastTripTotal, totalTrips, totalSpentAllTime });
    } catch (e) {
      console.error('Dashboard load error:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (tab: Tab) => {
    if (tab === 'cart') {
      router.push('/cart' as any)
      return;
    }
    if (tab === 'history') {
      router.push('/history' as any);
      return;
    }
    setActiveTab(tab);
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

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator color="#10B981" size="large" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerLogo}>
          <Ionicons name="cart" size={20} color="#10B981" />
          <Text style={styles.headerLogoText}>CartLens</Text>
        </View>
        <TouchableOpacity style={styles.scanFab} onPress={() => router.push('/camera' as any)}>
          <Ionicons name="scan-outline" size={18} color="#0A0F1E" />
          <Text style={styles.scanFabText}>Scan</Text>
        </TouchableOpacity>
      </View>

      {/* Tab Content */}
      {activeTab === 'home' && (
        <HomeTab stats={stats} displayName={displayName} onNavigate={handleTabChange} />
      )}
      {activeTab === 'profile' && (
        <ProfileTab displayName={displayName} email={email} stats={stats} onLogout={handleLogout} />
      )}

      {/* Bottom Nav */}
      <BottomNav active={activeTab} onChange={handleTabChange} />
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const C = {
  bg: '#0A0F1E', surface: '#111827', surfaceAlt: '#1A2235',
  border: '#1F2937', borderLight: '#243047',
  accent: '#10B981', accentDim: '#10B98118',
  text: '#F9FAFB', textSub: '#9CA3AF', textMuted: '#4B5563',
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  headerLogo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerLogoText: { fontSize: 20, fontWeight: '800', color: C.text, letterSpacing: -0.5 },
  scanFab: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: C.accent, borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  scanFabText: { fontSize: 13, fontWeight: '700', color: '#0A0F1E' },

  tabContent: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },

  greetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  greetSub: { fontSize: 13, color: C.textSub, marginBottom: 2 },
  greetName: { fontSize: 26, fontWeight: '800', color: C.text, letterSpacing: -0.5 },
  avatarCircle: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: C.accentDim, borderWidth: 1.5, borderColor: C.accent + '50',
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 20, fontWeight: '800', color: C.accent },

  budgetCard: {
    backgroundColor: C.surface, borderRadius: 20, padding: 20,
    borderWidth: 1, borderColor: C.accent + '30', marginBottom: 16,
  },
  budgetCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  budgetCardLabel: { fontSize: 12, color: C.textSub, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 },
  budgetCardAmount: { fontSize: 32, fontWeight: '800', color: C.text, letterSpacing: -1 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  progressTrack: { height: 8, backgroundColor: C.surfaceAlt, borderRadius: 999, overflow: 'hidden', marginBottom: 10 },
  progressFill: { height: '100%', borderRadius: 999 },
  budgetFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  budgetFooterText: { fontSize: 12, color: C.textSub },
  setBudgetRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  setBudgetText: { fontSize: 13, color: C.accent, fontWeight: '600' },

  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 28 },
  statCard: {
    flex: 1, backgroundColor: C.surface, borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: C.border,
  },
  statCardValue: { fontSize: 18, fontWeight: '800', color: C.accent, marginBottom: 4 },
  statCardLabel: { fontSize: 11, color: C.textMuted, fontWeight: '600' },

  sectionTitle: { fontSize: 13, fontWeight: '700', color: C.textSub, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 },

  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 28 },
  actionCard: {
    width: '47.5%', backgroundColor: C.surface, borderRadius: 16,
    padding: 16, borderWidth: 1, borderColor: C.border,
  },
  actionCardAccent: { backgroundColor: C.accent, borderColor: C.accent },
  actionIconWrap: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center',
    marginBottom: 12, borderWidth: 1, borderColor: C.accent + '30',
  },
  actionIconWrapAccent: { backgroundColor: 'rgba(0,0,0,0.15)', borderColor: 'rgba(0,0,0,0.1)' },
  actionLabel: { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 3 },
  actionLabelAccent: { color: '#0A0F1E' },
  actionSub: { fontSize: 11, color: C.textMuted },
  actionSubAccent: { color: '#0A0F1E99' },

  featureRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 14,
    backgroundColor: C.surface, borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: C.border, marginBottom: 10,
  },
  featureIconWrap: {
    width: 40, height: 40, borderRadius: 10,
    backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: C.accent + '30', flexShrink: 0,
  },
  featureText: { flex: 1 },
  featureTitle: { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 4 },
  featureDesc: { fontSize: 12, color: C.textSub, lineHeight: 18 },

  profileHero: { alignItems: 'center', paddingVertical: 12, marginBottom: 24 },
  profileAvatar: {
    width: 88, height: 88, borderRadius: 44,
    backgroundColor: C.accentDim, borderWidth: 2, borderColor: C.accent + '60',
    alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  profileAvatarText: { fontSize: 36, fontWeight: '800', color: C.accent },
  profileName: { fontSize: 24, fontWeight: '800', color: C.text, marginBottom: 4 },
  profileEmail: { fontSize: 13, color: C.textSub, marginBottom: 10 },
  profileBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: C.accentDim, borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 5,
    borderWidth: 1, borderColor: C.accent + '40',
  },
  profileBadgeText: { fontSize: 11, fontWeight: '700', color: C.accent },

  profileStatsRow: {
    flexDirection: 'row', backgroundColor: C.surface, borderRadius: 16,
    borderWidth: 1, borderColor: C.border, padding: 16, marginBottom: 28,
  },
  profileStat: { flex: 1, alignItems: 'center' },
  profileStatValue: { fontSize: 14, fontWeight: '800', color: C.accent, marginBottom: 4 },
  profileStatLabel: { fontSize: 11, color: C.textMuted, fontWeight: '600' },
  profileStatDivider: { width: 1, backgroundColor: C.border, marginHorizontal: 8 },

  menuCard: {
    backgroundColor: C.surface, borderRadius: 16,
    borderWidth: 1, borderColor: C.border, marginBottom: 24, overflow: 'hidden',
  },
  menuRow: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  menuIconWrap: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: C.accent + '30',
  },
  menuText: { flex: 1 },
  menuLabel: { fontSize: 11, color: C.textMuted, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 },
  menuValue: { fontSize: 14, color: C.text, fontWeight: '500' },
  menuDivider: { height: 1, backgroundColor: C.border, marginLeft: 62 },

  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#EF444415', borderRadius: 14, paddingVertical: 16,
    borderWidth: 1, borderColor: '#EF444430', marginBottom: 8,
  },
  logoutBtnText: { fontSize: 15, fontWeight: '700', color: '#EF4444' },
});