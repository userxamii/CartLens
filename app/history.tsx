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
import { supabase } from '../lib/supabase';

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
  // Get session from stored token — more reliable than getUser() on mobile
  const { data: { session: authSession } } = await supabase.auth.getSession();
  const user = authSession?.user;
  if (!user) throw new Error('Not authenticated');

  // Insert session row
  const { data: sessionRow, error: sessionErr } = await supabase
    .from('sessions')
    .insert({ user_id: user.id, date: session.date, total: session.total, budget: session.budget })
    .select()
    .single();

  if (sessionErr) throw sessionErr;

  // Insert all items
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

function SessionCard({ session, index }: { session: HistorySession; index: number }) {
  const [expanded, setExpanded] = useState(index === 0);
  const overBudget = session.budget > 0 && session.total > session.budget;
  const ratio = session.budget > 0 ? Math.min(session.total / session.budget, 1) : 0;
  const barColor = ratio >= 1 ? '#EF4444' : ratio >= 0.8 ? '#F59E0B' : '#10B981';

  return (
    <View style={styles.sessionCard}>
      <TouchableOpacity style={styles.sessionHeader} onPress={() => setExpanded((v) => !v)} activeOpacity={0.8}>
        <View style={styles.sessionIconWrap}>
          <Ionicons name="receipt-outline" size={20} color="#10B981" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sessionDate}>{formatDate(session.date)}</Text>
          <Text style={styles.sessionTime}>{formatTime(session.date)} · {session.items.length} item{session.items.length !== 1 ? 's' : ''}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={[styles.sessionTotal, overBudget && { color: '#EF4444' }]}>{formatPeso(session.total)}</Text>
          {overBudget && (
            <View style={styles.overBudgetBadge}>
              <Text style={styles.overBudgetText}>Over Budget</Text>
            </View>
          )}
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color="#6B7280" style={{ marginLeft: 8 }} />
      </TouchableOpacity>

      {session.budget > 0 && (
        <View style={styles.miniBarWrap}>
          <View style={styles.miniBarOuter}>
            <View style={[styles.miniBarFill, { width: `${Math.round(ratio * 100)}%` as any, backgroundColor: barColor }]} />
          </View>
          <Text style={styles.miniBarLabel}>Budget: {formatPeso(session.budget)}</Text>
        </View>
      )}

      {expanded && (
        <View style={styles.itemsList}>
          <View style={styles.itemsHeader}>
            <Text style={styles.itemsCol}>Item</Text>
            <Text style={styles.itemsColRight}>Qty</Text>
            <Text style={styles.itemsColRight}>Unit</Text>
            <Text style={styles.itemsColRight}>Total</Text>
          </View>
          {session.items.map((item, i) => (
            <View key={item.id} style={[styles.itemRow, i % 2 === 0 && styles.itemRowAlt]}>
              <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.itemQty}>{item.quantity}</Text>
              <Text style={styles.itemUnit}>{formatPeso(item.unit_price)}</Text>
              <Text style={styles.itemTotal}>{formatPeso(item.price)}</Text>
            </View>
          ))}
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total</Text>
            <Text style={styles.summaryValue}>{formatPeso(session.total)}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

// ─── Main Screen ─────────────────────────────────────────────────────────────

export default function HistoryScreen() {
  const router = useRouter();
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

  const totalSpent = sessions.reduce((s, sess) => s + sess.total, 0);
  const totalTrips = sessions.length;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#F9FAFB" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Purchase History</Text>
        {sessions.length > 0
          ? <TouchableOpacity onPress={handleClearHistory}><Text style={styles.clearText}>Clear</Text></TouchableOpacity>
          : <View style={{ width: 40 }} />
        }
      </View>

      {sessions.length > 0 && (
        <View style={styles.statsBanner}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{totalTrips}</Text>
            <Text style={styles.statLabel}>Trips</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{formatPeso(totalSpent)}</Text>
            <Text style={styles.statLabel}>Total Spent</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{formatPeso(totalTrips > 0 ? totalSpent / totalTrips : 0)}</Text>
            <Text style={styles.statLabel}>Avg / Trip</Text>
          </View>
        </View>
      )}

      {loading ? (
        <View style={styles.centerState}><ActivityIndicator color="#10B981" size="large" /></View>
      ) : sessions.length === 0 ? (
        <View style={styles.centerState}>
          <Ionicons name="receipt-outline" size={56} color="#1F2937" />
          <Text style={styles.emptyTitle}>No History Yet</Text>
          <Text style={styles.emptySubtitle}>Complete a shopping trip by tapping{'\n'}"Save Session" in the cart.</Text>
        </View>
      ) : (
        <FlatList
          data={sessions}
          keyExtractor={(s) => s.id}
          renderItem={({ item, index }) => <SessionCard session={item} index={index} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const C = {
  bg: '#0A0F1E', surface: '#111827', surfaceAlt: '#1A2235',
  border: '#1F2937', accent: '#10B981', accentDim: '#10B98120',
  text: '#F9FAFB', textSub: '#9CA3AF', textMuted: '#4B5563',
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  backBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.border },
  headerTitle: { fontSize: 18, fontWeight: '800', color: C.text },
  clearText: { fontSize: 13, fontWeight: '600', color: '#EF4444' },
  statsBanner: { flexDirection: 'row', marginHorizontal: 20, marginBottom: 16, backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 16 },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 15, fontWeight: '800', color: C.accent, marginBottom: 2 },
  statLabel: { fontSize: 11, color: C.textMuted, fontWeight: '600' },
  statDivider: { width: 1, backgroundColor: C.border, marginHorizontal: 8 },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingBottom: 60 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: C.textMuted, marginTop: 8 },
  emptySubtitle: { fontSize: 13, color: C.textMuted, textAlign: 'center', lineHeight: 20 },
  listContent: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  sessionCard: { backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  sessionHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  sessionIconWrap: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center' },
  sessionDate: { fontSize: 14, fontWeight: '700', color: C.text },
  sessionTime: { fontSize: 12, color: C.textSub, marginTop: 2 },
  sessionTotal: { fontSize: 16, fontWeight: '800', color: C.accent },
  overBudgetBadge: { backgroundColor: '#EF444422', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  overBudgetText: { fontSize: 10, fontWeight: '700', color: '#EF4444' },
  miniBarWrap: { paddingHorizontal: 16, paddingBottom: 12, gap: 6 },
  miniBarOuter: { height: 4, backgroundColor: C.surfaceAlt, borderRadius: 999, overflow: 'hidden' },
  miniBarFill: { height: '100%', borderRadius: 999 },
  miniBarLabel: { fontSize: 11, color: C.textMuted },
  itemsList: { borderTopWidth: 1, borderTopColor: C.border },
  itemsHeader: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 8, backgroundColor: C.surfaceAlt },
  itemsCol: { flex: 2, fontSize: 11, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  itemsColRight: { flex: 1, fontSize: 11, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', textAlign: 'right', letterSpacing: 0.5 },
  itemRow: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center' },
  itemRowAlt: { backgroundColor: '#ffffff05' },
  itemName: { flex: 2, fontSize: 13, color: C.text, fontWeight: '500' },
  itemQty: { flex: 1, fontSize: 13, color: C.textSub, textAlign: 'right' },
  itemUnit: { flex: 1, fontSize: 13, color: C.textSub, textAlign: 'right' },
  itemTotal: { flex: 1, fontSize: 13, color: C.accent, fontWeight: '700', textAlign: 'right' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.surfaceAlt },
  summaryLabel: { fontSize: 13, fontWeight: '700', color: C.textSub },
  summaryValue: { fontSize: 15, fontWeight: '800', color: C.accent },
});