import { View } from 'react-native'
import { useTheme } from '../../../theme/ThemeContext'
import EmptyState from '../../../components/EmptyState'
import TabHeader from '../../../components/TabHeader'

/**
 * Dashboard (/dashboard en la web, hoy una página vacía con solo el título): aquí irán los accesos directos del usuario,
 * se implementará más adelante. Por ahora solo avisa que viene en camino.
 */
const Dashboard = () => {
  const { theme } = useTheme()
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <TabHeader title="Dashboard" subtitle="Tus accesos directos" />
      <EmptyState icon="grid" title="Próximamente" text="Aquí vas a tener tus accesos directos. Estamos trabajando en ello." />
    </View>
  )
}

export default Dashboard
