// Status and navigation bar icons for the screen behind them: light icons on Night screens,
// dark icons on Ground. The app draws edge to edge; the nav bar's contrast scrim is off
// (expo-navigation-bar plugin, enforceContrast: false) so dark screens stay dark.
import { NavigationBar } from 'expo-navigation-bar'
import { StatusBar } from 'expo-status-bar'

export function Bars({ dark }: { dark: boolean }) {
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <NavigationBar style={dark ? 'dark' : 'light'} />
    </>
  )
}
