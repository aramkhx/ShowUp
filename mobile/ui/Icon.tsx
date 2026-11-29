// The few line icons the phone screens need, drawn with plain Views (no icon font).
import { View } from 'react-native'
import { color as palette } from './theme'

export function ChevronRight({ size = 20, tint = palette.quiet }: { size?: number; tint?: string }) {
  const s = size * 0.42
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: s,
          height: s,
          borderRightWidth: 2.4,
          borderTopWidth: 2.4,
          borderColor: tint,
          transform: [{ rotate: '45deg' }],
          marginLeft: -s * 0.3,
        }}
      />
    </View>
  )
}

export function WalletGlyph({ tint = palette.ink }: { tint?: string }) {
  return (
    <View
      style={{
        width: 24,
        height: 18,
        borderWidth: 2.4,
        borderColor: tint,
        borderRadius: 4,
        justifyContent: 'center',
        alignItems: 'flex-end',
      }}
    >
      <View style={{ width: 9, height: 7, borderWidth: 2.4, borderColor: tint, borderRadius: 2, marginRight: -2.4 }} />
    </View>
  )
}

export function PhoneGlyph({ tint = palette.ink }: { tint?: string }) {
  return (
    <View
      style={{
        width: 18,
        height: 28,
        borderWidth: 2.6,
        borderColor: tint,
        borderRadius: 5,
        alignItems: 'center',
        justifyContent: 'flex-end',
        paddingBottom: 3,
      }}
    >
      <View style={{ width: 6, height: 2.6, borderRadius: 2, backgroundColor: tint }} />
    </View>
  )
}
