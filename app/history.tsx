import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
    ActivityIndicator, Alert,
    FlatList, StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomNav } from '../lib/bottomnav';
import { supabase } from '../lib/supabase';
import { getTheme } from '../lib/theme';
import { useThemeStore } from '../lib/themeStore';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface HistoryItem {
  id: string;
  name: string;
  unit_price: number;
  quantity: number;
  price: number;
}

export interface HistorySession {
  id: string;
  date: string;
  items: HistoryItem[];
  total: number;
  budget: number;
}

// ─── Supabase helpers ─────────────────────────────────────────────────────────

export async function saveSession(session: Omit<HistorySession, 'id'>) {
  const { data: { session: authSession } } = await supabase.auth.getSession();
  const user = authSession?.user;
  if (!user) throw new Error('Not authenticated');

  const { data: sessionRow, error: sessionErr } = await supabase
    .from('sessions')
    .insert({ user_id: user.id, date: session.date, total: session.total, budget: session.budget })
    .select()
    .single();

  if (sessionErr) throw sessionErr;

  const itemRows = session.items.map((item) => ({
    session_id: sessionRow.id,
    name: item.name,
    unit_price: item.unit_price,
    quantity: item.quantity,
    price: item.price,
  }));

  const { error: itemsErr } = await supabase.from('session_items').insert(itemRows);
  if (itemsErr) throw itemsErr;
}

async function fetchSessions(): Promise<HistorySession[]> {
  const { data: sessions, error } = await supabase
    .from('sessions')
    .select(`*, session_items(*)`)
    .order('date', { ascending: false });

  if (error) throw error;

  return (sessions ?? []).map((s: any) => ({
    id: s.id,
    date: s.date,
    total: s.total,
    budget: s.budget,
    items: (s.session_items ?? []).map((i: any) => ({
      id: i.id,
      name: i.name,
      unit_price: i.unit_price,
      quantity: i.quantity,
      price: i.price,
    })),
  }));
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const formatPeso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-PH', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });

// ─── Session Card ─────────────────────────────────────────────────────────────

function SessionCard({ session, index, C }: { session: HistorySession; index: number; C: ReturnType<typeof getTheme> }) {
  const [expanded, setExpanded] = useState(index === 0);
  const overBudget = session.budget > 0 && session.total > session.budget;
  const ratio = session.budget > 0 ? Math.min(session.total / session.budget, 1) : 0;
  const barColor = ratio >= 1 ? '#EF4444' : ratio >= 0.8 ? '#F59E0B' : '#F97316';

  return (
    <View style={[s.sessionCard, { backgroundColor: C.surface, borderColor: C.border }]}>
      <TouchableOpacity
        style={s.sessionHeader}
        onPress={() => setExpanded((v) => !v)}
        activeOpacity={0.8}
      >
        <View style={[s.sessionIconWrap, { backgroundColor: C.accentDim }]}>
          <Ionicons name="receipt-outline" size={20} color={C.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.sessionDate, { color: C.text }]}>{formatDate(session.date)}</Text>
          <Text style={[s.sessionTime, { color: C.textSub }]}>
            {formatTime(session.date)} · {session.items.length} item{session.items.length !== 1 ? 's' : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={[s.sessionTotal, { color: C.accent }, overBudget && { color: '#EF4444' }]}>
            {formatPeso(session.total)}
          </Text>
          {overBudget && (
            <View style={s.overBudgetBadge}>
              <Text style={s.overBudgetText}>Over Budget</Text>
            </View>
          )}
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={C.textMuted}
          style={{ marginLeft: 8 }}
        />
      </TouchableOpacity>

      {session.budget > 0 && (
        <View style={s.miniBarWrap}>
          <View style={[s.miniBarOuter, { backgroundColor: C.surfaceAlt }]}>
            <View style={[s.miniBarFill, { width: `${Math.round(ratio * 100)}%` as any, backgroundColor: barColor }]} />
          </View>
          <Text style={[s.miniBarLabel, { color: C.textMuted }]}>Budget: {formatPeso(session.budget)}</Text>
        </View>
      )}

      {expanded && (
        <View style={[s.itemsList, { borderTopColor: C.border }]}>
          <View style={[s.itemsHeader, { backgroundColor: C.surfaceAlt }]}>
            <Text style={[s.itemsCol, { color: C.textMuted }]}>Item</Text>
            <Text style={[s.itemsColRight, { color: C.textMuted }]}>Qty</Text>
            <Text style={[s.itemsColRight, { color: C.textMuted }]}>Unit</Text>
            <Text style={[s.itemsColRight, { color: C.textMuted }]}>Total</Text>
          </View>
          {session.items.map((item, i) => (
            <View key={item.id} style={[s.itemRow, i % 2 === 0 && { backgroundColor: '#00000008' }]}>
              <Text style={[s.itemName, { color: C.text }]} numberOfLines={1}>{item.name}</Text>
              <Text style={[s.itemQty, { color: C.textSub }]}>{item.quantity}</Text>
              <Text style={[s.itemUnit, { color: C.textSub }]}>{formatPeso(item.unit_price)}</Text>
              <Text style={[s.itemTotal, { color: C.accent }]}>{formatPeso(item.price)}</Text>
            </View>
          ))}
          <View style={[s.summaryRow, { borderTopColor: C.border, backgroundColor: C.surfaceAlt }]}>
            <Text style={[s.summaryLabel, { color: C.textSub }]}>Total</Text>
            <Text style={[s.summaryValue, { color: C.accent }]}>{formatPeso(session.total)}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

// ─── Main Screen ─────────────────────────────────────────────────────────────

export default function HistoryScreen() {
  const router = useRouter();
  const { theme } = useThemeStore();
  const C = getTheme(theme === 'dark');

  const [sessions, setSessions] = useState<HistorySession[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    fetchSessions()
      .then(setSessions)
      .catch((e) => Alert.alert('Error', e.message))
      .finally(() => setLoading(false));
  }, []));

  const handleClearHistory = () => {
    Alert.alert('Clear History', 'Delete ALL your shopping history from the server? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete All', style: 'destructive',
        onPress: async () => {
          const { data: { session: authSession } } = await supabase.auth.getSession();
          const user = authSession?.user;
          if (!user) return;
          await supabase.from('sessions').delete().eq('user_id', user.id);
          setSessions([]);
        },
      },
    ]);
  };

  const totalSpent = sessions.reduce((acc, sess) => acc + sess.total, 0);
  const totalTrips = sessions.length;

  return (
    <SafeAreaView style={[s.safeArea, { backgroundColor: C.bg }]} edges={['top']}>
      {/* Header */}
      <View style={[s.header, { borderBottomColor: C.border }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[s.backBtn, { backgroundColor: C.surface, borderColor: C.border }]}
        >
          <Ionicons name="arrow-back" size={22} color={C.text} />
        </TouchableOpacity>
        <Text style={[s.headerTitle, { color: C.text }]}>Purchase History</Text>
        {sessions.length > 0
          ? <TouchableOpacity onPress={handleClearHistory}><Text style={s.clearText}>Clear</Text></TouchableOpacity>
          : <View style={{ width: 40 }} />
        }
      </View>

      {/* Stats Banner */}
      {sessions.length > 0 && (
        <View style={[s.statsBanner, { backgroundColor: C.surface, borderColor: C.border }]}>
          <View style={s.statItem}>
            <Text style={[s.statValue, { color: C.accent }]}>{totalTrips}</Text>
            <Text style={[s.statLabel, { color: C.textMuted }]}>Trips</Text>
          </View>
          <View style={[s.statDivider, { backgroundColor: C.border }]} />
          <View style={s.statItem}>
            <Text style={[s.statValue, { color: C.accent }]}>{formatPeso(totalSpent)}</Text>
            <Text style={[s.statLabel, { color: C.textMuted }]}>Total Spent</Text>
          </View>
          <View style={[s.statDivider, { backgroundColor: C.border }]} />
          <View style={s.statItem}>
            <Text style={[s.statValue, { color: C.accent }]}>
              {formatPeso(totalTrips > 0 ? totalSpent / totalTrips : 0)}
            </Text>
            <Text style={[s.statLabel, { color: C.textMuted }]}>Avg / Trip</Text>
          </View>
        </View>
      )}

      {loading ? (
        <View style={s.centerState}>
          <ActivityIndicator color={C.accent} size="large" />
        </View>
      ) : sessions.length === 0 ? (
        <View style={s.centerState}>
          <Ionicons name="receipt-outline" size={56} color={C.border} />
          <Text style={[s.emptyTitle, { color: C.textMuted }]}>No History Yet</Text>
          <Text style={[s.emptySubtitle, { color: C.textMuted }]}>
            Complete a shopping trip by tapping{'\n'}"Save Session" in the cart.
          </Text>
        </View>
      ) : (
        <FlatList
          data={sessions}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => <SessionCard session={item} index={index} C={C} />}
          contentContainerStyle={s.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      <BottomNav
        active="history"
        onChange={(tab) => {
          if (tab === 'home') router.replace('/dashboard' as any);
          if (tab === 'cart') router.replace('/cart' as any);
          if (tab === 'chat') router.replace('/chat' as any);
          if (tab === 'profile') router.replace('/dashboard?tab=profile' as any);
        }}
        C={C}
      />
    </SafeAreaView>
  );
}

// ─── Styles (layout only — no colors) ────────────────────────────────────────

const s = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14, borderBottomWidth: 1,
  },
  backBtn: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  clearText: { fontSize: 14, fontWeight: '600', color: '#EF4444' },

  statsBanner: { flexDirection: 'row', marginHorizontal: 20, marginTop: 18, marginBottom: 18, borderRadius: 18, borderWidth: 1, padding: 20 },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 17, fontWeight: '800', marginBottom: 4 },
  statLabel: { fontSize: 12, fontWeight: '600' },
  statDivider: { width: 1, marginHorizontal: 8 },

  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingBottom: 60 },
  emptyTitle: { fontSize: 20, fontWeight: '700', marginTop: 8 },
  emptySubtitle: { fontSize: 14, textAlign: 'center', lineHeight: 22 },

  listContent: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 120, gap: 14 },

  sessionCard: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  sessionHeader: { flexDirection: 'row', alignItems: 'center', padding: 18, gap: 14 },
  sessionIconWrap: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sessionDate: { fontSize: 15, fontWeight: '700' },
  sessionTime: { fontSize: 13, marginTop: 3 },
  sessionTotal: { fontSize: 18, fontWeight: '800' },
  overBudgetBadge: { backgroundColor: '#EF444422', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3 },
  overBudgetText: { fontSize: 11, fontWeight: '700', color: '#EF4444' },

  miniBarWrap: { paddingHorizontal: 18, paddingBottom: 14, gap: 7 },
  miniBarOuter: { height: 5, borderRadius: 999, overflow: 'hidden' },
  miniBarFill: { height: '100%', borderRadius: 999 },
  miniBarLabel: { fontSize: 12 },

  itemsList: { borderTopWidth: 1 },
  itemsHeader: { flexDirection: 'row', paddingHorizontal: 18, paddingVertical: 10 },
  itemsCol: { flex: 2, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  itemsColRight: { flex: 1, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', textAlign: 'right', letterSpacing: 0.5 },
  itemRow: { flexDirection: 'row', paddingHorizontal: 18, paddingVertical: 12, alignItems: 'center' },
  itemName: { flex: 2, fontSize: 14, fontWeight: '500' },
  itemQty: { flex: 1, fontSize: 14, textAlign: 'right' },
  itemUnit: { flex: 1, fontSize: 14, textAlign: 'right' },
  itemTotal: { flex: 1, fontSize: 14, fontWeight: '700', textAlign: 'right' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 14, borderTopWidth: 1 },
  summaryLabel: { fontSize: 14, fontWeight: '700' },
  summaryValue: { fontSize: 16, fontWeight: '800' },
});
