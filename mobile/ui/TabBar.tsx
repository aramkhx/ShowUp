// The floating Night tab bar from the designs, with the phone app's two places: your
// Tickets, and the Door for events you host.
import { router, type Href } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, type IconName } from './Icon'
import { color, font } from './theme'

const TABS: { key: 'tickets' | 'door'; label: string; icon: IconName; href: Href }[] = [
  { key: 'tickets', label: 'Tickets', icon: 'ticket', href: '/' },
  { key: 'door', label: 'Door', icon: 'scan', href: '/hosting' as Href },
]

export function TabBar({ active }: { active: 'tickets' | 'door' }) {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.bar, { bottom: 12 + insets.bottom }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.key === active
        return (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
            onPress={() => (on ? undefined : router.replace(t.href))}
            style={[styles.tab, on && styles.tabOn]}
          >
            <Icon name={t.icon} size={22} tint={on ? color.ink : color.lilac} />
            {on ? <Text style={styles.label}>{t.label}</Text> : null}
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: 64,
    borderRadius: 32,
    backgroundColor: color.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
  },
  tab: { minWidth: 56, height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16 },
  tabOn: { backgroundColor: color.paper, paddingHorizontal: 22 },
  label: { fontFamily: font.bold, fontSize: 16, color: color.ink },
})
