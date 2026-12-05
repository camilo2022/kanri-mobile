import { View } from 'react-native'
import { useTheme } from '../../../theme/ThemeContext'
import EmptyState from '../../../components/EmptyState'
import TabHeader from '../../../components/TabHeader'

/**
 * Dashboard (/dashboard en la web, hoy una página vacía con solo el título): aquí irá el panel personalizado del usuario,
 * se implementará más adelante. Por ahora solo avisa que viene en camino.
 */
const Dashboard = () => {
  const { theme } = useTheme()
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <TabHeader title="Dashboard" subtitle="Tu panel personalizado" />
      <EmptyState icon="bar-chart-2" title="Próximamente" text="Aquí podrás tener tu panel de dashboard personalizado. Estamos trabajando en ello." />
    </View>
  )
}

export default Dashboard
