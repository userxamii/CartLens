import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator, Alert, Image,
  Modal, ScrollView, StyleSheet, Text,
  TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sessionStore } from '../lib/sessionStore';
import { supabase } from '../lib/supabase';
import { getTheme } from '../lib/theme';
import { useThemeStore } from '../lib/themeStore';

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = 'home' | 'cart' | 'history' | 'profile' | 'chat';

interface Stats {
  budget: number;
  totalTrips: number;
  totalSpentAllTime: number;
}

interface DayBar {
  label: string;   // e.g. "Mon"
  date: string;    // ISO date string YYYY-MM-DD
  total: number;
}

interface TopItem {
  name: string;
  total: number;
  count: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ─── Bottom Nav ───────────────────────────────────────────────────────────────

interface NavItem { key: Tab; icon: string; label: string }
const NAV_ITEMS: NavItem[] = [
  { key: 'home',    icon: 'home',       label: 'Home'    },
  { key: 'cart',    icon: 'cart',       label: 'Cart'    },
  { key: 'history', icon: 'time',       label: 'History' },
  { key: 'chat',    icon: 'chatbubble', label: 'Ask AI'  },
  { key: 'profile', icon: 'person',     label: 'Profile' },
];

function BottomNav({ active, onChange, C }: { active: Tab; onChange: (t: Tab) => void; C: any }) {
  return (
    <View style={[nav.bar, { backgroundColor: C.surface, borderTopColor: C.border }]}>
      {NAV_ITEMS.map((item) => {
        const isActive = active === item.key;
        return (
          <TouchableOpacity key={item.key} style={nav.item} onPress={() => onChange(item.key)} activeOpacity={0.7}>
            <Ionicons
              name={(isActive ? item.icon : `${item.icon}-outline`) as any}
              size={22}
              color={isActive ? C.accent : C.textMuted}
            />
            <Text style={[nav.label, { color: isActive ? C.accent : C.textMuted }]}>{item.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const nav = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center',
    borderTopWidth: 1,
    paddingBottom: 20, paddingTop: 10, paddingHorizontal: 8,
  },
  item: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 },
  label: { fontSize: 10, fontWeight: '600' },
});

// ─── Weekly Spend Chart ───────────────────────────────────────────────────────

function WeeklyChart({ days, C }: { days: DayBar[]; C: any }) {
  const maxVal = Math.max(...days.map((d) => d.total), 1);

  return (
    <View style={[styles.chartCard, { backgroundColor: C.surface, borderColor: C.border }]}>
      <Text style={[styles.sectionTitle, { color: C.textSub }]}>7-Day Spend</Text>
      <View style={styles.chartBars}>
        {days.map((day) => {
          const ratio = day.total / maxVal;
          const isToday = day.date === new Date().toISOString().slice(0, 10);
          const barColor = isToday ? C.accent : C.accent + '66';
          return (
            <View key={day.date} style={styles.chartBarCol}>
              <Text style={[styles.chartBarValue, { color: C.textSub }]}>
                {day.total > 0 ? `₱${Math.round(day.total)}` : ''}
              </Text>
              <View style={[styles.chartBarTrack, { backgroundColor: C.surfaceAlt }]}>
                <View
                  style={[
                    styles.chartBarFill,
                    { height: `${Math.max(ratio * 100, day.total > 0 ? 4 : 0)}%` as any, backgroundColor: barColor },
                  ]}
                />
              </View>
              <Text style={[styles.chartBarLabel, { color: isToday ? C.accent : C.textMuted, fontWeight: isToday ? '700' : '500' }]}>
                {day.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// ─── Top Items ────────────────────────────────────────────────────────────────

function TopItems({ items, onViewHistory, C }: { items: TopItem[]; onViewHistory: () => void; C: any }) {
  if (items.length === 0) return null;

  return (
    <View style={[styles.topItemsCard, { backgroundColor: C.surface, borderColor: C.border }]}>
      <View style={styles.topItemsHeader}>
        <Text style={[styles.sectionTitle, { color: C.textSub, marginBottom: 0 }]}>Top Items This Month</Text>
        <TouchableOpacity onPress={onViewHistory} activeOpacity={0.7}>
          <Text style={[styles.topItemsSeeAll, { color: C.accent }]}>See all</Text>
        </TouchableOpacity>
      </View>
      {items.map((item, i) => {
        const maxTotal = items[0].total;
        const ratio = item.total / maxTotal;
        return (
          <View key={item.name} style={styles.topItemRow}>
            <View style={[styles.topItemRank, { backgroundColor: i === 0 ? C.accent : C.accentDim }]}>
              <Text style={[styles.topItemRankText, { color: i === 0 ? '#120D07' : C.accent }]}>{i + 1}</Text>
            </View>
            <View style={styles.topItemInfo}>
              <View style={styles.topItemNameRow}>
                <Text style={[styles.topItemName, { color: C.text }]} numberOfLines={1}>{item.name}</Text>
                <Text style={[styles.topItemTotal, { color: C.accent }]}>{fmt(item.total)}</Text>
              </View>
              <View style={styles.topItemBarRow}>
                <View style={[styles.topItemBarTrack, { backgroundColor: C.surfaceAlt }]}>
                  <View style={[styles.topItemBarFill, { width: `${Math.round(ratio * 100)}%` as any, backgroundColor: C.accent + (i === 0 ? 'FF' : '88') }]} />
                </View>
                <Text style={[styles.topItemCount, { color: C.textMuted }]}>{item.count}×</Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ─── Home Tab ─────────────────────────────────────────────────────────────────

function HomeTab({ stats, displayName, avatarUrl, weekDays, topItems, onNavigate, C }: {
  stats: Stats;
  displayName: string;
  avatarUrl: string | null;
  weekDays: DayBar[];
  topItems: TopItem[];
  onNavigate: (t: Tab) => void;
  C: any;
}) {
  const budget = stats.budget;
  // Live cart total — reflects what's actually in the current cart, not past trips
  const spent = sessionStore.getCartItems().reduce((sum, i) => sum + i.price, 0);
  const ratio = budget > 0 ? Math.min(spent / budget, 1) : 0;
  const pct = Math.round(ratio * 100);
  const barColor = ratio >= 1 ? '#EF4444' : ratio >= 0.8 ? '#F59E0B' : '#F97316';
  const budgetLabel = ratio >= 1 ? 'Over Budget' : ratio >= 0.8 ? 'Almost Full' : 'On Track';

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.tabContent}>
      {/* Greeting */}
      <View style={styles.greetRow}>
        <View>
          <Text style={[styles.greetSub, { color: C.textSub }]}>Good day,</Text>
          <Text style={[styles.greetName, { color: C.text }]}>{displayName || 'Shopper'} 👋</Text>
        </View>
        <TouchableOpacity
          onPress={() => onNavigate('profile')}
          activeOpacity={0.8}
          style={[styles.avatarCircle, { backgroundColor: C.accentDim, borderColor: C.accent + '50' }]}
        >
          {avatarUrl
            ? <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
            : <Text style={[styles.avatarText, { color: C.accent }]}>{(displayName || 'S')[0].toUpperCase()}</Text>
          }
        </TouchableOpacity>
      </View>

      {/* Budget Card */}
      <View style={[styles.budgetCard, { backgroundColor: C.surface, borderColor: C.accent + '30' }]}>
        <View style={styles.budgetCardTop}>
          <View>
            <Text style={[styles.budgetCardLabel, { color: C.textSub }]}>Today's Budget</Text>
            <Text style={[styles.budgetCardAmount, { color: C.text }]}>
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
            <View style={[styles.progressTrack, { backgroundColor: C.surfaceAlt }]}>
              <View style={[styles.progressFill, { width: `${pct}%` as any, backgroundColor: barColor }]} />
            </View>
            <View style={styles.budgetFooter}>
              <Text style={[styles.budgetFooterText, { color: C.textSub }]}>{fmt(spent)} spent</Text>
              <Text style={[styles.budgetFooterText, { color: C.textSub }]}>{fmt(Math.max(budget - spent, 0))} left</Text>
            </View>
            <TouchableOpacity
              style={[styles.viewCartBtn, { backgroundColor: C.accent }]}
              onPress={() => onNavigate('cart')}
              activeOpacity={0.85}
            >
              <Ionicons name="cart-outline" size={15} color="#120D07" />
              <Text style={styles.viewCartBtnText}>View Cart</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity style={styles.setBudgetRow} onPress={() => onNavigate('cart')}>
            <Ionicons name="add-circle-outline" size={16} color={C.accent} />
            <Text style={[styles.setBudgetText, { color: C.accent }]}>Set a budget to start tracking</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Quick Stats */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { backgroundColor: C.surface, borderColor: C.border }]}>
          <Text style={[styles.statCardValue, { color: C.accent }]}>{stats.totalTrips}</Text>
          <Text style={[styles.statCardLabel, { color: C.textMuted }]}>Total Trips</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: C.surface, borderColor: C.border }]}>
          <Text style={[styles.statCardValue, { color: C.accent }]}>{fmt(stats.totalSpentAllTime)}</Text>
          <Text style={[styles.statCardLabel, { color: C.textMuted }]}>All-Time Spent</Text>
        </View>
      </View>

      {/* Weekly Chart */}
      {weekDays.some((d) => d.total > 0) && <WeeklyChart days={weekDays} C={C} />}

      {/* Top Items */}
      <TopItems items={topItems} onViewHistory={() => onNavigate('history')} C={C} />
    </ScrollView>
  );
}

// ─── Profile Tab ──────────────────────────────────────────────────────────────

function ProfileTab({ displayName, email, avatarUrl, stats, onLogout, onEditProfile, theme, toggleTheme, C }: {
  displayName: string;
  email: string;
  avatarUrl: string | null;
  stats: Stats;
  onLogout: () => void;
  onEditProfile: () => void;
  theme: string;
  toggleTheme: () => void;
  C: any;
}) {
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.tabContent}>
      {/* Avatar Hero */}
      <View style={styles.profileHero}>
        <TouchableOpacity onPress={onEditProfile} activeOpacity={0.85} style={styles.profileAvatarWrap}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={[styles.profileAvatar, { borderColor: C.accent + '60' }]} />
          ) : (
            <View style={[styles.profileAvatar, { backgroundColor: C.accentDim, borderColor: C.accent + '60' }]}>
              <Text style={[styles.profileAvatarText, { color: C.accent }]}>
                {(displayName || 'S')[0].toUpperCase()}
              </Text>
            </View>
          )}
          <View style={[styles.editAvatarBadge, { backgroundColor: C.accent }]}>
            <Ionicons name="camera" size={12} color="#120D07" />
          </View>
        </TouchableOpacity>
        <Text style={[styles.profileName, { color: C.text }]}>{displayName || 'Shopper'}</Text>
        <Text style={[styles.profileEmail, { color: C.textSub }]}>{email}</Text>
        <View style={[styles.profileBadge, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
          <Ionicons name="shield-checkmark" size={12} color={C.accent} />
          <Text style={[styles.profileBadgeText, { color: C.accent }]}>Verified Account</Text>
        </View>
      </View>

      {/* Stats */}
      <View style={[styles.profileStatsRow, { backgroundColor: C.surface, borderColor: C.border }]}>
        <View style={styles.profileStat}>
          <Text style={[styles.profileStatValue, { color: C.accent }]}>{stats.totalTrips}</Text>
          <Text style={[styles.profileStatLabel, { color: C.textMuted }]}>Trips</Text>
        </View>
        <View style={[styles.profileStatDivider, { backgroundColor: C.border }]} />
        <View style={styles.profileStat}>
          <Text style={[styles.profileStatValue, { color: C.accent }]}>{fmt(stats.totalSpentAllTime)}</Text>
          <Text style={[styles.profileStatLabel, { color: C.textMuted }]}>Total Spent</Text>
        </View>
        <View style={[styles.profileStatDivider, { backgroundColor: C.border }]} />
        <View style={styles.profileStat}>
          <Text style={[styles.profileStatValue, { color: C.accent }]}>
            {stats.totalTrips > 0 ? fmt(stats.totalSpentAllTime / stats.totalTrips) : '₱0'}
          </Text>
          <Text style={[styles.profileStatLabel, { color: C.textMuted }]}>Avg/Trip</Text>
        </View>
      </View>

      {/* Appearance */}
      <Text style={[styles.sectionTitle, { color: C.textSub }]}>Appearance</Text>
      <View style={[styles.menuCard, { backgroundColor: C.surface, borderColor: C.border }]}>
        <View style={styles.menuRow}>
          <View style={[styles.menuIconWrap, { backgroundColor: C.accentDim, borderColor: C.accent + '30' }]}>
            <Ionicons name={theme === 'dark' ? 'moon' : 'sunny'} size={16} color={C.accent} />
          </View>
          <View style={styles.menuText}>
            <Text style={[styles.menuLabel, { color: C.textMuted }]}>Theme</Text>
            <Text style={[styles.menuValue, { color: C.text }]}>{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</Text>
          </View>
          <TouchableOpacity onPress={toggleTheme} style={[styles.themeToggleBtn, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]} activeOpacity={0.7}>
            <Ionicons name={theme === 'dark' ? 'sunny-outline' : 'moon-outline'} size={14} color={C.accent} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Account */}
      <Text style={[styles.sectionTitle, { color: C.textSub }]}>Account</Text>
      <View style={[styles.menuCard, { backgroundColor: C.surface, borderColor: C.border }]}>
        {[
          { icon: 'person-outline', label: 'Display Name', value: displayName, editable: true },
          { icon: 'mail-outline',   label: 'Email',        value: email,        editable: false },
        ].map((item, i, arr) => (
          <View key={item.label}>
            {item.editable ? (
              <TouchableOpacity style={styles.menuRow} onPress={onEditProfile} activeOpacity={0.7}>
                <View style={[styles.menuIconWrap, { backgroundColor: C.accentDim, borderColor: C.accent + '30' }]}>
                  <Ionicons name={item.icon as any} size={16} color={C.accent} />
                </View>
                <View style={styles.menuText}>
                  <Text style={[styles.menuLabel, { color: C.textMuted }]}>{item.label}</Text>
                  <Text style={[styles.menuValue, { color: C.text }]} numberOfLines={1}>{item.value}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={C.textMuted} />
              </TouchableOpacity>
            ) : (
              <View style={styles.menuRow}>
                <View style={[styles.menuIconWrap, { backgroundColor: C.accentDim, borderColor: C.accent + '30' }]}>
                  <Ionicons name={item.icon as any} size={16} color={C.accent} />
                </View>
                <View style={styles.menuText}>
                  <Text style={[styles.menuLabel, { color: C.textMuted }]}>{item.label}</Text>
                  <Text style={[styles.menuValue, { color: C.text }]} numberOfLines={1}>{item.value}</Text>
                </View>
                <Ionicons name="lock-closed-outline" size={14} color={C.textMuted} />
              </View>
            )}
            {i < arr.length - 1 && <View style={[styles.menuDivider, { backgroundColor: C.border }]} />}
          </View>
        ))}
      </View>

      {/* App Info */}
      <Text style={[styles.sectionTitle, { color: C.textSub }]}>App Info</Text>
      <View style={[styles.menuCard, { backgroundColor: C.surface, borderColor: C.border }]}>
        {[
          { icon: 'cart-outline',           label: 'CartLens',   value: 'v1.0.0'              },
          { icon: 'shield-outline',         label: 'Powered by', value: 'Supabase + ML Kit'   },
          { icon: 'phone-portrait-outline', label: 'Platform',   value: 'Expo / React Native' },
        ].map((item, i, arr) => (
          <View key={item.label}>
            <View style={styles.menuRow}>
              <View style={[styles.menuIconWrap, { backgroundColor: C.accentDim, borderColor: C.accent + '30' }]}>
                <Ionicons name={item.icon as any} size={16} color={C.accent} />
              </View>
              <View style={styles.menuText}>
                <Text style={[styles.menuLabel, { color: C.textMuted }]}>{item.label}</Text>
                <Text style={[styles.menuValue, { color: C.text }]}>{item.value}</Text>
              </View>
            </View>
            {i < arr.length - 1 && <View style={[styles.menuDivider, { backgroundColor: C.border }]} />}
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
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const { theme, toggleTheme } = useThemeStore();
  const C = getTheme(theme === 'dark');

  const [activeTab, setActiveTab] = useState<Tab>(() =>
    tabParam === 'profile' ? 'profile' : 'home'
  );
  const [stats, setStats] = useState<Stats>({ budget: 0, totalTrips: 0, totalSpentAllTime: 0 });
  const [weekDays, setWeekDays] = useState<DayBar[]>([]);
  const [topItems, setTopItems] = useState<TopItem[]>([]);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Edit profile modal state
  const [editVisible, setEditVisible] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftAvatarUri, setDraftAvatarUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => {
    if (tabParam === 'profile') setActiveTab('profile');
    else if (!tabParam) setActiveTab('home');
    loadData();
  }, [tabParam]));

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
      setAvatarUrl(user?.user_metadata?.avatar_url ?? null);

      const budget = parseFloat(sessionStore.getBudget() || '0') || 0;

      let totalTrips = 0;
      let totalSpentAllTime = 0;

      if (user) {
        // ── All-time stats ──────────────────────────────────────────────────
        const { data: sessions } = await supabase
          .from('sessions')
          .select('total, date')
          .eq('user_id', user.id)
          .order('date', { ascending: false });

        if (sessions && sessions.length > 0) {
          totalTrips = sessions.length;
          totalSpentAllTime = sessions.reduce((s: number, r: any) => s + (r.total ?? 0), 0);
        }

        // ── 7-day bar chart ─────────────────────────────────────────────────
        const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const today = new Date();
        const days: DayBar[] = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(today);
          d.setDate(today.getDate() - (6 - i));
          return {
            label: DAY_LABELS[d.getDay()],
            date: d.toISOString().slice(0, 10),
            total: 0,
          };
        });

        const sevenDaysAgo = days[0].date;
        const { data: recentSessions } = await supabase
          .from('sessions')
          .select('total, date')
          .eq('user_id', user.id)
          .gte('date', sevenDaysAgo);

        if (recentSessions) {
          for (const sess of recentSessions) {
            const sessDate = (sess.date as string).slice(0, 10);
            const bar = days.find((d) => d.date === sessDate);
            if (bar) bar.total += sess.total ?? 0;
          }
        }
        setWeekDays(days);

        // ── Top items this month ────────────────────────────────────────────
        const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString();
        const { data: monthSessions } = await supabase
          .from('sessions')
          .select('id')
          .eq('user_id', user.id)
          .gte('date', monthStart);

        if (monthSessions && monthSessions.length > 0) {
          const sessionIds = monthSessions.map((s: any) => s.id);
          const { data: itemRows } = await supabase
            .from('session_items')
            .select('name, price, quantity')
            .in('session_id', sessionIds);

          if (itemRows) {
            const map = new Map<string, { total: number; count: number }>();
            for (const row of itemRows) {
              const key = (row.name as string).trim().toLowerCase();
              const display = (row.name as string).trim();
              const existing = map.get(key);
              if (existing) {
                existing.total += row.price ?? 0;
                existing.count += row.quantity ?? 1;
              } else {
                map.set(key, { total: row.price ?? 0, count: row.quantity ?? 1 });
              }
            }
            // Re-map with original casing from first occurrence
            const nameMap = new Map<string, string>();
            for (const row of itemRows) {
              const key = (row.name as string).trim().toLowerCase();
              if (!nameMap.has(key)) nameMap.set(key, (row.name as string).trim());
            }
            const ranked: TopItem[] = Array.from(map.entries())
              .map(([key, val]) => ({ name: nameMap.get(key) ?? key, ...val }))
              .sort((a, b) => b.total - a.total)
              .slice(0, 5);
            setTopItems(ranked);
          }
        } else {
          setTopItems([]);
        }
      }

      setStats({ budget, totalTrips, totalSpentAllTime });
    } catch (e) {
      console.error('Dashboard load error:', e);
    } finally {
      setLoading(false);
    }
  };

  const openEditProfile = () => {
    setDraftName(displayName);
    setDraftAvatarUri(null);
    setEditVisible(true);
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow photo library access to change your profile picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setDraftAvatarUri(result.assets[0].uri);
    }
  };

  const handleSaveProfile = async () => {
    const name = draftName.trim();
    if (!name) { Alert.alert('Invalid Name', 'Display name cannot be empty.'); return; }
    setSaving(true);
    try {
      const { data: { session: authSession } } = await supabase.auth.getSession();
      const user = authSession?.user;
      if (!user) throw new Error('Not authenticated');

      let newAvatarUrl = avatarUrl;

      // Upload new photo if selected
      if (draftAvatarUri) {
        const ext = draftAvatarUri.split('.').pop() ?? 'jpg';
        const fileName = `${user.id}/avatar.${ext}`;
        const response = await fetch(draftAvatarUri);
        const blob = await response.blob();
        const arrayBuffer = await new Response(blob).arrayBuffer();
        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(fileName, arrayBuffer, { contentType: `image/${ext}`, upsert: true });
        if (uploadError) throw uploadError;
        const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(fileName);
        // Bust cache with timestamp
        newAvatarUrl = `${urlData.publicUrl}?t=${Date.now()}`;
      }

      // Update Supabase auth user_metadata
      const { error: updateError } = await supabase.auth.updateUser({
        data: { display_name: name, avatar_url: newAvatarUrl },
      });
      if (updateError) throw updateError;

      // Update local state
      setDisplayName(name);
      setAvatarUrl(newAvatarUrl);
      sessionStore.setDisplayName(name);
      setEditVisible(false);
    } catch (e: any) {
      Alert.alert('Save Failed', e?.message ?? 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  const handleTabChange = (tab: Tab) => {
    if (tab === 'cart') {
      router.push('/cart' as any);
      return;
    }
    if (tab === 'history') {
      router.push('/history' as any);
      return;
    }
    if (tab === 'chat') {
      router.push('/chat' as any);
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
      <SafeAreaView style={[styles.safeArea, { backgroundColor: C.bg }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={C.accent} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: C.bg }]} edges={['top']}>
      {/* Top Header */}
      <View style={[styles.header, { borderBottomColor: C.border }]}>
        <View style={styles.headerLogo}>
          <Ionicons name="cart" size={20} color={C.accent} />
          <Text style={[styles.headerLogoText, { color: C.text }]}>CartLens</Text>
        </View>
        <TouchableOpacity style={[styles.scanFab, { backgroundColor: C.accent }]} onPress={() => router.push('/camera' as any)}>
          <Ionicons name="scan-outline" size={18} color="#120D07" />
          <Text style={styles.scanFabText}>Scan</Text>
        </TouchableOpacity>
      </View>

      {/* Tab Content */}
      {activeTab === 'home' && (
        <HomeTab stats={stats} displayName={displayName} avatarUrl={avatarUrl} weekDays={weekDays} topItems={topItems} onNavigate={handleTabChange} C={C} />
      )}
      {activeTab === 'profile' && (
        <ProfileTab displayName={displayName} email={email} avatarUrl={avatarUrl} stats={stats} onLogout={handleLogout} onEditProfile={openEditProfile} theme={theme} toggleTheme={toggleTheme} C={C} />
      )}

      {/* Bottom Nav */}
      <BottomNav active={activeTab} onChange={handleTabChange} C={C} />

      {/* Edit Profile Modal */}
      <Modal visible={editVisible} transparent animationType="slide" onRequestClose={() => setEditVisible(false)}>
        <TouchableOpacity style={[styles.modalBackdrop, { backgroundColor: 'rgba(0,0,0,0.5)' }]} activeOpacity={1} onPress={() => setEditVisible(false)} />
        <View style={[styles.editSheet, { backgroundColor: C.surface, borderColor: C.border }]}>
          <View style={[styles.editSheetHandle, { backgroundColor: C.border }]} />
          <Text style={[styles.editSheetTitle, { color: C.text }]}>Edit Profile</Text>

          {/* Avatar picker */}
          <TouchableOpacity style={styles.editAvatarPicker} onPress={pickImage} activeOpacity={0.85}>
            {draftAvatarUri || avatarUrl ? (
              <Image source={{ uri: draftAvatarUri ?? avatarUrl! }} style={styles.editAvatarImg} />
            ) : (
              <View style={[styles.editAvatarPlaceholder, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
                <Text style={[styles.profileAvatarText, { color: C.accent }]}>
                  {(draftName || displayName || 'S')[0].toUpperCase()}
                </Text>
              </View>
            )}
            <View style={[styles.editAvatarBadge, { backgroundColor: C.accent }]}>
              <Ionicons name="camera" size={14} color="#120D07" />
            </View>
          </TouchableOpacity>
          <Text style={[styles.editAvatarHint, { color: C.textMuted }]}>Tap to change photo</Text>

          {/* Name input */}
          <Text style={[styles.editFieldLabel, { color: C.textSub }]}>Display Name</Text>
          <TextInput
            style={[styles.editInput, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight, color: C.text }]}
            value={draftName}
            onChangeText={setDraftName}
            placeholder="Your name"
            placeholderTextColor={C.textMuted}
            autoCapitalize="words"
            returnKeyType="done"
          />

          {/* Save button */}
          <TouchableOpacity
            style={[styles.editSaveBtn, { backgroundColor: C.accent }, saving && { opacity: 0.7 }]}
            onPress={handleSaveProfile}
            activeOpacity={0.85}
            disabled={saving}
          >
            {saving
              ? <ActivityIndicator color="#120D07" />
              : <><Ionicons name="checkmark" size={18} color="#120D07" /><Text style={styles.editSaveBtnText}>Save Changes</Text></>
            }
          </TouchableOpacity>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerLogo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerLogoText: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  scanFab: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10,
  },
  scanFabText: { fontSize: 14, fontWeight: '700', color: '#120D07' },

  tabContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },

  greetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 },
  greetSub: { fontSize: 15, marginBottom: 4 },
  greetName: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  avatarCircle: { width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: 56, height: 56, borderRadius: 28 },
  avatarText: { fontSize: 24, fontWeight: '800' },

  budgetCard: { borderRadius: 22, padding: 22, borderWidth: 1, marginBottom: 18 },
  budgetCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 },
  budgetCardLabel: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 },
  budgetCardAmount: { fontSize: 36, fontWeight: '800', letterSpacing: -1 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusPillText: { fontSize: 12, fontWeight: '700' },
  progressTrack: { height: 10, borderRadius: 999, overflow: 'hidden', marginBottom: 12 },
  progressFill: { height: '100%', borderRadius: 999 },
  budgetFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  budgetFooterText: { fontSize: 13 },
  viewCartBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, borderRadius: 12, paddingVertical: 11, marginTop: 14,
  },
  viewCartBtnText: { fontSize: 14, fontWeight: '700', color: '#120D07' },
  setBudgetRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  setBudgetText: { fontSize: 14, fontWeight: '600' },

  statsRow: { flexDirection: 'row', gap: 14, marginBottom: 22 },
  statCard: { flex: 1, borderRadius: 16, padding: 20, borderWidth: 1 },
  statCardValue: { fontSize: 20, fontWeight: '800', marginBottom: 6 },
  statCardLabel: { fontSize: 12, fontWeight: '600' },

  sectionTitle: { fontSize: 14, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 14 },

  // Weekly chart
  chartCard: { borderRadius: 18, padding: 18, borderWidth: 1, marginBottom: 18 },
  chartBars: { flexDirection: 'row', alignItems: 'flex-end', height: 130, gap: 6 },
  chartBarCol: { flex: 1, alignItems: 'center', gap: 5 },
  chartBarValue: { fontSize: 9, fontWeight: '600', textAlign: 'center', minHeight: 13 },
  chartBarTrack: { flex: 1, width: '100%', borderRadius: 6, overflow: 'hidden', justifyContent: 'flex-end' },
  chartBarFill: { width: '100%', borderRadius: 6 },
  chartBarLabel: { fontSize: 11, textAlign: 'center' },

  // Top items
  topItemsCard: { borderRadius: 18, padding: 18, borderWidth: 1, marginBottom: 18 },
  topItemsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  topItemsSeeAll: { fontSize: 13, fontWeight: '700' },
  topItemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  topItemRank: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  topItemRankText: { fontSize: 13, fontWeight: '800' },
  topItemInfo: { flex: 1 },
  topItemNameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  topItemName: { fontSize: 14, fontWeight: '600', flex: 1, marginRight: 8 },
  topItemTotal: { fontSize: 14, fontWeight: '800', flexShrink: 0 },
  topItemBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topItemBarTrack: { flex: 1, height: 5, borderRadius: 999, overflow: 'hidden' },
  topItemBarFill: { height: '100%', borderRadius: 999 },
  topItemCount: { fontSize: 12, fontWeight: '600', flexShrink: 0 },

  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 28 },
  actionCard: { width: '47.5%', borderRadius: 16, padding: 16, borderWidth: 1 },
  actionCardAccent: { borderWidth: 1 },
  actionIconWrap: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 12, borderWidth: 1 },
  actionIconWrapAccent: { backgroundColor: 'rgba(0,0,0,0.15)', borderColor: 'rgba(0,0,0,0.1)' },
  actionLabel: { fontSize: 14, fontWeight: '700', marginBottom: 3 },
  actionLabelAccent: { color: '#120D07' },
  actionSub: { fontSize: 11 },
  actionSubAccent: { color: '#120D0799' },

  featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, borderRadius: 14, padding: 16, borderWidth: 1, marginBottom: 10 },
  featureIconWrap: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, flexShrink: 0 },
  featureText: { flex: 1 },
  featureTitle: { fontSize: 14, fontWeight: '700', marginBottom: 4 },
  featureDesc: { fontSize: 12, lineHeight: 18 },

  profileHero: { alignItems: 'center', paddingTop: 8, paddingBottom: 8, marginBottom: 16 },
  profileAvatarWrap: { position: 'relative', marginBottom: 16 },
  profileAvatar: { width: 100, height: 100, borderRadius: 50, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  profileAvatarText: { fontSize: 42, fontWeight: '800' },
  editAvatarBadge: { position: 'absolute', bottom: 2, right: 2, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  profileName: { fontSize: 26, fontWeight: '800', marginBottom: 6 },
  profileEmail: { fontSize: 14, marginBottom: 12 },
  profileBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1 },
  profileBadgeText: { fontSize: 12, fontWeight: '700' },

  profileStatsRow: { flexDirection: 'row', borderRadius: 18, borderWidth: 1, padding: 20, marginBottom: 20 },
  profileStat: { flex: 1, alignItems: 'center' },
  profileStatValue: { fontSize: 16, fontWeight: '800', marginBottom: 5 },
  profileStatLabel: { fontSize: 12, fontWeight: '600' },
  profileStatDivider: { width: 1, marginHorizontal: 8 },

  menuCard: { borderRadius: 18, borderWidth: 1, marginBottom: 28, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', padding: 18, gap: 14 },
  menuIconWrap: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  menuText: { flex: 1 },
  menuLabel: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 },
  menuValue: { fontSize: 15, fontWeight: '500' },
  menuDivider: { height: 1, marginLeft: 70 },

  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#EF444415', borderRadius: 16, paddingVertical: 18, borderWidth: 1, borderColor: '#EF444430', marginBottom: 8 },
  logoutBtnText: { fontSize: 16, fontWeight: '700', color: '#EF4444' },
  themeToggleBtn: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },

  // Edit profile modal
  modalBackdrop: { flex: 1 },
  editSheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, padding: 24, paddingBottom: 40 },
  editSheetHandle: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 20 },
  editSheetTitle: { fontSize: 20, fontWeight: '800', marginBottom: 24, textAlign: 'center' },
  editAvatarPicker: { alignSelf: 'center', position: 'relative', marginBottom: 8 },
  editAvatarImg: { width: 100, height: 100, borderRadius: 50 },
  editAvatarPlaceholder: { width: 100, height: 100, borderRadius: 50, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  editAvatarHint: { fontSize: 13, textAlign: 'center', marginBottom: 24 },
  editFieldLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
  editInput: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 15, fontSize: 16, marginBottom: 24 },
  editSaveBtn: { borderRadius: 16, paddingVertical: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  editSaveBtnText: { fontSize: 16, fontWeight: '700', color: '#120D07' },
});