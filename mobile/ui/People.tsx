// Band chips and initials avatars, matching the web app's.
import { TIER_LABEL, type Tier } from '@showup/shared/money'
import { Text, View } from 'react-native'
import { color, font } from './theme'

const BAND_BG: { [t in Tier]: string } = {
  trusted: color.trusted,
  reliable: color.reliable,
  new: color.paper,
  flaky: color.flaky,
}

export function BandChip({ tier, dot = true }: { tier: Tier; dot?: boolean }) {
  return (
    <View
      style={{
        height: 28,
        borderRadius: 14,
        paddingLeft: dot ? 9 : 11,
        paddingRight: 11,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        alignSelf: 'flex-start',
        backgroundColor: BAND_BG[tier],
        borderWidth: tier === 'new' ? 1.5 : 0,
        borderColor: color.outline,
      }}
    >
      {dot ? (
        <View
          style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.paper, borderWidth: 2, borderColor: color.ink }}
        />
      ) : null}
      <Text style={{ fontFamily: font.bold, fontSize: 13.5, color: tier === 'flaky' ? color.paper : color.ink }}>
        {TIER_LABEL[tier]}
      </Text>
    </View>
  )
}

const AVATAR_BG = [color.signal, color.reliable, color.money, color.ink]

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function Avatar({ name, seed, size = 40 }: { name: string; seed: string; size?: number }) {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const bg = AVATAR_BG[h % AVATAR_BG.length]
  const fg = bg === color.money || bg === color.reliable ? color.ink : color.paper
  return (
    <View
      accessibilityElementsHidden
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontFamily: font.extrabold, fontSize: size * 0.36, color: fg }}>{initials(name)}</Text>
    </View>
  )
}
