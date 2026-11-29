import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { color, fontFiles } from '@/ui/theme'

SplashScreen.preventAutoHideAsync().catch(() => undefined)

export default function RootLayout() {
  const [loaded, error] = useFonts(fontFiles)
  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => undefined)
  }, [loaded, error])
  if (!loaded && !error) return null
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.ground } }} />
      <StatusBar style="auto" />
    </AppProviders>
  )
}
