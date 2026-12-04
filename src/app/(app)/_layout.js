import { useEffect, useRef } from 'react'
import { View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import * as Notifications from 'expo-notifications'
import { ChromeProvider } from '../../context/ChromeContext'
import { useTheme } from '../../theme/ThemeContext'
import BottomBar from '../../components/BottomBar'
import ScreenHeader from '../../components/ScreenHeader'
import ScreenTransition from '../../components/ScreenTransition'
import { resolveTarget } from '../../utils/notificationTarget'

/**
 * Pantallas con sesión iniciada. Las pestañas principales viven en (tabs) con su propio encabezado y el menú fijo de abajo se dibuja aquí para todas; todo lo
 * demás (listas, formularios, detalles) se abre encima con el encabezado de flecha atrás y el título de la acción.
 */
const AppLayout = () => {
  const { theme } = useTheme()
  const router = useRouter()
  const response = Notifications.useLastNotificationResponse()
  const handled = useRef(null)

  // Tocar la notificación del sistema abre el registro al que se refiere (ya con la sesión iniciada)
  useEffect(() => {
    if (!response) return
    const key = response.notification.request.identifier
    if (handled.current === key) return
    handled.current = key
    const data = response.notification.request.content.data ?? {}
    if (data.model_id) resolveTarget(router, data)
    else router.navigate('/notifications')
  }, [response, router])

  return (
    <ChromeProvider>
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <ScreenTransition>
          <Stack
            screenOptions={{
              header: () => <ScreenHeader />,
              animation: 'slide_from_right',
              contentStyle: { backgroundColor: theme.bg },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
          </Stack>
        </ScreenTransition>
        {/* Menú fijo: flota sobre el contenido en todas las pantallas con sesión (no le quita espacio) */}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} pointerEvents="box-none">
          <BottomBar />
        </View>
      </View>
    </ChromeProvider>
  )
}

export default AppLayout
