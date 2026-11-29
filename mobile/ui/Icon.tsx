// Line icons from the designs (24px grid, 2px stroke, round caps): the web app's paths,
// drawn with react-native-svg.
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { color as palette } from './theme'

const PATHS = {
  back: <Path d="M15 5l-7 7 7 7" />,
  chevron: <Path d="M9 5l7 7-7 7" />,
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  check: <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  ticket: (
    <Path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2.5 2.5 0 0 0 0-5z" />
  ),
  wallet: (
    <>
      <Rect x="3.5" y="6" width="17" height="13" rx="3" />
      <Path d="M20.5 10h-4a2.5 2.5 0 0 0 0 5h4" />
    </>
  ),
  phone: (
    <>
      <Rect x="7" y="3" width="10" height="18" rx="2.5" />
      <Path d="M11 17.5h2" />
    </>
  ),
  calendar: (
    <>
      <Rect x="3.5" y="5" width="17" height="15" rx="3" />
      <Path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  pin: (
    <>
      <Path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <Circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  scan: (
    <Path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16" />
  ),
  alert: (
    <>
      <Path d="M12 4l9 16H3z" />
      <Path d="M12 10v4M12 17h.01" />
    </>
  ),
  refresh: <Path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" />,
  search: (
    <>
      <Circle cx="11" cy="11" r="6.5" />
      <Path d="M16 16l4 4" />
    </>
  ),
  lock: (
    <>
      <Rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <Path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  profile: (
    <>
      <Circle cx="12" cy="8.5" r="3.5" />
      <Path d="M5 20c1.2-3.6 3.8-5.5 7-5.5s5.8 1.9 7 5.5" />
    </>
  ),
  external: <Path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />,
}

export type IconName = keyof typeof PATHS

export function Icon({
  name,
  size = 24,
  tint = palette.ink,
  stroke = 2,
}: {
  name: IconName
  size?: number
  tint?: string
  stroke?: number
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={tint}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {PATHS[name]}
    </Svg>
  )
}

export const ChevronRight = ({ size = 20, tint = palette.quiet }: { size?: number; tint?: string }) => (
  <Icon name="chevron" size={size} tint={tint} stroke={2.4} />
)
export const WalletGlyph = ({ tint = palette.ink }: { tint?: string }) => <Icon name="wallet" tint={tint} />
export const PhoneGlyph = ({ tint = palette.ink }: { tint?: string }) => <Icon name="phone" size={28} tint={tint} />
