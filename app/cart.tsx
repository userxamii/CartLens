import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
  Alert, Animated,
  FlatList,
  Keyboard, KeyboardAvoidingView, Modal, Platform,
  StyleSheet,
  Text, TextInput, TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomNav } from '../lib/bottomnav';
import { sessionStore } from '../lib/sessionStore';
import { supabase } from '../lib/supabase';
import { saveSession } from './history';

// ─── Types ───────────────────────────────────────────────────────────────────

interface CartItem {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  price: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const formatPeso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const generateId = () => `${Date.now()}-${Math.floor(Math.random() * 1000)}`;

// ─── Budget Meter ─────────────────────────────────────────────────────────────

function BudgetMeter({ total, budget }: { total: number; budget: number }) {
  const ratio = budget > 0 ? Math.min(total / budget, 1) : 0;
  const pct = Math.round(ratio * 100);
  const barColor = ratio >= 1 ? '#EF4444' : ratio >= 0.8 ? '#F59E0B' : '#10B981';
  const label = ratio >= 1 ? 'Over Budget!' : ratio >= 0.8 ? 'Almost Full' : 'On Track';

  return (
    <View style={styles.meterContainer}>
      <View style={styles.meterHeader}>
        <Text style={styles.meterLabel}>Budget Usage</Text>
        <View style={[styles.statusBadge, { backgroundColor: barColor + '22', borderColor: barColor }]}>
          <Text style={[styles.statusText, { color: barColor }]}>{label}</Text>
        </View>
      </View>
      <View style={styles.trackOuter}>
        <View style={[styles.trackFill, { width: `${pct}%` as any, backgroundColor: barColor }]} />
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
  onEditPress: (item: CartItem) => void;
}

function CartItemRow({ item, index, onDelete, onEditPress }: CartItemRowProps) {
  return (
    <View style={styles.itemRow}>
      <View style={styles.itemIndex}>
        <Text style={styles.itemIndexText}>{index + 1}</Text>
      </View>

      <View style={styles.itemDetails}>
        <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
        <View style={styles.itemMeta}>
          <Text style={styles.metaText}>×{item.quantity}</Text>
          <Text style={styles.metaSep}>@</Text>
          <Text style={styles.metaText}>{formatPeso(item.unitPrice)}</Text>
        </View>
      </View>

      <Text style={styles.itemPrice}>{formatPeso(item.price)}</Text>

      <TouchableOpacity
        onPress={() => onEditPress(item)}
        style={styles.editBtn}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Ionicons name="pencil" size={16} color="#10B981" />
      </TouchableOpacity>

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

// ─── Edit Modal ───────────────────────────────────────────────────────────────

interface EditModalProps {
  item: CartItem | null;
  onClose: () => void;
  onSave: (id: string, updates: { name: string; unitPrice: number; quantity: number }) => void;
}

function EditModal({ item, onClose, onSave }: EditModalProps) {
  const [draftName, setDraftName] = useState(item?.name ?? '');
  const [draftPrice, setDraftPrice] = useState(item?.unitPrice.toString() ?? '');
  const [draftQty, setDraftQty] = useState(item?.quantity.toString() ?? '');

  const draftPriceNum = parseFloat(draftPrice) || 0;
  const draftQtyNum = parseInt(draftQty, 10) || 0;
  const draftLineTotal = draftPriceNum * draftQtyNum;

  const handleSave = () => {
    const name = draftName.trim();
    const price = parseFloat(draftPrice);
    const qty = parseInt(draftQty, 10);

    if (!name) { Alert.alert('Invalid Name', 'Product name cannot be empty.'); return; }
    if (isNaN(price) || price <= 0) { Alert.alert('Invalid Price', 'Please enter a valid price.'); return; }
    if (isNaN(qty) || qty < 1) { Alert.alert('Invalid Quantity', 'Quantity must be at least 1.'); return; }

    onSave(item!.id, { name, unitPrice: price, quantity: qty });
  };

  return (
    <Modal visible={!!item} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Edit Item</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color="#F9FAFB" />
            </TouchableOpacity>
          </View>

          <View style={styles.modalBody}>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Product Name</Text>
              <TextInput
                style={styles.modalInput}
                value={draftName}
                onChangeText={setDraftName}
                placeholder="Product name"
                placeholderTextColor="#374151"
                maxLength={40}
                autoFocus
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Unit Price</Text>
              <View style={styles.priceFieldWrapper}>
                <Text style={styles.pesoPrefix}>₱</Text>
                <TextInput
                  style={[styles.modalInput, { flex: 1, borderWidth: 0 }]}
                  value={draftPrice}
                  onChangeText={setDraftPrice}
                  placeholder="0.00"
                  placeholderTextColor="#374151"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Quantity</Text>
              <TextInput
                style={styles.modalInput}
                value={draftQty}
                onChangeText={setDraftQty}
                placeholder="1"
                placeholderTextColor="#374151"
                keyboardType="number-pad"
              />
            </View>

            {draftPriceNum > 0 && draftQtyNum > 0 && (
              <View style={styles.lineTotalPreview}>
                <Text style={styles.modalLineTotalLabel}>Line Total</Text>
                <Text style={styles.lineTotalHighlight}>{formatPeso(draftLineTotal)}</Text>
              </View>
            )}
          </View>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.modalCancelBtn} onPress={onClose} activeOpacity={0.85}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSave} activeOpacity={0.85}>
              <Ionicons name="checkmark" size={16} color="#0A0F1E" />
              <Text style={styles.modalSaveText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function CartScreen() {
  const params = useLocalSearchParams<{ confirmedPrice?: string; confirmedName?: string }>();

  const [items, setItems] = useState<CartItem[]>([]);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [budget, setBudget] = useState('');
  const [budgetSet, setBudgetSet] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [userName, setUserName] = useState('');
  const [editingItem, setEditingItem] = useState<CartItem | null>(null);

  const priceRef = useRef<TextInput>(null);
  const qtyRef = useRef<TextInput>(null);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const router = useRouter();

  const total = items.reduce((s, i) => s + i.price, 0);
  const budgetNum = parseFloat(budget) || 0;
  const unitPriceNum = parseFloat(itemPrice) || 0;
  const qtyNum = parseInt(itemQty, 10) || 1;
  const lineTotal = unitPriceNum * qtyNum;

  useFocusEffect(useCallback(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const email = session?.user?.email ?? '';
      setUserName(email.split('@')[0] ?? '');
    });
    const savedBudget = sessionStore.getBudget();
    if (savedBudget) {
      setBudget(savedBudget);
      setBudgetSet(true);
    }
  }, []));

  React.useEffect(() => {
    const price = parseFloat(params.confirmedPrice ?? '');
    const name = (params.confirmedName ?? '').trim();
    if (!name || isNaN(price) || price <= 0) return;

    const newItem: CartItem = { id: generateId(), name, unitPrice: price, quantity: 1, price };
    setItems((prev) => {
      const newTotal = prev.reduce((s, i) => s + i.price, 0) + price;
      checkBudgetAlert(newTotal, name);
      return [newItem, ...prev];
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.confirmedPrice, params.confirmedName]);

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const checkBudgetAlert = (newTotal: number, name?: string) => {
    if (!budgetSet || budgetNum <= 0) return;
    if (newTotal > budgetNum) {
      Alert.alert('⚠️ Over Budget!',
        name
          ? `Adding "${name}" puts you over budget by ${formatPeso(newTotal - budgetNum)}.`
          : `Cart total ${formatPeso(newTotal)} exceeds budget of ${formatPeso(budgetNum)}.`
      );
    } else if (newTotal / budgetNum >= 0.8) {
      Alert.alert('🟡 Almost at Limit',
        `You've used ${Math.round((newTotal / budgetNum) * 100)}% of your budget.`
      );
    }
  };

  const handleSetBudget = () => {
    const val = parseFloat(budgetInput);
    if (!budgetInput || isNaN(val) || val <= 0) { shake(); return; }
    setBudget(budgetInput);
    setBudgetSet(true);
    sessionStore.setBudget(budgetInput);
    Keyboard.dismiss();
  };

  const handleAddItem = () => {
    const uPrice = parseFloat(itemPrice);
    const qty = parseInt(itemQty, 10);

    if (!itemName.trim()) { shake(); Alert.alert('Missing Name', 'Please enter a product name.'); return; }
    if (!itemPrice || isNaN(uPrice) || uPrice <= 0) { shake(); Alert.alert('Invalid Price', 'Please enter a valid unit price.'); return; }
    if (!itemQty || isNaN(qty) || qty < 1) { shake(); Alert.alert('Invalid Quantity', 'Quantity must be at least 1.'); return; }

    const linePrice = uPrice * qty;
    const newItem: CartItem = { id: generateId(), name: itemName.trim(), unitPrice: uPrice, quantity: qty, price: linePrice };
    const newTotal = total + linePrice;

    setItems((prev) => [newItem, ...prev]);
    checkBudgetAlert(newTotal, itemName.trim());
    setItemName('');
    setItemPrice('');
    setItemQty('1');
    Keyboard.dismiss();
  };

  const handleDeleteItem = (id: string) => setItems((p) => p.filter((i) => i.id !== id));

  const handleSaveEdit = (id: string, updates: { name: string; unitPrice: number; quantity: number }) => {
    setItems((p) => p.map((i) => {
      if (i.id !== id) return i;
      return { ...i, ...updates, price: updates.unitPrice * updates.quantity };
    }));
    setEditingItem(null);
  };

  const handleSaveSession = () => {
    if (items.length === 0) { Alert.alert('Empty Cart', 'Add items before saving a session.'); return; }
    Alert.alert(
      'Save Session',
      `Save this shopping trip (${items.length} items, ${formatPeso(total)}) to history?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save & Clear', style: 'default',
          onPress: async () => {
            await saveSession({
              date: new Date().toISOString(),
              items: items.map((item) => ({
                id: item.id, name: item.name,
                unit_price: item.unitPrice, quantity: item.quantity, price: item.price,
              })),
              total, budget: budgetNum,
            });
            setItems([]);
            Alert.alert('Saved!', 'Session saved to your purchase history.');
          },
        },
      ]
    );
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

  // ── Budget Setup Screen ──────────────────────────────────────────────────────
  if (!budgetSet) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.budgetSetupContainer}
        >
          <View style={styles.stepRow}>
            <View style={styles.stepDone}><Ionicons name="checkmark" size={12} color="#0A0F1E" /></View>
            <View style={styles.stepLine} />
            <View style={styles.stepActive}><Text style={styles.stepActiveText}>2</Text></View>
            <View style={styles.stepLineInactive} />
            <View style={styles.stepInactive}><Text style={styles.stepInactiveText}>3</Text></View>
          </View>
          <View style={styles.stepLabels}>
            <Text style={styles.stepLabelDone}>Signed In</Text>
            <Text style={styles.stepLabelActive}>Set Budget</Text>
            <Text style={styles.stepLabelInactive}>Shop</Text>
          </View>

          <View style={styles.logoArea}>
            <View style={styles.logoIcon}>
              <Ionicons name="wallet" size={36} color="#10B981" />
            </View>
            <Text style={styles.logoTitle}>{userName ? `Hi, ${userName}! 👋` : 'Almost ready!'}</Text>
            <Text style={styles.logoSub}>Set your budget before you start shopping.</Text>
          </View>

          <Animated.View style={[styles.budgetCard, { transform: [{ translateX: shakeAnim }] }]}>
            <Text style={styles.budgetCardTitle}>What's your budget today?</Text>
            <Text style={styles.budgetCardSub}>CartLens will alert you as you approach your limit.</Text>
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

  // ── Main Cart Screen ─────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Edit Modal — rendered at top level so it's above everything */}
      <EditModal
        key={editingItem?.id ?? 'none'}
        item={editingItem}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveEdit}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>My Cart</Text>
            <Text style={styles.headerSub}>{items.length} item{items.length !== 1 ? 's' : ''}</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconActionBtn} onPress={() => router.push('/history' as any)}>
              <Ionicons name="time-outline" size={20} color="#9CA3AF" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => { setBudgetSet(false); setBudget(''); sessionStore.clearBudget(); }}
              style={styles.budgetPill}
            >
              <Ionicons name="wallet-outline" size={13} color="#10B981" />
              <Text style={styles.budgetPillText}>{formatPeso(budgetNum)}</Text>
              <Ionicons name="pencil-outline" size={11} color="#6B7280" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Total Banner */}
        <View style={styles.totalBanner}>
          <View>
            <Text style={styles.totalLabel}>Cart Total</Text>
            <Text style={[styles.totalAmount, budgetNum > 0 && total > budgetNum && { color: '#EF4444' }]}>
              {formatPeso(total)}
            </Text>
          </View>
          {items.length > 0 && (
            <TouchableOpacity style={styles.saveSessionBtn} onPress={handleSaveSession} activeOpacity={0.85}>
              <Ionicons name="save-outline" size={16} color="#0A0F1E" />
              <Text style={styles.saveSessionText}>Save Session</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Budget Meter */}
        {budgetNum > 0 && <BudgetMeter total={total} budget={budgetNum} />}

        {/* Add Item Form */}
        <Animated.View style={[styles.addForm, { transform: [{ translateX: shakeAnim }] }]}>
          <Text style={styles.formTitle}>Add Item</Text>
          <TextInput
            style={[styles.textInput, { marginBottom: 8 }]}
            value={itemName}
            onChangeText={setItemName}
            placeholder="Product name"
            placeholderTextColor="#374151"
            returnKeyType="next"
            onSubmitEditing={() => priceRef.current?.focus()}
            blurOnSubmit={false}
          />
          <View style={styles.formRow}>
            <View style={styles.priceInputWrapper}>
              <Text style={styles.pesoPrefixSmall}>₱</Text>
              <TextInput
                ref={priceRef}
                style={styles.priceInput}
                value={itemPrice}
                onChangeText={setItemPrice}
                placeholder="Unit price"
                placeholderTextColor="#374151"
                keyboardType="decimal-pad"
                returnKeyType="next"
                onSubmitEditing={() => qtyRef.current?.focus()}
                blurOnSubmit={false}
              />
            </View>
            <View style={styles.qtyInputWrapper}>
              <Ionicons name="layers-outline" size={14} color="#4B5563" style={{ marginRight: 4 }} />
              <TextInput
                ref={qtyRef}
                style={styles.qtyInput}
                value={itemQty}
                onChangeText={setItemQty}
                placeholder="Qty"
                placeholderTextColor="#374151"
                keyboardType="number-pad"
                returnKeyType="done"
                onSubmitEditing={handleAddItem}
              />
            </View>
            {unitPriceNum > 0 && qtyNum > 0 && (
              <View style={styles.lineTotalBadge}>
                <Text style={styles.lineTotalLabel}>Total</Text>
                <Text style={styles.lineTotalValue}>{formatPeso(lineTotal)}</Text>
              </View>
            )}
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
            {items.length > 0 && <Text style={styles.editHint}>Tap ✏️ to edit an item</Text>}
          </View>
          {items.length > 0 && (
            <TouchableOpacity onPress={() =>
              Alert.alert('Clear Cart', 'Remove all items?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', style: 'destructive', onPress: () => setItems([]) },
              ])
            }>
              <Text style={styles.clearText}>Clear All</Text>
            </TouchableOpacity>
          )}
        </View>

        {items.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="basket-outline" size={48} color="#1F2937" />
            <Text style={styles.emptyTitle}>Your cart is empty</Text>
            <Text style={styles.emptySubtitle}>Add items above or tap 📷 to scan a price tag</Text>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(i) => i.id}
            renderItem={({ item, index }) => (
              <CartItemRow
                item={item}
                index={index}
                onDelete={handleDeleteItem}
                onEditPress={(item) => setEditingItem(item)}
              />
            )}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          />
        )}

        {/* Camera FAB */}
        <TouchableOpacity
          style={styles.cameraFab}
          onPress={() => router.push('/camera' as any)}
          activeOpacity={0.85}
        >
          <Ionicons name="camera" size={26} color="#0A0F1E" />
        </TouchableOpacity>
      </KeyboardAvoidingView>

      <BottomNav active="cart" onChange={(tab) => {
        if (tab === 'home') router.replace('/' as any);
        if (tab === 'history') router.push('/history' as any);
        if (tab === 'profile') router.replace('/' as any);
      }} />
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const COLORS = {
  bg: '#0A0F1E', surface: '#111827', surfaceAlt: '#1A2235',
  border: '#1F2937', borderLight: '#243047',
  accent: '#10B981', accentDim: '#10B98120',
  text: '#F9FAFB', textSub: '#9CA3AF', textMuted: '#4B5563',
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },

  // Budget Setup
  budgetSetupContainer: { flex: 1, paddingHorizontal: 24, justifyContent: 'center' },
  logoArea: { alignItems: 'center', marginBottom: 40 },
  logoIcon: { width: 80, height: 80, borderRadius: 24, backgroundColor: COLORS.accentDim, borderWidth: 1, borderColor: COLORS.accent + '40', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  logoTitle: { fontSize: 32, fontWeight: '800', color: COLORS.text, letterSpacing: -0.5 },
  logoSub: { fontSize: 14, color: COLORS.textSub, marginTop: 4 },
  budgetCard: { backgroundColor: COLORS.surface, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: COLORS.border },
  budgetCardTitle: { fontSize: 20, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  budgetCardSub: { fontSize: 13, color: COLORS.textSub, marginBottom: 24, lineHeight: 18 },
  pesoInputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surfaceAlt, borderRadius: 14, borderWidth: 1, borderColor: COLORS.borderLight, paddingHorizontal: 16, marginBottom: 16 },
  pesoSign: { fontSize: 22, fontWeight: '700', color: COLORS.accent, marginRight: 8 },
  pesoInput: { flex: 1, fontSize: 28, fontWeight: '600', color: COLORS.text, paddingVertical: 16 },
  primaryBtn: { backgroundColor: COLORS.accent, borderRadius: 14, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: '#0A0F1E' },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  stepDone: { width: 24, height: 24, borderRadius: 12, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' },
  stepActive: { width: 24, height: 24, borderRadius: 12, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' },
  stepActiveText: { fontSize: 11, fontWeight: '800', color: '#0A0F1E' },
  stepInactive: { width: 24, height: 24, borderRadius: 12, backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  stepInactiveText: { fontSize: 11, fontWeight: '600', color: COLORS.textMuted },
  stepLine: { flex: 1, height: 2, backgroundColor: COLORS.accent, maxWidth: 48 },
  stepLineInactive: { flex: 1, height: 2, backgroundColor: COLORS.border, maxWidth: 48 },
  stepLabels: { flexDirection: 'row', justifyContent: 'center', marginBottom: 32, gap: 32 },
  stepLabelDone: { fontSize: 11, color: COLORS.accent, fontWeight: '600' },
  stepLabelActive: { fontSize: 11, color: COLORS.accent, fontWeight: '700' },
  stepLabelInactive: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },
  logoutLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 20, padding: 8 },
  logoutLinkText: { fontSize: 13, color: COLORS.textMuted },

  // Header
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  headerTitle: { fontSize: 26, fontWeight: '800', color: COLORS.text, letterSpacing: -0.5 },
  headerSub: { fontSize: 12, color: COLORS.textSub, marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconActionBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  budgetPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 },
  budgetPillText: { fontSize: 13, fontWeight: '600', color: COLORS.text },

  // Total Banner
  totalBanner: { marginHorizontal: 20, backgroundColor: COLORS.surface, borderRadius: 16, paddingHorizontal: 20, paddingVertical: 16, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { fontSize: 11, fontWeight: '600', color: COLORS.textSub, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  totalAmount: { fontSize: 36, fontWeight: '800', color: COLORS.accent, letterSpacing: -1 },
  saveSessionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.accent, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  saveSessionText: { fontSize: 13, fontWeight: '700', color: '#0A0F1E' },

  // Budget Meter
  meterContainer: { marginHorizontal: 20, marginBottom: 12, backgroundColor: COLORS.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border },
  meterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  meterLabel: { fontSize: 12, fontWeight: '600', color: COLORS.textSub, textTransform: 'uppercase', letterSpacing: 0.8 },
  statusBadge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  statusText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  trackOuter: { height: 8, backgroundColor: COLORS.surfaceAlt, borderRadius: 999, overflow: 'hidden', marginBottom: 8 },
  trackFill: { height: '100%', borderRadius: 999 },
  meterFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  meterSub: { fontSize: 11, color: COLORS.textSub },

  // Add Form
  addForm: { marginHorizontal: 20, backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border, marginBottom: 16 },
  formTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textSub, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
  textInput: { backgroundColor: COLORS.surfaceAlt, borderRadius: 12, borderWidth: 1, borderColor: COLORS.borderLight, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.text },
  formRow: { flexDirection: 'row', gap: 8, marginBottom: 10, alignItems: 'center' },
  priceInputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surfaceAlt, borderRadius: 12, borderWidth: 1, borderColor: COLORS.borderLight, paddingLeft: 10, flex: 1.4 },
  pesoPrefixSmall: { fontSize: 15, fontWeight: '700', color: COLORS.accent },
  priceInput: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.text, paddingVertical: 12, paddingHorizontal: 6 },
  qtyInputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surfaceAlt, borderRadius: 12, borderWidth: 1, borderColor: COLORS.borderLight, paddingLeft: 10, flex: 0.8 },
  qtyInput: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.text, paddingVertical: 12, paddingRight: 10 },
  lineTotalBadge: { alignItems: 'center', backgroundColor: COLORS.accentDim, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: COLORS.accent + '30' },
  lineTotalLabel: { fontSize: 9, fontWeight: '700', color: COLORS.accent, textTransform: 'uppercase', letterSpacing: 0.5 },
  lineTotalValue: { fontSize: 13, fontWeight: '800', color: COLORS.accent },
  addBtn: { backgroundColor: COLORS.accent, borderRadius: 12, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  addBtnText: { fontSize: 15, fontWeight: '700', color: '#0A0F1E' },

  // List
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 20, marginBottom: 8 },
  listTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textSub, textTransform: 'uppercase', letterSpacing: 0.8 },
  editHint: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  clearText: { fontSize: 13, color: '#EF4444', fontWeight: '600' },
  listContent: { paddingHorizontal: 20, paddingBottom: 120, gap: 8 },

  // Item Row
  itemRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  itemIndex: { width: 24, height: 24, borderRadius: 8, backgroundColor: COLORS.accentDim, alignItems: 'center', justifyContent: 'center' },
  itemIndexText: { fontSize: 11, fontWeight: '700', color: COLORS.accent },
  itemDetails: { flex: 1 },
  itemName: { fontSize: 14, fontWeight: '600', color: COLORS.text, flexShrink: 1 },
  itemMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 5 },
  metaText: { fontSize: 12, color: COLORS.textSub },
  metaSep: { fontSize: 11, color: COLORS.textMuted },
  itemPrice: { fontSize: 14, fontWeight: '800', color: COLORS.accent },
  editBtn: { padding: 4 },
  deleteBtn: { padding: 4 },

  // Edit Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalContent: { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, width: '100%', maxWidth: 360, overflow: 'hidden' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  modalTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  modalBody: { paddingHorizontal: 20, paddingVertical: 20 },
  fieldGroup: { marginBottom: 18 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSub, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 },
  modalInput: { backgroundColor: COLORS.surfaceAlt, borderRadius: 12, borderWidth: 1, borderColor: COLORS.borderLight, paddingHorizontal: 12, paddingVertical: 12, fontSize: 15, color: COLORS.text },
  priceFieldWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surfaceAlt, borderRadius: 12, borderWidth: 1, borderColor: COLORS.borderLight, paddingLeft: 12 },
  pesoPrefix: { fontSize: 16, fontWeight: '700', color: COLORS.accent, marginRight: 6 },
  lineTotalPreview: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.accentDim, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: COLORS.accent + '44' },
  modalLineTotalLabel: { fontSize: 13, fontWeight: '600', color: COLORS.textSub },
  lineTotalHighlight: { fontSize: 16, fontWeight: '800', color: COLORS.accent },
  modalFooter: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: 1, borderTopColor: COLORS.border },
  modalCancelBtn: { flex: 1, borderRadius: 12, backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  modalCancelText: { fontSize: 14, fontWeight: '700', color: COLORS.textSub },
  modalSaveBtn: { flex: 1, borderRadius: 12, backgroundColor: COLORS.accent, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  modalSaveText: { fontSize: 14, fontWeight: '700', color: '#0A0F1E' },

  // Empty
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80, gap: 10 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textMuted, marginTop: 8 },
  emptySubtitle: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center' },

  // Camera FAB
  cameraFab: { position: 'absolute', bottom: 28, right: 24, width: 62, height: 62, borderRadius: 31, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center', shadowColor: COLORS.accent, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.45, shadowRadius: 12, elevation: 8 },
});