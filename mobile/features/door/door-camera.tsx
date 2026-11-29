// door-scanner.png's camera: the back camera inside the scan frame, reading QR codes with
// expo-camera (ML Kit on Android). The yellow line sweeps while it's waiting for a code.
import { CameraView, useCameraPermissions } from 'expo-camera'
import { useEffect, useRef } from 'react'
import { AccessibilityInfo, Animated, Easing, Linking, StyleSheet, Text, View } from 'react-native'
import { Button } from '@/ui/Bits'
import { color, font } from '@/ui/theme'

const W = 240
const H = 300

export function DoorCamera({ paused, onCode }: { paused: boolean; onCode: (code: string) => void }) {
  const [permission, request] = useCameraPermissions()
  const sweep = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void request()
  }, [permission, request])

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || paused) return
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(sweep, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(sweep, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
      )
      loop.start()
    })
    return () => loop?.stop()
  }, [paused, sweep])

  const blocked = permission && !permission.granted
  return (
    <View style={styles.frame}>
      {permission?.granted ? (
        <CameraView
          style={styles.video}
          facing="back"
          active={!paused}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={paused ? undefined : (r) => onCode(r.data)}
          accessibilityLabel="Camera view"
        />
      ) : (
        <View style={[styles.video, styles.blocked]}>
          {blocked ? (
            <>
              <Text style={styles.blockedText}>
                ShowUp needs the camera to scan tickets. You can also use Find by name.
              </Text>
              <Button
                size="sm"
                variant="light"
                onPress={() => (permission.canAskAgain ? void request() : void Linking.openSettings())}
              >
                {permission.canAskAgain ? 'Allow camera' : 'Open settings'}
              </Button>
            </>
          ) : null}
        </View>
      )}
      {(
        [
          { left: 0, top: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 18 },
          { right: 0, top: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 18 },
          { left: 0, bottom: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 18 },
          { right: 0, bottom: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 18 },
        ] as const
      ).map((c, i) => (
        <View key={i} style={[styles.corner, c]} />
      ))}
      {paused || !permission?.granted ? null : (
        <Animated.View
          style={[
            styles.line,
            { transform: [{ translateY: sweep.interpolate({ inputRange: [0, 1], outputRange: [0, H - 24] }) }] },
          ]}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { width: W, height: H, alignSelf: 'center', marginTop: 28 },
  video: { position: 'absolute', left: 10, top: 10, right: 10, bottom: 10, borderRadius: 14, overflow: 'hidden' },
  blocked: { backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 16 },
  blockedText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: color.lilac, textAlign: 'center' },
  corner: { position: 'absolute', width: 40, height: 40, borderColor: color.paper },
  line: { position: 'absolute', left: 10, right: 10, top: 12, height: 3, borderRadius: 2, backgroundColor: color.money },
})
