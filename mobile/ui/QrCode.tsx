// A QR code drawn as one SVG path in Ink, like the web app's (crisp at any size).
// qrcode's core encoder is pure JS; its package entry pulls in Node's fs, so import the core.
import QRCode from 'qrcode/lib/core/qrcode'
import { useMemo } from 'react'
import Svg, { Path, Rect } from 'react-native-svg'
import { color } from './theme'

export function QrCode({ value, size = 220, label }: { value: string; size?: number; label: string }) {
  const { d, n } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' })
    const count = qr.modules.size
    let path = ''
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) if (qr.modules.get(x, y)) path += `M${x} ${y}h1v1h-1z`
    }
    return { d: path, n: count }
  }, [value])
  return (
    <Svg
      accessibilityRole="image"
      accessibilityLabel={label}
      testID="ticket-qr"
      width={size}
      height={size}
      viewBox={`-1 -1 ${n + 2} ${n + 2}`}
    >
      <Rect x={-1} y={-1} width={n + 2} height={n + 2} fill={color.paper} />
      <Path d={d} fill={color.ink} />
    </Svg>
  )
}
