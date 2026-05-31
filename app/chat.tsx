import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomNav } from '../lib/bottomnav';
import { createShoppingChat, type TripContext, type UserContext } from '../lib/gemini';
import { sessionStore } from '../lib/sessionStore';
import { supabase } from '../lib/supabase';
import { getTheme } from '../lib/theme';
import { useThemeStore } from '../lib/themeStore';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Message {
  id: string;
  role: 'user' | 'ai';
  text: string;
}

// ─── Bubble ───────────────────────────────────────────────────────────────────

function Bubble({ msg, C }: { msg: Message; C: ReturnType<typeof getTheme> }) {
  const isUser = msg.role === 'user';
  return (
    <View style={[s.bubble, isUser
      ? [s.bubbleUser, { backgroundColor: C.accent + '22', borderColor: C.accent + '55' }]
      : [s.bubbleAi,   { backgroundColor: C.surface,       borderColor: C.border }],
    ]}>
      {!isUser && (
        <View style={[s.aiAvatar, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
          <Ionicons name="sparkles" size={12} color={C.accent} />
        </View>
      )}
      <Text style={[s.bubbleText, { color: isUser ? C.accent : C.text }]}>{msg.text}</Text>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function ChatScreen() {
  const router = useRouter();
  const { theme } = useThemeStore();
  const C = getTheme(theme === 'dark');

  const [messages, setMessages] = useState<Message[]>(
    () => sessionStore.getChatMessages() as Message[]
  );
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [displayName, setDisplayName] = useState('');

  // Wrapper that keeps sessionStore in sync
  const persistMessages = useCallback((updater: (prev: Message[]) => Message[]) => {
    setMessages(prev => {
      const next = updater(prev);
      sessionStore.setChatMessages(next);
      return next;
    });
  }, []);

  const chatRef = useRef<ReturnType<typeof createShoppingChat> | null>(null);
  const listRef = useRef<FlatList>(null);

  // Track cart items so we can invalidate the chat when they change
  const cartItemsRef = useRef(sessionStore.getCartItems());

  // ── Build context from live app data ────────────────────────────────────────
  const buildContext = useCallback(async (): Promise<UserContext> => {
    const items = sessionStore.getCartItems();
    const budgetStr = sessionStore.getBudget();
    const budget = parseFloat(budgetStr) || 0;
    const cartTotal = items.reduce((s, i) => s + i.price, 0);

    let recentTrips: TripContext[] = [];
    try {
      const { data: { session: authSession } } = await supabase.auth.getSession();
      const user = authSession?.user;
      if (user) {
        const { data: sessions } = await supabase
          .from('sessions')
          .select('date, total, budget, session_items(name, quantity, unit_price)')
          .eq('user_id', user.id)
          .order('date', { ascending: false })
          .limit(5);

        if (sessions) {
          recentTrips = sessions.map((s: any) => ({
            date: s.date,
            total: s.total,
            budget: s.budget,
            items: (s.session_items ?? []).map((i: any) => ({
              name: i.name,
              qty: i.quantity,
              unitPrice: i.unit_price,
            })),
          }));
        }
      }
    } catch (_) { /* non-fatal — proceed without history */ }

    return {
      name: displayName || sessionStore.getDisplayName() || 'Shopper',
      cart: items.map(i => ({ name: i.name, qty: i.quantity, unitPrice: i.unitPrice, total: i.price })),
      cartTotal,
      budget,
      budgetLeft: budget - cartTotal,
      recentTrips,
    };
  }, [displayName]);

  // ── Invalidate chat when cart changes ───────────────────────────────────────
  useEffect(() => {
    const interval = setInterval(() => {
      const current = sessionStore.getCartItems();
      const prev = cartItemsRef.current;
      const changed =
        current.length !== prev.length ||
        current.reduce((s, i) => s + i.price, 0) !== prev.reduce((s, i) => s + i.price, 0);
      if (changed) {
        chatRef.current = null;
        cartItemsRef.current = current;
      }
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // ── Load display name on focus ───────────────────────────────────────────────
  useFocusEffect(useCallback(() => {
    const cached = sessionStore.getDisplayName();
    if (cached) { setDisplayName(cached); return; }
    supabase.auth.getSession().then(({ data: { session } }) => {
      const name = session?.user?.user_metadata?.display_name
        ?? session?.user?.email?.split('@')[0] ?? '';
      setDisplayName(name);
    });
  }, []));

  // ── Send message ─────────────────────────────────────────────────────────────
  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const userText = input.trim();
    setInput('');

    const userMsg: Message = { id: Date.now().toString(), role: 'user', text: userText };
    persistMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      // Lazily create (or recreate) the chat with fresh context
      if (!chatRef.current) {
        const ctx = await buildContext();
        chatRef.current = createShoppingChat(ctx);
      }

      const result = await chatRef.current.sendMessage(userText);
      const raw = result.response.text().trim();

      // Check for add_item action
      try {
        const parsed = JSON.parse(raw);
        if (parsed.action === 'add_item' && parsed.name) {
          const unitPrice = parseFloat(parsed.unitPrice) || 0;
          const qty = parseInt(parsed.qty, 10) || 1;
          const existing = sessionStore.getCartItems();
          const newItem = {
            id: `${Date.now()}-${Math.random()}`,
            name: String(parsed.name).trim(),
            unitPrice,
            quantity: qty,
            price: unitPrice * qty,
          };
          sessionStore.setCartItems([newItem, ...existing]);
          chatRef.current = null; // context is now stale
          cartItemsRef.current = sessionStore.getCartItems();

          persistMessages(prev => [...prev, {
            id: Date.now().toString(), role: 'ai',
            text: `Added ${newItem.name} ×${qty} @ ₱${unitPrice.toFixed(2)} to your cart!`,
          }]);
          return;
        }
      } catch (_) { /* not JSON */ }

      persistMessages(prev => [...prev, { id: Date.now().toString(), role: 'ai', text: raw }]);
    } catch (err: any) {
      console.error('[ChatScreen] Gemini error:', err?.message ?? err);
      const msg: string = err?.message ?? '';
      const isKeyError = msg.includes('API_KEY') || msg.includes('API key');
      const isQuota = msg.includes('429') || msg.includes('quota') || msg.includes('RESOURCE_EXHAUSTED');
      const isModel = msg.includes('404') || msg.includes('not found');
      persistMessages(prev => [...prev, {
        id: Date.now().toString(), role: 'ai',
        text: isKeyError
          ? "The Gemini API key isn't configured. Add EXPO_PUBLIC_GEMINI_KEY to your .env file and restart the dev server."
          : isQuota
          ? "You've hit the Gemini free-tier limit. Wait a minute and try again, or check your quota at ai.google.dev."
          : isModel
          ? "Model not available on this API key. Try a different Gemini model or check your Google AI Studio project."
          : "Sorry, I couldn't reach the assistant. Check your connection and try again.",
      }]);
    } finally {
      setLoading(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  return (
    <SafeAreaView style={[s.safeArea, { backgroundColor: C.bg }]} edges={['top']}>
      {/* Header */}
      <View style={[s.header, { borderBottomColor: C.border }]}>
        <View style={s.headerLeft}>
          <View style={[s.headerAvatar, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
            <Ionicons name="sparkles" size={16} color={C.accent} />
          </View>
          <View>
            <Text style={[s.headerTitle, { color: C.text }]}>CartLens AI</Text>
            <Text style={[s.headerSub, { color: C.textMuted }]}>Powered by Gemini</Text>
          </View>
        </View>
        <TouchableOpacity
          style={[s.clearBtn, { backgroundColor: C.surface, borderColor: C.border }]}
          onPress={() => {
            chatRef.current = null;
            sessionStore.clearChatMessages();
            setMessages(sessionStore.getChatMessages() as Message[]);
          }}
          activeOpacity={0.7}
        >
          <Ionicons name="refresh-outline" size={16} color={C.textMuted} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={0}
      >
        {/* Messages */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={m => m.id}
          renderItem={({ item }) => <Bubble msg={item} C={C} />}
          contentContainerStyle={s.listContent}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListFooterComponent={loading ? (
            <View style={[s.bubble, s.bubbleAi, { backgroundColor: C.surface, borderColor: C.border }]}>
              <View style={[s.aiAvatar, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
                <Ionicons name="sparkles" size={12} color={C.accent} />
              </View>
              <ActivityIndicator size="small" color={C.accent} style={{ marginLeft: 4 }} />
            </View>
          ) : null}
        />

        {/* Suggestion chips — only shown when no conversation yet */}
        {messages.length === 1 && (
          <View style={s.chipsRow}>
            {[
              "What's in my cart?",
              "Am I over budget?",
              "What did I spend last week?",
              "What's my most bought item?",
            ].map(chip => (
              <TouchableOpacity
                key={chip}
                style={[s.chip, { backgroundColor: C.surface, borderColor: C.border }]}
                onPress={() => { setInput(chip); }}
                activeOpacity={0.75}
              >
                <Text style={[s.chipText, { color: C.textSub }]}>{chip}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Input bar */}
        <View style={[s.inputRow, { backgroundColor: C.surface, borderTopColor: C.border }]}>
          <TextInput
            style={[s.input, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight, color: C.text }]}
            value={input}
            onChangeText={setInput}
            placeholder="Ask anything about your cart…"
            placeholderTextColor={C.textMuted}
            returnKeyType="send"
            onSubmitEditing={sendMessage}
            blurOnSubmit={false}
            multiline
          />
          <TouchableOpacity
            style={[s.sendBtn, { backgroundColor: input.trim() ? C.accent : C.surfaceAlt, borderColor: C.border }]}
            onPress={sendMessage}
            activeOpacity={0.85}
            disabled={!input.trim() || loading}
          >
            <Ionicons name="arrow-up" size={18} color={input.trim() ? '#120D07' : C.textMuted} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <BottomNav
        active="chat"
        onChange={(tab) => {
          if (tab === 'home') router.replace('/dashboard' as any);
          if (tab === 'cart') router.replace('/cart' as any);
          if (tab === 'history') router.replace('/history' as any);
          if (tab === 'profile') router.replace('/dashboard?tab=profile' as any);
        }}
        C={C}
      />
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safeArea: { flex: 1 },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerAvatar: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  headerSub: { fontSize: 12, marginTop: 2 },
  clearBtn: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },

  listContent: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 10, gap: 12 },

  bubble: {
    maxWidth: '84%', paddingHorizontal: 16, paddingVertical: 12,
    borderRadius: 18, borderWidth: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 10,
  },
  bubbleUser: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bubbleAi:   { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 15, lineHeight: 22, flex: 1 },
  aiAvatar: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center', borderWidth: 1, flexShrink: 0, marginTop: 1 },

  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, paddingHorizontal: 16, paddingBottom: 12 },
  chip: { borderRadius: 22, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1 },
  chipText: { fontSize: 13, fontWeight: '500' },

  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1 },
  input: { flex: 1, borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, maxHeight: 110 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
