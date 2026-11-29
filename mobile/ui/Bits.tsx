// Small building blocks shared by the phone screens, after the web app's Button, EmptyState,
// ErrorNote and Skeleton.
import { useEffect, useRef } from 'react'
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { Icon } from './Icon'
import { color, font } from './theme'

type ButtonProps = {
  children: string
  onPress: () => void
  variant?: 'ink' | 'light' | 'outline-light' | 'money'
  size?: 'sm' | 'md' | 'lg'
  pending?: boolean
  pendingLabel?: string
  disabled?: boolean
  block?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}

const VARIANT = {
  ink: { bg: color.ink, fg: color.paper, border: 'transparent' },
  light: { bg: color.paper, fg: color.ink, border: 'transparent' },
  'outline-light': { bg: 'transparent', fg: color.paper, border: 'rgba(255,255,255,0.35)' },
  money: { bg: color.money, fg: color.ink, border: 'transparent' },
}
const SIZE = { sm: { h: 44, px: 14, fs: 14 }, md: { h: 50, px: 18, fs: 15.5 }, lg: { h: 58, px: 22, fs: 17 } }

export function Button({
  children,
  onPress,
  variant = 'ink',
  size = 'lg',
  pending,
  pendingLabel,
  disabled,
  block,
  style,
  testID,
}: ButtonProps) {
  const v = VARIANT[variant]
  const s = SIZE[size]
  const off = disabled || pending
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!pending }}
      testID={testID}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        {
          minHeight: s.h,
          paddingHorizontal: s.px,
          borderRadius: size === 'sm' ? 12 : 18,
          backgroundColor: v.bg,
          borderWidth: variant === 'outline-light' ? 1.5 : 0,
          borderColor: v.border,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          alignSelf: block ? 'stretch' : 'flex-start',
          opacity: disabled && !pending ? 0.45 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        style,
      ]}
    >
      {pending ? <ActivityIndicator size="small" color={v.fg} /> : null}
      <Text style={{ fontFamily: font.bold, fontSize: s.fs, color: v.fg }}>
        {pending && pendingLabel ? pendingLabel : children}
      </Text>
    </Pressable>
  )
}

export function EmptyState({ line, action, dark }: { line: string; action?: React.ReactNode; dark?: boolean }) {
  return (
    <View style={[styles.card, dark && styles.cardDark]}>
      <Text style={[styles.line, dark && { color: color.paper }]}>{line}</Text>
      {action ? <View style={{ marginTop: 16 }}>{action}</View> : null}
    </View>
  )
}

export function ErrorNote({
  title,
  action,
  onRetry,
  dark,
}: {
  title: string
  action: string
  onRetry?: () => void
  dark?: boolean
}) {
  return (
    <View accessibilityRole="alert" style={[styles.card, dark && styles.cardDark, { flexDirection: 'row', gap: 12 }]}>
      <Icon name="alert" tint={color.danger} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.errTitle, dark && { color: color.paper }]}>{title}</Text>
        <Text style={[styles.errAction, dark && { color: color.lilac }]}>{action}</Text>
        {onRetry ? (
          <Button size="sm" variant={dark ? 'light' : 'ink'} onPress={onRetry} style={{ marginTop: 12 }}>
            Try again
          </Button>
        ) : null}
      </View>
    </View>
  )
}

/** A soft pulsing block while something loads. */
export function Skeleton({ style, dark }: { style?: StyleProp<ViewStyle>; dark?: boolean }) {
  const pulse = useRef(new Animated.Value(0.55)).current
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [pulse])
  return (
    <Animated.View
      style={[
        { backgroundColor: dark ? 'rgba(255,255,255,0.1)' : '#E2E4EC', borderRadius: 12, opacity: pulse },
        style,
      ]}
    />
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: color.paper, borderRadius: 24, padding: 20 },
  cardDark: { backgroundColor: 'rgba(255,255,255,0.1)' },
  line: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: color.ink },
  errTitle: { fontFamily: font.bold, fontSize: 16, lineHeight: 21, color: color.ink },
  errAction: { fontFamily: font.regular, fontSize: 14.5, lineHeight: 20, color: color.quiet, marginTop: 3 },
})
