import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
    Alert, Animated,
    Keyboard, KeyboardAvoidingView, Modal, Platform,
    ScrollView, StyleSheet,
    Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomNav } from '../lib/bottomnav';
import { sessionStore } from '../lib/sessionStore';
import { supabase } from '../lib/supabase';
import { getTheme } from '../lib/theme';
import { useThemeStore } from '../lib/themeStore';
import { saveSession } from './history';

// ─── Types ───────────────────────────────────────────────────────────────────

interface CartItem {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  price: number;
}

type C = ReturnType<typeof getTheme>;

// ─── Helpers ─────────────────────────────────────────────────────────────────

const formatPeso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const generateId = () => `${Date.now()}-${Math.floor(Math.random() * 1000)}`;

// ─── Budget Meter ─────────────────────────────────────────────────────────────

function BudgetMeter({ total, budget, C }: { total: number; budget: number; C: ReturnType<typeof getTheme> }) {
  const ratio = budget > 0 ? Math.min(total / budget, 1) : 0;
  const pct = Math.round(ratio * 100);
  const barColor = ratio >= 1 ? '#EF4444' : ratio >= 0.8 ? '#F59E0B' : '#F97316';
  const label = ratio >= 1 ? 'Over Budget!' : ratio >= 0.8 ? 'Almost Full' : 'On Track';

  return (
    <View style={[s.meterContainer, { backgroundColor: C.surface, borderColor: C.border }]}>
      <View style={s.meterHeader}>
        <Text style={[s.meterLabel, { color: C.textSub }]}>Budget Usage</Text>
        <View style={[s.statusBadge, { backgroundColor: barColor + '22', borderColor: barColor }]}>
          <Text style={[s.statusText, { color: barColor }]}>{label}</Text>
        </View>
      </View>
      <View style={[s.trackOuter, { backgroundColor: C.surfaceAlt }]}>
        <View style={[s.trackFill, { width: `${pct}%` as any, backgroundColor: barColor }]} />
      </View>
      <View style={s.meterFooter}>
        <Text style={[s.meterSub, { color: C.textSub }]}>{formatPeso(total)} spent</Text>
        <Text style={[s.meterSub, { color: C.textSub }]}>{formatPeso(Math.max(budget - total, 0))} left</Text>
      </View>
    </View>
  );
}

// ─── Cart Item Row ────────────────────────────────────────────────────────────

function CartItemRow({ item, index, onDelete, onEditPress, C }: {
  item: CartItem; index: number;
  onDelete: (id: string) => void;
  onEditPress: (item: CartItem) => void;
  C: ReturnType<typeof getTheme>;
}) {
  return (
    <View style={[s.itemRow, { backgroundColor: C.surface, borderColor: C.border }]}>
      <View style={[s.itemIndex, { backgroundColor: C.accentDim }]}>
        <Text style={[s.itemIndexText, { color: C.accent }]}>{index + 1}</Text>
      </View>
      <View style={s.itemDetails}>
        <Text style={[s.itemName, { color: C.text }]} numberOfLines={1}>{item.name}</Text>
        <View style={s.itemMeta}>
          <Text style={[s.metaText, { color: C.textSub }]}>×{item.quantity}</Text>
          <Text style={[s.metaSep, { color: C.textMuted }]}>@</Text>
          <Text style={[s.metaText, { color: C.textSub }]}>{formatPeso(item.unitPrice)}</Text>
        </View>
      </View>
      <Text style={[s.itemPrice, { color: C.accent }]}>{formatPeso(item.price)}</Text>
      <TouchableOpacity onPress={() => onEditPress(item)} style={s.editBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Ionicons name="pencil" size={16} color={C.accent} />
      </TouchableOpacity>
      <TouchableOpacity onPress={() => onDelete(item.id)} style={s.deleteBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Ionicons name="trash-outline" size={16} color={C.textMuted} />
      </TouchableOpacity>
    </View>
  );
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────

function EditModal({ item, onClose, onSave, C }: {
  item: CartItem | null;
  onClose: () => void;
  onSave: (id: string, updates: { name: string; unitPrice: number; quantity: number }) => void;
  C: ReturnType<typeof getTheme>;
}) {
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
      <View style={s.modalOverlay}>
        <View style={[s.modalContent, { backgroundColor: C.surface, borderColor: C.border }]}>
          <View style={[s.modalHeader, { borderBottomColor: C.border }]}>
            <Text style={[s.modalTitle, { color: C.text }]}>Edit Item</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={C.text} />
            </TouchableOpacity>
          </View>
          <View style={s.modalBody}>
            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: C.textSub }]}>Product Name</Text>
              <TextInput
                style={[s.modalInput, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight, color: C.text }]}
                value={draftName} onChangeText={setDraftName}
                placeholder="Product name" placeholderTextColor={C.textMuted}
                maxLength={40} autoFocus
              />
            </View>
            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: C.textSub }]}>Unit Price</Text>
              <View style={[s.priceFieldWrapper, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight }]}>
                <Text style={[s.pesoPrefix, { color: C.accent }]}>₱</Text>
                <TextInput
                  style={[s.modalInput, { flex: 1, borderWidth: 0, color: C.text }]}
                  value={draftPrice} onChangeText={setDraftPrice}
                  placeholder="0.00" placeholderTextColor={C.textMuted} keyboardType="decimal-pad"
                />
              </View>
            </View>
            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: C.textSub }]}>Quantity</Text>
              <TextInput
                style={[s.modalInput, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight, color: C.text }]}
                value={draftQty} onChangeText={setDraftQty}
                placeholder="1" placeholderTextColor={C.textMuted} keyboardType="number-pad"
              />
            </View>
            {draftPriceNum > 0 && draftQtyNum > 0 && (
              <View style={[s.lineTotalPreview, { backgroundColor: C.accentDim, borderColor: C.accent + '44' }]}>
                <Text style={[s.modalLineTotalLabel, { color: C.textSub }]}>Line Total</Text>
                <Text style={[s.lineTotalHighlight, { color: C.accent }]}>{formatPeso(draftLineTotal)}</Text>
              </View>
            )}
          </View>
          <View style={[s.modalFooter, { borderTopColor: C.border }]}>
            <TouchableOpacity style={[s.modalCancelBtn, { backgroundColor: C.surfaceAlt, borderColor: C.border }]} onPress={onClose} activeOpacity={0.85}>
              <Text style={[s.modalCancelText, { color: C.textSub }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.modalSaveBtn, { backgroundColor: C.accent }]} onPress={handleSave} activeOpacity={0.85}>
              <Ionicons name="checkmark" size={16} color="#120D07" />
              <Text style={s.modalSaveText}>Save</Text>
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
  const { theme } = useThemeStore();
  const C = getTheme(theme === 'dark');

  const [items, setItems] = useState<CartItem[]>(() => sessionStore.getCartItems());
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [budget, setBudget] = useState(() => sessionStore.getBudget());
  const [budgetSet, setBudgetSet] = useState(() => !!sessionStore.getBudget());
  const [budgetInput, setBudgetInput] = useState('');
  const [userName, setUserName] = useState('');
  const [editingItem, setEditingItem] = useState<CartItem | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const nameInputRef = useRef<TextInput>(null);
  const priceRef = useRef<TextInput>(null);
  const qtyRef = useRef<TextInput>(null);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const router = useRouter();

  const total = items.reduce((sum, i) => sum + i.price, 0);
  const budgetNum = parseFloat(budget) || 0;
  const unitPriceNum = parseFloat(itemPrice) || 0;
  const qtyNum = parseInt(itemQty, 10) || 1;
  const lineTotal = unitPriceNum * qtyNum;

  React.useEffect(() => { sessionStore.setCartItems(items); }, [items]);

  useFocusEffect(useCallback(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUserName(session?.user?.email?.split('@')[0] ?? '');
    });
    const saved = sessionStore.getBudget();
    if (saved) { setBudget(saved); setBudgetSet(true); }
  }, []));

  React.useEffect(() => {
    const price = parseFloat(params.confirmedPrice ?? '');
    const name = (params.confirmedName ?? '').trim();
    if (!name || isNaN(price) || price <= 0) return;
    const newItem: CartItem = { id: generateId(), name, unitPrice: price, quantity: 1, price };
    setItems((prev) => {
      checkBudgetAlert(prev.reduce((s, i) => s + i.price, 0) + price, name);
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
        name ? `Adding "${name}" puts you over budget by ${formatPeso(newTotal - budgetNum)}.`
             : `Cart total ${formatPeso(newTotal)} exceeds budget of ${formatPeso(budgetNum)}.`
      );
    } else if (newTotal / budgetNum >= 0.8) {
      Alert.alert('🟡 Almost at Limit', `You've used ${Math.round((newTotal / budgetNum) * 100)}% of your budget.`);
    }
  };

  const handleSetBudget = () => {
    const val = parseFloat(budgetInput);
    if (!budgetInput || isNaN(val) || val <= 0) { shake(); return; }
    setBudget(budgetInput); setBudgetSet(true); sessionStore.setBudget(budgetInput); Keyboard.dismiss();
  };

  const handleAddItem = () => {
    const uPrice = parseFloat(itemPrice);
    const qty = parseInt(itemQty, 10);
    if (!itemName.trim()) { shake(); Alert.alert('Missing Name', 'Please enter a product name.'); return; }
    if (!itemPrice || isNaN(uPrice) || uPrice <= 0) { shake(); Alert.alert('Invalid Price', 'Please enter a valid unit price.'); return; }
    if (!itemQty || isNaN(qty) || qty < 1) { shake(); Alert.alert('Invalid Quantity', 'Quantity must be at least 1.'); return; }
    const linePrice = uPrice * qty;
    const newItem: CartItem = { id: generateId(), name: itemName.trim(), unitPrice: uPrice, quantity: qty, price: linePrice };
    setItems((prev) => { checkBudgetAlert(total + linePrice, itemName.trim()); return [newItem, ...prev]; });
    setItemName(''); setItemPrice(''); setItemQty('1');
    Keyboard.dismiss(); setShowAddForm(false);
  };

  const handleDeleteItem = (id: string) => setItems((p) => p.filter((i) => i.id !== id));

  const handleSaveEdit = (id: string, updates: { name: string; unitPrice: number; quantity: number }) => {
    setItems((p) => p.map((i) => i.id !== id ? i : { ...i, ...updates, price: updates.unitPrice * updates.quantity }));
    setEditingItem(null);
  };

  const handleSaveSession = () => {
    if (items.length === 0) { Alert.alert('Empty Cart', 'Add items before saving a session.'); return; }
    Alert.alert('Save Session', `Save this shopping trip (${items.length} items, ${formatPeso(total)}) to history?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save & Clear', style: 'default', onPress: async () => {
        await saveSession({
          date: new Date().toISOString(),
          items: items.map((i) => ({ id: i.id, name: i.name, unit_price: i.unitPrice, quantity: i.quantity, price: i.price })),
          total, budget: budgetNum,
        });
        setItems([]);
        Alert.alert('Saved!', 'Session saved to your purchase history.');
      }},
    ]);
  };

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: async () => {
        sessionStore.clearBudget(); sessionStore.setDisplayName(); sessionStore.clearChatMessages();
        await supabase.auth.signOut(); router.replace('/auth' as any);
      }},
    ]);
  };

  // ── Budget Setup Screen ──────────────────────────────────────────────────────
  if (!budgetSet) {
    return (
      <SafeAreaView style={[s.safeArea, { backgroundColor: C.bg }]}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.budgetSetupContainer}>
          <View style={s.stepRow}>
            <View style={[s.stepDone, { backgroundColor: C.accent }]}><Ionicons name="checkmark" size={12} color="#120D07" /></View>
            <View style={[s.stepLine, { backgroundColor: C.accent }]} />
            <View style={[s.stepActive, { backgroundColor: C.accent }]}><Text style={s.stepActiveText}>2</Text></View>
            <View style={[s.stepLineInactive, { backgroundColor: C.border }]} />
            <View style={[s.stepInactive, { backgroundColor: C.surfaceAlt, borderColor: C.border }]}><Text style={[s.stepInactiveText, { color: C.textMuted }]}>3</Text></View>
          </View>
          <View style={s.stepLabels}>
            <Text style={[s.stepLabelDone, { color: C.accent }]}>Signed In</Text>
            <Text style={[s.stepLabelActive, { color: C.accent }]}>Set Budget</Text>
            <Text style={[s.stepLabelInactive, { color: C.textMuted }]}>Shop</Text>
          </View>
          <View style={s.logoArea}>
            <View style={[s.logoIcon, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
              <Ionicons name="wallet" size={36} color={C.accent} />
            </View>
            <Text style={[s.logoTitle, { color: C.text }]}>{userName ? `Hi, ${userName}! 👋` : 'Almost ready!'}</Text>
            <Text style={[s.logoSub, { color: C.textSub }]}>Set your budget before you start shopping.</Text>
          </View>
          <Animated.View style={[s.budgetCard, { backgroundColor: C.surface, borderColor: C.border, transform: [{ translateX: shakeAnim }] }]}>
            <Text style={[s.budgetCardTitle, { color: C.text }]}>What's your budget today?</Text>
            <Text style={[s.budgetCardSub, { color: C.textSub }]}>CartLens will alert you as you approach your limit.</Text>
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

  // ── Main Cart Screen ─────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={[s.safeArea, { backgroundColor: C.bg }]} edges={['top']}>
      <EditModal key={editingItem?.id ?? 'none'} item={editingItem} onClose={() => setEditingItem(null)} onSave={handleSaveEdit} C={C} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>

          {/* Header */}
          <View style={s.header}>
            <View>
              <Text style={[s.headerTitle, { color: C.text }]}>My Cart</Text>
              <Text style={[s.headerSub, { color: C.textSub }]}>{items.length} item{items.length !== 1 ? 's' : ''}</Text>
            </View>
            <View style={s.headerActions}>
              <TouchableOpacity style={[s.iconActionBtn, { backgroundColor: C.surface, borderColor: C.border }]} onPress={() => router.push('/history' as any)}>
                <Ionicons name="time-outline" size={20} color={C.textSub} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { setBudgetSet(false); setBudget(''); sessionStore.clearBudget(); }}
                style={[s.budgetPill, { backgroundColor: C.surface, borderColor: C.border }]}
              >
                <Ionicons name="wallet-outline" size={13} color={C.accent} />
                <Text style={[s.budgetPillText, { color: C.text }]}>{formatPeso(budgetNum)}</Text>
                <Ionicons name="pencil-outline" size={11} color={C.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Total Banner */}
          <View style={[s.totalBanner, { backgroundColor: C.surface, borderColor: C.border }]}>
            <View>
              <Text style={[s.totalLabel, { color: C.textSub }]}>Cart Total</Text>
              <Text style={[s.totalAmount, { color: C.accent }, budgetNum > 0 && total > budgetNum && { color: '#EF4444' }]}>
                {formatPeso(total)}
              </Text>
            </View>
            {items.length > 0 && (
              <TouchableOpacity style={[s.saveSessionBtn, { backgroundColor: C.accent }]} onPress={handleSaveSession} activeOpacity={0.85}>
                <Ionicons name="save-outline" size={16} color="#120D07" />
                <Text style={s.saveSessionText}>Save Session</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Budget Meter */}
          {budgetNum > 0 && <BudgetMeter total={total} budget={budgetNum} C={C} />}

          {/* Add manually button */}
          <View style={s.addEntryRow}>
            <TouchableOpacity
              style={[s.addManuallyBtn, { backgroundColor: C.surface, borderColor: C.accent + '40' }]}
              onPress={() => { setShowAddForm(true); setTimeout(() => nameInputRef.current?.focus(), 100); }}
              activeOpacity={0.8}
            >
              <Ionicons name="create-outline" size={18} color={C.accent} />
              <Text style={[s.addManuallyText, { color: C.accent }]}>Add manually</Text>
            </TouchableOpacity>
          </View>

          {/* List Header */}
          <View style={s.listHeader}>
            <View>
              <Text style={[s.listTitle, { color: C.textSub }]}>Items</Text>
              {items.length > 0 && <Text style={[s.editHint, { color: C.textMuted }]}>Tap ✏️ to edit an item</Text>}
            </View>
            {items.length > 0 && (
              <TouchableOpacity onPress={() => Alert.alert('Clear Cart', 'Remove all items?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', style: 'destructive', onPress: () => setItems([]) },
              ])}>
                <Text style={s.clearText}>Clear All</Text>
              </TouchableOpacity>
            )}
          </View>

          {items.length === 0 ? (
            <View style={s.emptyState}>
              <View style={[s.emptyIconCircle, { backgroundColor: C.accentDim, borderColor: C.accent + '40' }]}>
                <Ionicons name="basket-outline" size={40} color={C.accent} />
              </View>
              <Text style={[s.emptyTitle, { color: C.textSub }]}>Your Cart is Empty</Text>
              <Text style={[s.emptySubtitle, { color: C.textMuted }]}>Tap the camera button to scan a price tag, or add items manually.</Text>
            </View>
          ) : (
            <View style={s.listContentWrapper}>
              {items.map((item, index) => (
                <CartItemRow key={item.id} item={item} index={index} onDelete={handleDeleteItem} onEditPress={(i) => setEditingItem(i)} C={C} />
              ))}
            </View>
          )}

          <View style={{ height: 80 }} />
        </ScrollView>

        {/* Manual Add Bottom Sheet */}
        <Modal
          visible={showAddForm} transparent animationType="slide"
          onRequestClose={() => { setShowAddForm(false); Keyboard.dismiss(); }}
        >
          <TouchableOpacity style={[s.sheetBackdrop, { backgroundColor: 'rgba(0,0,0,0.5)' }]} activeOpacity={1} onPress={() => { setShowAddForm(false); Keyboard.dismiss(); }} />
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[s.sheetWrapper, { backgroundColor: C.surface, borderColor: C.border }]}>
            <Animated.View style={[s.sheetContent, { transform: [{ translateX: shakeAnim }] }]}>
              <View style={[s.sheetHandle, { backgroundColor: C.border }]} />
              <View style={s.sheetHeader}>
                <Text style={[s.sheetTitle, { color: C.text }]}>Add Item Manually</Text>
                <TouchableOpacity onPress={() => { setShowAddForm(false); Keyboard.dismiss(); }}>
                  <Ionicons name="close" size={22} color={C.textSub} />
                </TouchableOpacity>
              </View>
              <TextInput
                ref={nameInputRef}
                style={[s.textInput, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight, color: C.text, marginBottom: 10 }]}
                value={itemName} onChangeText={setItemName}
                placeholder="Product name" placeholderTextColor={C.textMuted}
                returnKeyType="next" onSubmitEditing={() => priceRef.current?.focus()} blurOnSubmit={false}
              />
              <View style={s.formRow}>
                <View style={[s.priceInputWrapper, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight }]}>
                  <Text style={[s.pesoPrefixSmall, { color: C.accent }]}>₱</Text>
                  <TextInput
                    ref={priceRef}
                    style={[s.priceInput, { color: C.text }]}
                    value={itemPrice} onChangeText={setItemPrice}
                    placeholder="Unit price" placeholderTextColor={C.textMuted}
                    keyboardType="decimal-pad" returnKeyType="next"
                    onSubmitEditing={() => qtyRef.current?.focus()} blurOnSubmit={false}
                  />
                </View>
                <View style={[s.qtyInputWrapper, { backgroundColor: C.surfaceAlt, borderColor: C.borderLight }]}>
                  <Ionicons name="layers-outline" size={14} color={C.textMuted} style={{ marginRight: 4 }} />
                  <TextInput
                    ref={qtyRef}
                    style={[s.qtyInput, { color: C.text }]}
                    value={itemQty} onChangeText={setItemQty}
                    placeholder="Qty" placeholderTextColor={C.textMuted}
                    keyboardType="number-pad" returnKeyType="done" onSubmitEditing={handleAddItem}
                  />
                </View>
                {unitPriceNum > 0 && qtyNum > 0 && (
                  <View style={[s.lineTotalBadge, { backgroundColor: C.accentDim, borderColor: C.accent + '30' }]}>
                    <Text style={[s.lineTotalLabel, { color: C.accent }]}>Total</Text>
                    <Text style={[s.lineTotalValue, { color: C.accent }]}>{formatPeso(lineTotal)}</Text>
                  </View>
                )}
              </View>
              <TouchableOpacity style={[s.addBtn, { backgroundColor: C.accent }]} onPress={handleAddItem} activeOpacity={0.85}>
                <Ionicons name="add-circle-outline" size={20} color="#120D07" />
                <Text style={s.addBtnText}>Add Item</Text>
              </TouchableOpacity>
            </Animated.View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Camera FAB */}
        <TouchableOpacity style={[s.cameraFab, { backgroundColor: C.accent, shadowColor: C.accent }]} onPress={() => router.push('/camera' as any)} activeOpacity={0.85}>
          <Ionicons name="camera" size={26} color="#120D07" />
        </TouchableOpacity>
      </KeyboardAvoidingView>

      <BottomNav active="cart" onChange={(tab) => {
        if (tab === 'home') router.replace('/dashboard' as any);
        if (tab === 'history') router.push('/history' as any);
        if (tab === 'chat') router.replace('/chat' as any);
        if (tab === 'profile') router.replace('/dashboard?tab=profile' as any);
      }} C={C} />
    </SafeAreaView>
  );
}

// ─── Styles (layout only — no hardcoded colors) ───────────────────────────────

const s = StyleSheet.create({
  safeArea: { flex: 1 },

  // Budget Setup
  budgetSetupContainer: { flex: 1, paddingHorizontal: 24, justifyContent: 'center' },
  logoArea: { alignItems: 'center', marginBottom: 40 },
  logoIcon: { width: 80, height: 80, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  logoTitle: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  logoSub: { fontSize: 14, marginTop: 4 },
  budgetCard: { borderRadius: 20, padding: 24, borderWidth: 1 },
  budgetCardTitle: { fontSize: 20, fontWeight: '700', marginBottom: 6 },
  budgetCardSub: { fontSize: 13, marginBottom: 24, lineHeight: 18 },
  pesoInputWrapper: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, marginBottom: 16 },
  pesoSign: { fontSize: 22, fontWeight: '700', marginRight: 8 },
  pesoInput: { flex: 1, fontSize: 28, fontWeight: '600', paddingVertical: 16 },
  primaryBtn: { borderRadius: 14, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: '#120D07' },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  stepDone: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stepActive: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stepActiveText: { fontSize: 11, fontWeight: '800', color: '#120D07' },
  stepInactive: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepInactiveText: { fontSize: 11, fontWeight: '600' },
  stepLine: { flex: 1, height: 2, maxWidth: 48 },
  stepLineInactive: { flex: 1, height: 2, maxWidth: 48 },
  stepLabels: { flexDirection: 'row', justifyContent: 'center', marginBottom: 32, gap: 32 },
  stepLabelDone: { fontSize: 11, fontWeight: '600' },
  stepLabelActive: { fontSize: 11, fontWeight: '700' },
  stepLabelInactive: { fontSize: 11, fontWeight: '600' },
  logoutLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 20, padding: 8 },
  logoutLinkText: { fontSize: 13 },

  // Header
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14 },
  headerTitle: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  headerSub: { fontSize: 13, marginTop: 3 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconActionBtn: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  budgetPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 9 },
  budgetPillText: { fontSize: 14, fontWeight: '600' },

  // Total Banner
  totalBanner: { marginHorizontal: 20, borderRadius: 18, paddingHorizontal: 22, paddingVertical: 18, borderWidth: 1, marginBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 5 },
  totalAmount: { fontSize: 40, fontWeight: '800', letterSpacing: -1 },
  saveSessionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 },
  saveSessionText: { fontSize: 14, fontWeight: '700', color: '#120D07' },

  // Budget Meter
  meterContainer: { marginHorizontal: 20, marginBottom: 14, borderRadius: 16, padding: 16, borderWidth: 1 },
  meterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  meterLabel: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8 },
  statusBadge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  trackOuter: { height: 10, borderRadius: 999, overflow: 'hidden', marginBottom: 10 },
  trackFill: { height: '100%', borderRadius: 999 },
  meterFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  meterSub: { fontSize: 13 },

  // Add manually
  addEntryRow: { marginHorizontal: 20, marginBottom: 18 },
  addManuallyBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, paddingVertical: 15, borderWidth: 1 },
  addManuallyText: { fontSize: 15, fontWeight: '700' },

  // Sheet form fields
  textInput: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16 },
  formRow: { flexDirection: 'row', gap: 8, marginBottom: 12, alignItems: 'center' },
  priceInputWrapper: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, paddingLeft: 12, flex: 1.4 },
  pesoPrefixSmall: { fontSize: 17, fontWeight: '700' },
  priceInput: { flex: 1, fontSize: 15, fontWeight: '600', paddingVertical: 14, paddingHorizontal: 6 },
  qtyInputWrapper: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, paddingLeft: 12, flex: 0.8 },
  qtyInput: { flex: 1, fontSize: 15, fontWeight: '600', paddingVertical: 14, paddingRight: 10 },
  lineTotalBadge: { alignItems: 'center', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1 },
  lineTotalLabel: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  lineTotalValue: { fontSize: 14, fontWeight: '800' },
  addBtn: { borderRadius: 14, paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  addBtnText: { fontSize: 16, fontWeight: '700', color: '#120D07' },

  // List
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 20, marginBottom: 10 },
  listTitle: { fontSize: 14, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  editHint: { fontSize: 12, marginTop: 3 },
  clearText: { fontSize: 14, color: '#EF4444', fontWeight: '600' },
  listContentWrapper: { paddingHorizontal: 20, gap: 10 },

  // Item Row
  itemRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingVertical: 13, paddingHorizontal: 14, borderWidth: 1, gap: 10 },
  itemIndex: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  itemIndexText: { fontSize: 12, fontWeight: '700' },
  itemDetails: { flex: 1 },
  itemName: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  itemMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 5, gap: 5 },
  metaText: { fontSize: 13 },
  metaSep: { fontSize: 12 },
  itemPrice: { fontSize: 15, fontWeight: '800' },
  editBtn: { padding: 5 },
  deleteBtn: { padding: 5 },

  // Edit Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalContent: { borderRadius: 22, borderWidth: 1, width: '100%', maxWidth: 380, overflow: 'hidden' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingVertical: 18, borderBottomWidth: 1 },
  modalTitle: { fontSize: 20, fontWeight: '700' },
  modalBody: { paddingHorizontal: 22, paddingVertical: 22 },
  fieldGroup: { marginBottom: 20 },
  fieldLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
  modalInput: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16 },
  priceFieldWrapper: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, paddingLeft: 14 },
  pesoPrefix: { fontSize: 18, fontWeight: '700', marginRight: 6 },
  lineTotalPreview: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1 },
  modalLineTotalLabel: { fontSize: 14, fontWeight: '600' },
  lineTotalHighlight: { fontSize: 18, fontWeight: '800' },
  modalFooter: { flexDirection: 'row', gap: 12, paddingHorizontal: 22, paddingVertical: 18, borderTopWidth: 1 },
  modalCancelBtn: { flex: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  modalCancelText: { fontSize: 15, fontWeight: '700' },
  modalSaveBtn: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  modalSaveText: { fontSize: 15, fontWeight: '700', color: '#120D07' },

  // Empty state
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80, gap: 12, paddingHorizontal: 16 },
  emptyIconCircle: { width: 88, height: 88, borderRadius: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 20, fontWeight: '700', marginTop: 8 },
  emptySubtitle: { fontSize: 14, textAlign: 'center', lineHeight: 22, paddingHorizontal: 20 },

  // Camera FAB
  cameraFab: { position: 'absolute', bottom: 28, right: 24, width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.45, shadowRadius: 12, elevation: 8 },

  // Bottom Sheet
  sheetBackdrop: { flex: 1 },
  sheetWrapper: { borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1 },
  sheetContent: { padding: 22, paddingBottom: 36 },
  sheetHandle: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 18 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  sheetTitle: { fontSize: 18, fontWeight: '700' },
});
