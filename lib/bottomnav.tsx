import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export type NavTab = 'home' | 'cart' | 'history' | 'profile' | 'chat';

interface NavItem { key: NavTab; icon: string; label: string }
const NAV_ITEMS: NavItem[] = [
  { key: 'home',    icon: 'home',       label: 'Home'    },
  { key: 'cart',    icon: 'cart',       label: 'Cart'    },
  { key: 'history', icon: 'time',       label: 'History' },
  { key: 'chat',    icon: 'chatbubble', label: 'Ask AI'  },
  { key: 'profile', icon: 'person',     label: 'Profile' },
];

interface ThemeColors {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderLight: string;
  accent: string;
  accentDim: string;
  text: string;
  textSub: string;
  textMuted: string;
}

export function BottomNav({ active, onChange, C }: {
  active: NavTab;
  onChange: (t: NavTab) => void;
  C?: ThemeColors;
}) {
  const theme = C || {
    bg: '#120D07',
    surface: '#1C1208',
    surfaceAlt: '#261A0A',
    border: '#332010',
    borderLight: '#3D2A14',
    accent: '#F97316',
    accentDim: '#F9731620',
    text: '#F9FAFB',
    textSub: '#9CA3AF',
    textMuted: '#4B5563',
  };

  return (
    <View style={[nav.bar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
      {NAV_ITEMS.map((item) => {
        const isActive = active === item.key;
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
              color={isActive ? theme.accent : theme.textMuted}
            />
            <Text style={[nav.label, { color: isActive ? theme.accent : theme.textMuted }]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const nav = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: 20, paddingTop: 10, paddingHorizontal: 8,
  },
  item: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 },
  label: { fontSize: 10, fontWeight: '600' },
});
