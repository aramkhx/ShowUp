// The three wristbands fanned off the right edge (welcome / connect art). Decorative.
import { StyleSheet, Text, View } from 'react-native'
import { color, font } from './theme'

const BANDS = [
  { label: 'Trusted', bg: color.trusted, top: 86, rotate: '-9deg' },
  { label: 'Reliable', bg: color.reliable, top: 168, rotate: '5deg' },
  { label: 'New', bg: color.paper, top: 246, rotate: '-3deg' },
]
const PRINT = Array.from({ length: 12 }, () => 'ShowUp').join('   ')

export function Bands({ dim = false }: { dim?: boolean }) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.wrap, dim && { opacity: 0.45 }]}
    >
      {BANDS.map((b) => (
        <View
          key={b.label}
          style={[styles.band, { top: b.top, backgroundColor: b.bg, transform: [{ rotate: b.rotate }] }]}
        >
          <View style={styles.hole} />
          <Text style={styles.label}>{b.label}</Text>
          <Text numberOfLines={1} style={styles.print}>
            {PRINT}
          </Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  band: {
    position: 'absolute',
    left: -24,
    right: -260,
    height: 78,
    borderRadius: 39,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 40,
    gap: 18,
  },
  hole: { width: 20, height: 20, borderRadius: 10, backgroundColor: color.night },
  label: { fontFamily: font.band, fontSize: 46, color: color.ink, includeFontPadding: false },
  print: { fontFamily: font.band, fontSize: 14, color: color.ink, opacity: 0.5, flexShrink: 1 },
})
