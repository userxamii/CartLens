import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export type NavTab = 'home' | 'cart' | 'history' | 'profile';

interface NavItem { key: NavTab; icon: string; label: string }
const NAV_ITEMS: NavItem[] = [
  { key: 'home',    icon: 'home',   label: 'Home'    },
  { key: 'cart',    icon: 'cart',   label: 'Cart'    },
  { key: 'history', icon: 'time',   label: 'History' },
  { key: 'profile', icon: 'person', label: 'Profile' },
];

export function BottomNav({ active, onChange }: {
  active: NavTab;
  onChange: (t: NavTab) => void;
}) {
  return (
    <View style={nav.bar}>
      {NAV_ITEMS.map((item) => {
        const isActive = active === item.key;
        const isCart = item.key === 'cart';
        if (isCart) {
          return (
            <TouchableOpacity
              key={item.key}
              style={nav.cartWrap}
              onPress={() => onChange('cart')}
              activeOpacity={0.85}
            >
              <View style={[nav.cartBtn, isActive && nav.cartBtnActive]}>
                <Ionicons name="cart" size={28} color={isActive ? '#0A0F1E' : '#F9FAFB'} />
              </View>
            </TouchableOpacity>
          );
        }
        return (
          <TouchableOpacity
            key={item.key}
            style={nav.item}
            onPress={() => onChange(item.key)}
            activeOpacity={0.7}
          >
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
    backgroundColor: '#111827',
    borderTopWidth: 1, borderTopColor: '#1F2937',
    paddingBottom: 20, paddingTop: 10, paddingHorizontal: 8,
  },
  item: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 },
  label: { fontSize: 10, color: '#4B5563', fontWeight: '600' },
  labelActive: { color: '#10B981' },
  cartWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: -24 },
  cartBtn: {
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: '#1F2937',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: '#0A0F1E',
    shadowColor: '#10B981', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
  },
  cartBtnActive: { backgroundColor: '#10B981' },
});