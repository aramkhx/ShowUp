// Rubber stamps, as on the web: "In" (scanner success) and "Not in" (failed scan). Each
// lands with a short thunk (scale down + settle) when it appears.
import { useEffect, useRef } from 'react'
import { AccessibilityInfo, Animated, Text } from 'react-native'
import { color, font } from './theme'

const STAMP = {
  in: { tint: color.signal, text: 'In', size: 34, face: font.display },
  notIn: { tint: color.danger, text: 'Not in', size: 23, face: font.extrabold },
} as const

export function Stamp({
  kind,
  sub,
  size = 108,
  ring = color.paper,
}: {
  kind: keyof typeof STAMP
  sub?: string
  size?: number
  ring?: string
}) {
  const s = STAMP[kind]
  const scale = size / 104
  const thunk = useRef(new Animated.Value(1.5)).current
  const fade = useRef(new Animated.Value(0)).current
  useEffect(() => {
    let cancelled = false
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return
      if (reduce) {
        thunk.setValue(1)
        fade.setValue(1)
        return
      }
      Animated.parallel([
        Animated.spring(thunk, { toValue: 1, speed: 26, bounciness: 9, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 1, duration: 120, useNativeDriver: true }),
      ]).start()
    })
    return () => {
      cancelled = true
    }
  }, [thunk, fade])
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 3,
        borderColor: s.tint,
        backgroundColor: ring,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: fade,
        transform: [{ rotate: '-12deg' }, { scale: thunk }],
      }}
    >
      <Animated.View
        style={{
          position: 'absolute',
          top: 5,
          left: 5,
          right: 5,
          bottom: 5,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor: s.tint,
        }}
      />
      <Text style={{ fontFamily: s.face, fontSize: s.size * scale, lineHeight: s.size * scale * 1.05, color: s.tint }}>
        {s.text}
      </Text>
      {sub ? (
        <Text style={{ fontFamily: font.bold, fontSize: 12 * Math.max(scale, 1), color: s.tint, marginTop: 1 }}>{sub}</Text>
      ) : null}
    </Animated.View>
  )
}
