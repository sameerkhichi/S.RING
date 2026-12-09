import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tap } from '../haptics';
import { useAppState } from '../state/AppProvider';
import { ChevronIcon, RingIcon, SlidersIcon, PulseIcon, CubeIcon, type IconProps } from './icons';
import { colors } from './ui';

const LOGO = require('../../assets/logo-mark.png') as number;

type Item = {
  href: '/scan' | '/controls' | '/config' | '/debug';
  label: string;
  icon: (props: IconProps) => ReactNode;
};

const items: Item[] = [
  { href: '/scan', label: 'Choose ring', icon: RingIcon },
  { href: '/controls', label: 'Settings', icon: SlidersIcon },
  { href: '/config', label: 'Config', icon: PulseIcon },
  { href: '/debug', label: 'Debug', icon: CubeIcon },
];

export function SideMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { settings, lastPayload } = useAppState();
  const level = lastPayload?.battery?.level ?? null;

  const openItem = (href: Item['href']) => {
    tap();
    onClose();
    router.push(href);
  };

  return (
    <Modal animationType="fade" onRequestClose={onClose} statusBarTranslucent transparent visible={open}>
      <View style={styles.root}>
        <Pressable accessibilityLabel="Close menu" onPress={onClose} style={styles.backdrop} />
        <View style={[styles.drawer, { paddingBottom: Math.max(insets.bottom, 16), paddingTop: insets.top + 24 }]}>
          <View style={styles.brand}>
            <Image resizeMode="contain" source={LOGO} style={styles.logo} />
            <View style={styles.brandText}>
              <Text style={styles.brandName}>S.RING</Text>
              <Text numberOfLines={1} style={styles.brandMeta}>
                {settings.ringId
                  ? `${settings.ringName || 'Saved ring'}${level === null ? '' : ` · ${level}%`}`
                  : 'No ring paired'}
              </Text>
            </View>
          </View>
          <View style={styles.divider} />
          {items.map((item) => (
            <Pressable
              accessibilityRole="button"
              key={item.href}
              onPress={() => openItem(item.href)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.rowIcon}>
                <item.icon color={colors.text} size={18} />
              </View>
              <Text style={styles.rowLabel}>{item.label}</Text>
              <ChevronIcon color={colors.muted} size={16} />
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  drawer: {
    backgroundColor: colors.card,
    borderRightColor: colors.line,
    borderRightWidth: 1,
    bottom: 0,
    elevation: 8,
    left: 0,
    maxWidth: 320,
    paddingHorizontal: 14,
    position: 'absolute',
    top: 0,
    width: '80%',
    zIndex: 2,
  },
  brand: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    paddingHorizontal: 6,
  },
  logo: {
    height: 56,
    width: 56,
  },
  brandText: {
    flex: 1,
    gap: 2,
  },
  brandName: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  brandMeta: {
    color: colors.muted,
    fontSize: 13,
  },
  divider: {
    backgroundColor: colors.line,
    height: 1,
    marginVertical: 18,
  },
  row: {
    alignItems: 'center',
    borderRadius: 14,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  rowPressed: {
    backgroundColor: colors.raised,
  },
  rowIcon: {
    alignItems: 'center',
    backgroundColor: colors.raised,
    borderRadius: 10,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  rowLabel: {
    color: colors.text,
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
  },
});
