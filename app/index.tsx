import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  Alert,
  Animated,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

// ─── Types ───────────────────────────────────────────────────────────────────

interface CartItem {
  id: string;
  name: string;
  price: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const formatPeso = (amount: number): string =>
  `₱${amount.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const generateId = (): string =>
  `${Date.now()}-${Math.floor(Math.random() * 1000)}`;

// ─── Budget Meter ─────────────────────────────────────────────────────────────

interface BudgetMeterProps {
  total: number;
  budget: number;
}

function BudgetMeter({ total, budget }: BudgetMeterProps) {
  const ratio = budget > 0 ? Math.min(total / budget, 1) : 0;
  const percentage = Math.round(ratio * 100);
  const barColor = ratio >= 1 ? '#EF4444' : ratio >= 0.8 ? '#F59E0B' : '#10B981';
  const statusLabel = ratio >= 1 ? 'Over Budget!' : ratio >= 0.8 ? 'Almost Full' : 'On Track';

  return (
    <View style={styles.meterContainer}>
      <View style={styles.meterHeader}>
        <Text style={styles.meterLabel}>Budget Usage</Text>
        <View style={[styles.statusBadge, { backgroundColor: barColor + '22', borderColor: barColor }]}>
          <Text style={[styles.statusText, { color: barColor }]}>{statusLabel}</Text>
        </View>
      </View>
      <View style={styles.trackOuter}>
        <View style={[styles.trackFill, { width: `${percentage}%` as any, backgroundColor: barColor }]} />
      </View>
      <View style={styles.meterFooter}>
        <Text style={styles.meterSub}>{formatPeso(total)} spent</Text>
        <Text style={styles.meterSub}>{formatPeso(Math.max(budget - total, 0))} left</Text>
      </View>
    </View>
  );
}

// ─── Cart Item Row ────────────────────────────────────────────────────────────

interface CartItemRowProps {
  item: CartItem;
  index: number;
  onDelete: (id: string) => void;
  onEditPrice: (id: string, newPrice: number) => void;
  onEditName: (id: string, newName: string) => void;
}

function CartItemRow({ item, index, onDelete, onEditPrice, onEditName }: CartItemRowProps) {
  const [editingField, setEditingField] = useState<'name' | 'price' | null>(null);
  const [draft, setDraft] = useState('');
  const nameInputRef = useRef<TextInput>(null);
  const priceInputRef = useRef<TextInput>(null);

  const startEditName = () => {
    setDraft(item.name);
    setEditingField('name');
    setTimeout(() => nameInputRef.current?.focus(), 50);
  };

  const startEditPrice = () => {
    setDraft(item.price.toString());
    setEditingField('price');
    setTimeout(() => priceInputRef.current?.focus(), 50);
  };

  const commitNameEdit = () => {
    if (draft.trim()) onEditName(item.id, draft.trim());
    setEditingField(null);
  };

  const commitPriceEdit = () => {
    const parsed = parseFloat(draft);
    if (!draft || isNaN(parsed) || parsed <= 0) {
      setEditingField(null);
      return;
    }
    onEditPrice(item.id, parsed);
    setEditingField(null);
  };

  const cancelEdit = () => setEditingField(null);

  return (
    <View style={styles.itemRow}>
      {/* Index badge */}
      <View style={styles.itemIndex}>
        <Text style={styles.itemIndexText}>{index + 1}</Text>
      </View>

      {/* Name — tap to edit */}
      <View style={styles.itemDetails}>
        {editingField === 'name' ? (
          <View style={styles.inlineNameWrapper}>
            <TextInput
              ref={nameInputRef}
              style={styles.inlineNameInput}
              value={draft}
              onChangeText={setDraft}
              returnKeyType="done"
              onSubmitEditing={commitNameEdit}
              onBlur={commitNameEdit}
              selectTextOnFocus
              maxLength={40}
            />
            <TouchableOpacity
              onPress={cancelEdit}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            >
              <Ionicons name="close-circle" size={15} color="#6B7280" />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity onPress={startEditName} style={styles.nameEditBtn}>
            <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
            <Ionicons name="pencil" size={11} color="#9CA3AF88" style={{ marginLeft: 4 }} />
          </TouchableOpacity>
        )}
      </View>

      {/* Price — tap to edit */}
      {editingField === 'price' ? (
        <View style={styles.inlineEditWrapper}>
          <Text style={styles.pesoPrefixInline}>₱</Text>
          <TextInput
            ref={priceInputRef}
            style={styles.inlineEditInput}
            value={draft}
            onChangeText={setDraft}
            keyboardType="decimal-pad"
            returnKeyType="done"
            onSubmitEditing={commitPriceEdit}
            onBlur={commitPriceEdit}
            selectTextOnFocus
          />
          <TouchableOpacity
            onPress={cancelEdit}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          >
            <Ionicons name="close-circle" size={16} color="#6B7280" />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          onPress={startEditPrice}
          style={styles.priceEditBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }}
        >
          <Text style={styles.itemPrice}>{formatPeso(item.price)}</Text>
          <Ionicons name="pencil" size={11} color="#10B98188" style={{ marginLeft: 3 }} />
        </TouchableOpacity>
      )}

      {/* Delete */}
      <TouchableOpacity
        onPress={() => onDelete(item.id)}
        style={styles.deleteBtn}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Ionicons name="trash-outline" size={16} color="#6B7280" />
      </TouchableOpacity>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function CartScreen() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [itemName, setItemName] = useState<string>('');
  const [itemPrice, setItemPrice] = useState<string>('');
  const [budget, setBudget] = useState<string>('');
  const [budgetSet, setBudgetSet] = useState<boolean>(false);
  const [budgetInput, setBudgetInput] = useState<string>('');

  const priceRef = useRef<TextInput>(null);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const router = useRouter();

  const total = items.reduce((sum, item) => sum + item.price, 0);
  const budgetNum = parseFloat(budget) || 0;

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
    if (!budgetInput || isNaN(val) || val <= 0) { shake(); return; }
    setBudget(budgetInput);
    setBudgetSet(true);
    Keyboard.dismiss();
  };

  const handleChangeBudget = () => {
    setBudgetSet(false);
    setBudgetInput(budget);
  };

  const handleAddItem = () => {
    const price = parseFloat(itemPrice);
    if (!itemName.trim()) {
      shake();
      Alert.alert('Missing Name', 'Please enter a product name.');
      return;
    }
    if (!itemPrice || isNaN(price) || price <= 0) {
      shake();
      Alert.alert('Invalid Price', 'Please enter a valid price.');
      return;
    }

    const newTotal = total + price;
    const newItem: CartItem = { id: generateId(), name: itemName.trim(), price };

    setItems((prev) => [newItem, ...prev]);
    setItemName('');
    setItemPrice('');
    Keyboard.dismiss();

    if (budgetSet && budgetNum > 0 && newTotal > budgetNum) {
      Alert.alert(
        '⚠️ Over Budget!',
        `Your cart total is ${formatPeso(newTotal)}, which exceeds your budget of ${formatPeso(budgetNum)} by ${formatPeso(newTotal - budgetNum)}.`,
        [{ text: 'Got it', style: 'default' }]
      );
    } else if (budgetSet && budgetNum > 0 && newTotal / budgetNum >= 0.8) {
      Alert.alert(
        '🟡 Almost at Limit',
        `You've used ${Math.round((newTotal / budgetNum) * 100)}% of your budget. Only ${formatPeso(budgetNum - newTotal)} remaining.`,
        [{ text: 'OK', style: 'default' }]
      );
    }
  };

  const handleDeleteItem = (id: string) =>
    setItems((prev) => prev.filter((item) => item.id !== id));

  const handleEditPrice = (id: string, newPrice: number) =>
    setItems((prev) => prev.map((item) => item.id === id ? { ...item, price: newPrice } : item));

  const handleEditName = (id: string, newName: string) =>
    setItems((prev) => prev.map((item) => item.id === id ? { ...item, name: newName } : item));

  const handleClearAll = () => {
    Alert.alert('Clear Cart', 'Remove all items from your cart?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => setItems([]) },
    ]);
  };

  // ── Budget Setup Screen ──
  if (!budgetSet) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.budgetSetupContainer}
        >
          <View style={styles.logoArea}>
            <View style={styles.logoIcon}>
              <Ionicons name="cart" size={36} color="#10B981" />
            </View>
            <Text style={styles.logoTitle}>CartLens</Text>
            <Text style={styles.logoSub}>Your smart shopping companion</Text>
          </View>

          <Animated.View style={[styles.budgetCard, { transform: [{ translateX: shakeAnim }] }]}>
            <Text style={styles.budgetCardTitle}>Set Your Budget</Text>
            <Text style={styles.budgetCardSub}>
              Enter your spending limit before you start shopping.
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

          <Text style={styles.budgetSkipNote}>
            Budget helps CartLens alert you before overspending.
          </Text>
        {/* Camera FAB */}
      <TouchableOpacity style={styles.cameraFab} onPress={() => router.push('/camera')} activeOpacity={0.85}>
        <Ionicons name="camera" size={26} color="#0A0F1E" />
      </TouchableOpacity>
      </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ── Main Cart Screen ──
  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>CartLens</Text>
            <Text style={styles.headerSub}>
              {items.length} item{items.length !== 1 ? 's' : ''} in cart
            </Text>
          </View>
          <TouchableOpacity onPress={handleChangeBudget} style={styles.budgetPill}>
            <Ionicons name="wallet-outline" size={13} color="#10B981" />
            <Text style={styles.budgetPillText}>{formatPeso(budgetNum)}</Text>
            <Ionicons name="pencil-outline" size={11} color="#6B7280" />
          </TouchableOpacity>
        </View>

        {/* Total Banner */}
        <View style={styles.totalBanner}>
          <Text style={styles.totalLabel}>Cart Total</Text>
          <Text style={[
            styles.totalAmount,
            budgetNum > 0 && total > budgetNum && { color: '#EF4444' },
          ]}>
            {formatPeso(total)}
          </Text>
        </View>

        {/* Budget Meter */}
        {budgetNum > 0 && <BudgetMeter total={total} budget={budgetNum} />}

        {/* Add Item Form */}
        <Animated.View style={[styles.addForm, { transform: [{ translateX: shakeAnim }] }]}>
          <Text style={styles.formTitle}>Add Item</Text>
          <View style={styles.formRow}>
            <TextInput
              style={[styles.textInput, { flex: 1, marginRight: 8 }]}
              value={itemName}
              onChangeText={setItemName}
              placeholder="Product name"
              placeholderTextColor="#374151"
              returnKeyType="next"
              onSubmitEditing={() => priceRef.current?.focus()}
              blurOnSubmit={false}
            />
            <View style={styles.priceInputWrapper}>
              <Text style={styles.pesoPrefixSmall}>₱</Text>
              <TextInput
                ref={priceRef}
                style={styles.priceInput}
                value={itemPrice}
                onChangeText={setItemPrice}
                placeholder="0.00"
                placeholderTextColor="#374151"
                keyboardType="decimal-pad"
                returnKeyType="done"
                onSubmitEditing={handleAddItem}
              />
            </View>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={handleAddItem} activeOpacity={0.85}>
            <Ionicons name="add-circle-outline" size={20} color="#0A0F1E" />
            <Text style={styles.addBtnText}>Add Item</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* List Header */}
        <View style={styles.listHeader}>
          <View>
            <Text style={styles.listTitle}>Items</Text>
            {items.length > 0 && (
              <Text style={styles.editHint}>Tap name or price to edit</Text>
            )}
          </View>
          {items.length > 0 && (
            <TouchableOpacity onPress={handleClearAll}>
              <Text style={styles.clearText}>Clear All</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Items */}
        {items.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="basket-outline" size={48} color="#1F2937" />
            <Text style={styles.emptyTitle}>Your cart is empty</Text>
            <Text style={styles.emptySubtitle}>Add items using the form above</Text>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            renderItem={({ item, index }) => (
              <CartItemRow
                item={item}
                index={index}
                onDelete={handleDeleteItem}
                onEditPrice={handleEditPrice}
                onEditName={handleEditName}
              />
            )}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          />
        )}
      {/* Camera FAB */}
      <TouchableOpacity style={styles.cameraFab} onPress={() => router.push('/camera')} activeOpacity={0.85}>
        <Ionicons name="camera" size={26} color="#0A0F1E" />
      </TouchableOpacity>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const COLORS = {
  bg: '#0A0F1E',
  surface: '#111827',
  surfaceAlt: '#1A2235',
  border: '#1F2937',
  borderLight: '#243047',
  accent: '#10B981',
  accentDim: '#10B98120',
  text: '#F9FAFB',
  textSub: '#9CA3AF',
  textMuted: '#4B5563',
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },

  // ── Budget Setup ──
  budgetSetupContainer: { flex: 1, paddingHorizontal: 24, justifyContent: 'center' },
  logoArea: { alignItems: 'center', marginBottom: 40 },
  logoIcon: {
    width: 80, height: 80, borderRadius: 24,
    backgroundColor: COLORS.accentDim,
    borderWidth: 1, borderColor: COLORS.accent + '40',
    alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  logoTitle: { fontSize: 32, fontWeight: '800', color: COLORS.text, letterSpacing: -0.5 },
  logoSub: { fontSize: 14, color: COLORS.textSub, marginTop: 4 },
  budgetCard: {
    backgroundColor: COLORS.surface, borderRadius: 20,
    padding: 24, borderWidth: 1, borderColor: COLORS.border,
  },
  budgetCardTitle: { fontSize: 20, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  budgetCardSub: { fontSize: 13, color: COLORS.textSub, marginBottom: 24, lineHeight: 18 },
  pesoInputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.borderLight,
    paddingHorizontal: 16, marginBottom: 16,
  },
  pesoSign: { fontSize: 22, fontWeight: '700', color: COLORS.accent, marginRight: 8 },
  pesoInput: { flex: 1, fontSize: 28, fontWeight: '600', color: COLORS.text, paddingVertical: 16 },
  primaryBtn: {
    backgroundColor: COLORS.accent, borderRadius: 14, paddingVertical: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: '#0A0F1E' },
  budgetSkipNote: { textAlign: 'center', fontSize: 12, color: COLORS.textMuted, marginTop: 20, lineHeight: 18 },

  // ── Header ──
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
  },
  headerTitle: { fontSize: 26, fontWeight: '800', color: COLORS.text, letterSpacing: -0.5 },
  headerSub: { fontSize: 12, color: COLORS.textSub, marginTop: 2 },
  budgetPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7,
  },
  budgetPillText: { fontSize: 13, fontWeight: '600', color: COLORS.text },

  // ── Total Banner ──
  totalBanner: {
    marginHorizontal: 20, backgroundColor: COLORS.surface, borderRadius: 16,
    paddingHorizontal: 20, paddingVertical: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  totalLabel: {
    fontSize: 11, fontWeight: '600', color: COLORS.textSub,
    textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4,
  },
  totalAmount: { fontSize: 36, fontWeight: '800', color: COLORS.accent, letterSpacing: -1 },

  // ── Budget Meter ──
  meterContainer: {
    marginHorizontal: 20, marginBottom: 12,
    backgroundColor: COLORS.surface, borderRadius: 14,
    padding: 14, borderWidth: 1, borderColor: COLORS.border,
  },
  meterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  meterLabel: { fontSize: 12, fontWeight: '600', color: COLORS.textSub, textTransform: 'uppercase', letterSpacing: 0.8 },
  statusBadge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  statusText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  trackOuter: { height: 8, backgroundColor: COLORS.surfaceAlt, borderRadius: 999, overflow: 'hidden', marginBottom: 8 },
  trackFill: { height: '100%', borderRadius: 999 },
  meterFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  meterSub: { fontSize: 11, color: COLORS.textSub },

  // ── Add Form ──
  addForm: {
    marginHorizontal: 20, backgroundColor: COLORS.surface,
    borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border, marginBottom: 16,
  },
  formTitle: {
    fontSize: 13, fontWeight: '700', color: COLORS.textSub,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10,
  },
  formRow: { flexDirection: 'row', marginBottom: 10 },
  textInput: {
    backgroundColor: COLORS.surfaceAlt, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.borderLight,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.text,
  },
  priceInputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.borderLight, paddingLeft: 10, width: 110,
  },
  pesoPrefixSmall: { fontSize: 16, fontWeight: '700', color: COLORS.accent },
  priceInput: { flex: 1, fontSize: 15, fontWeight: '600', color: COLORS.text, paddingVertical: 12, paddingHorizontal: 6 },
  addBtn: {
    backgroundColor: COLORS.accent, borderRadius: 12, paddingVertical: 13,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  addBtnText: { fontSize: 15, fontWeight: '700', color: '#0A0F1E' },

  // ── List ──
  listHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-start', paddingHorizontal: 20, marginBottom: 8,
  },
  listTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textSub, textTransform: 'uppercase', letterSpacing: 0.8 },
  editHint: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  clearText: { fontSize: 13, color: '#EF4444', fontWeight: '600' },
  listContent: { paddingHorizontal: 20, paddingBottom: 32, gap: 8 },

  // ── Item Row ──
  itemRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surface, borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 14,
    borderWidth: 1, borderColor: COLORS.border, gap: 10,
  },
  itemIndex: {
    width: 24, height: 24, borderRadius: 8,
    backgroundColor: COLORS.accentDim, alignItems: 'center', justifyContent: 'center',
  },
  itemIndexText: { fontSize: 11, fontWeight: '700', color: COLORS.accent },
  itemDetails: { flex: 1 },

  // Name tap-to-edit
  nameEditBtn: { flexDirection: 'row', alignItems: 'center' },
  itemName: { fontSize: 14, fontWeight: '600', color: COLORS.text, flexShrink: 1 },
  inlineNameWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt, borderRadius: 8,
    borderWidth: 1, borderColor: '#9CA3AF',
    paddingHorizontal: 8, paddingVertical: 4, gap: 4,
  },
  inlineNameInput: {
    fontSize: 14, fontWeight: '600', color: COLORS.text,
    flex: 1, paddingVertical: 0,
  },

  // Price tap-to-edit
  priceEditBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.accentDim, borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 4,
    borderWidth: 1, borderColor: COLORS.accent + '30',
  },
  itemPrice: { fontSize: 13, fontWeight: '700', color: COLORS.accent },
  inlineEditWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt, borderRadius: 8,
    borderWidth: 1, borderColor: COLORS.accent,
    paddingLeft: 6, paddingRight: 6, minWidth: 100,
  },
  pesoPrefixInline: { fontSize: 13, fontWeight: '700', color: COLORS.accent, marginRight: 2 },
  inlineEditInput: {
    fontSize: 13, fontWeight: '700', color: COLORS.text,
    paddingVertical: 5, minWidth: 60, maxWidth: 80,
  },

  deleteBtn: { padding: 4 },

  // ── Empty State ──
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 60, gap: 10 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textMuted, marginTop: 8 },
  emptySubtitle: { fontSize: 13, color: COLORS.textMuted },

  // Camera FAB
  cameraFab: {
    position: 'absolute',
    bottom: 28,
    right: 24,
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
});