import { View } from 'react-native'
import { useTheme } from '../../../theme/ThemeContext'
import EmptyState from '../../../components/EmptyState'
import TabHeader from '../../../components/TabHeader'

/**
 * Notificaciones: la pestaña ya existe en el menú fijo pero todavía no tiene contenido ni ruta de backend; se
 * implementará más adelante. Por ahora solo avisa que viene en camino.
 */
const Notifications = () => {
  const { theme } = useTheme()
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <TabHeader title="Notificaciones" subtitle="Tus avisos del sistema" />
      <EmptyState icon="bell" title="Próximamente" text="Aquí vas a ver tus notificaciones. Estamos trabajando en ello." />
    </View>
  )
}

export default Notifications
