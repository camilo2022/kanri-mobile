import { Tabs } from 'expo-router'
import { useTheme } from '../../../theme/ThemeContext'

/**
 * Pantallas principales (Inicio, Módulos, Dashboard, Notificaciones, Auditoría y Perfil). Su barra de abajo NO se dibuja aquí:
 * el menú fijo vive en `(app)/_layout.js` (components/BottomBar.js) para que aparezca igual en todas las pantallas,
 * también en listas, formularios y detalles. Aquí solo se agrupan las pestañas y se oculta la barra propia.
 */
const TabsLayout = () => {
  const { theme } = useTheme()
  return (
    <Tabs
      tabBar={() => null}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: theme.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio' }} />
      <Tabs.Screen name="menu" options={{ title: 'Módulos' }} />
      <Tabs.Screen name="dashboard" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="notifications" options={{ title: 'Notificaciones' }} />
      <Tabs.Screen name="audits" options={{ title: 'Auditoría' }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil' }} />
    </Tabs>
  )
}

export default TabsLayout
