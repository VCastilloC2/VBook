import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaxContentWidth } from '@/constants/theme';

const tabIcons: Record<string, string> = {
  Inicio: '⌂',
  Biblioteca: '▤',
  Ajustes: '⚙',
};

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="index" href="/" asChild>
            <TabButton>Inicio</TabButton>
          </TabTrigger>
          <TabTrigger name="explore" href="/explore" asChild>
            <TabButton>Biblioteca</TabButton>
          </TabTrigger>
          <TabTrigger name="settings" href={'/settings' as never} asChild>
            <TabButton>Ajustes</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, isFocused, ...props }: TabTriggerSlotProps) {
  const pressableProps = props as Omit<TabTriggerSlotProps, 'ref'>;
  const label = String(children);
  return (
    <Pressable
      {...pressableProps}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={({ pressed }) => [styles.tabButton, pressed && styles.pressed]}>
      <View style={[styles.iconPill, isFocused && styles.iconPillSelected]}>
        <Text style={[styles.icon, isFocused && styles.iconSelected]}>{tabIcons[label]}</Text>
      </View>
      <Text style={[styles.label, isFocused && styles.labelSelected]}>{children}</Text>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  return (
    <View {...props} style={styles.tabListContainer}>
      <View style={styles.innerContainer}>{props.children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    bottom: 12,
    width: '100%',
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  innerContainer: {
    width: '100%',
    maxWidth: MaxContentWidth,
    minHeight: 72,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFFEFC',
    borderWidth: 1,
    borderColor: '#E8E6E1',
    shadowColor: '#0B1F3A',
    shadowOpacity: 0.12,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  tabButton: {
    minWidth: 76,
    minHeight: 56,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: 22,
  },
  iconPill: {
    width: 38,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
  },
  iconPillSelected: { backgroundColor: '#E7EEF3' },
  icon: { color: '#77818F', fontSize: 23, lineHeight: 26, fontWeight: '600' },
  iconSelected: { color: '#0B1F3A' },
  label: { color: '#687281', fontSize: 10, fontWeight: '500', letterSpacing: 0.2 },
  labelSelected: { color: '#0B1F3A', fontWeight: '700' },
  pressed: { opacity: 0.72, transform: [{ scale: 0.97 }] },
});
